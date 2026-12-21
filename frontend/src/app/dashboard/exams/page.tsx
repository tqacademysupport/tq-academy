'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lmsFetch, LmsApiError, formatDateTimeVi } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import ExamRoomView from '@/components/assessment/ExamRoomView'
import ExamResultView from '@/components/assessment/ExamResultView'
import { ActivityBars, PerformanceTickBar, ScoreGauge, deriveExamStats } from '@/components/assessment/StudentPracticeVisuals'
import {
  type AnswerState, type AttemptQuestion, type ExamAttemptView, type MyExamItem, type SyncState,
  isAnswered, isTextType, qType, serializeAnswers,
} from '@/components/assessment/examRoomShared'

export default function StudentExamsPage() {
  const [exams, setExams] = useState<MyExamItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [actionError, setActionError] = useState('')
  const [startingId, setStartingId] = useState<string | null>(null)
  const [reviewingId, setReviewingId] = useState<string | null>(null)

  const [attempt, setAttempt] = useState<ExamAttemptView | null>(null)
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({})
  const [flagged, setFlagged] = useState<string[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [remainingMs, setRemainingMs] = useState(0)
  const [sync, setSync] = useState<SyncState>('saved')
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // Refs giữ trạng thái mới nhất cho bộ lưu nền (tránh closure cũ).
  const answersRef = useRef(answers)
  const flaggedRef = useRef(flagged)
  const attemptRef = useRef<ExamAttemptView | null>(null)
  const revisionRef = useRef(0)
  const dirtyRef = useRef(false)
  const inFlightRef = useRef(false)
  const offsetRef = useRef(0) // chênh lệch giờ server - giờ máy
  const autoSubmittedRef = useRef(false)
  const submittingRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  answersRef.current = answers
  flaggedRef.current = flagged
  attemptRef.current = attempt

  const loadExams = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await lmsFetch<any>('/api/my/exams')
      setExams(Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [])
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Lỗi tải đề thi.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadExams() }, [loadExams])

  const noteServerTime = (iso?: string | null) => {
    if (!iso) return
    const t = new Date(iso).getTime()
    if (!Number.isNaN(t)) offsetRef.current = t - Date.now()
  }

  /** Lưu toàn bộ đáp án hiện tại. Mất mạng → trạng thái 'offline', tự thử lại. */
  const flush = useCallback(async () => {
    const cur = attemptRef.current
    if (!cur || cur.status !== 'IN_PROGRESS' || inFlightRef.current || submittingRef.current) return
    if (!dirtyRef.current) return
    inFlightRef.current = true
    dirtyRef.current = false
    setSync('saving')
    try {
      const res = await lmsFetch<{ savedAt?: string; revision?: number }>(
        `/api/exam-attempts/${encodeURIComponent(cur.id)}/answers`,
        {
          method: 'PUT',
          json: {
            answers: serializeAnswers(cur.questions, answersRef.current),
            flaggedQuestionIds: flaggedRef.current,
            revision: revisionRef.current,
            clientEvent: 'autosave',
          },
        },
      )
      if (typeof res?.revision === 'number') revisionRef.current = res.revision
      noteServerTime(res?.savedAt)
      setLastSavedAt(res?.savedAt || new Date().toISOString())
      setSync(dirtyRef.current ? 'saving' : 'saved')
    } catch (err) {
      const e = err as LmsApiError
      dirtyRef.current = true
      if (e.status === 409 && (e.code === 'ATTEMPT_EXPIRED' || e.code === 'EXAM_TIME_EXPIRED')) {
        dirtyRef.current = false
        setSync('offline')
        setSubmitError('Lượt thi đã hết hạn trên máy chủ. Bài đã được chốt tự động.')
        autoSubmittedRef.current = false
        setRemainingMs(0)
      } else if (e.status === 409 && e.code === 'REVISION_CONFLICT') {
        // Xung đột revision: nhận currentRevision máy chủ rồi thử lại ngay.
        const serverRev = (e.details as any)?.currentRevision ?? (e.details as any)?.revision
        if (typeof serverRev === 'number') revisionRef.current = serverRev
        else revisionRef.current += 1
        setSync('saving')
        setTimeout(() => void flush(), 200)
      } else {
        setSync('offline') // lỗi mạng / 5xx: giữ nguyên dữ liệu cục bộ, thử lại sau
      }
    } finally {
      inFlightRef.current = false
    }
  }, [])

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true
    setSync((s) => (s === 'offline' ? 'offline' : 'saving'))
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => void flush(), 600)
  }, [flush])

  // Thử lại khi online lại + định kỳ khi đang offline.
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return
    const onOnline = () => void flush()
    window.addEventListener('online', onOnline)
    const iv = setInterval(() => { if (dirtyRef.current) void flush() }, 5000)
    return () => { window.removeEventListener('online', onOnline); clearInterval(iv) }
  }, [attempt, flush])

  // Cảnh báo khi rời trang mà còn dữ liệu chưa lưu.
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return
    const h = (e: BeforeUnloadEvent) => { if (dirtyRef.current || sync !== 'saved') { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [attempt, sync])

  const submitAttempt = useCallback(async () => {
    const cur = attemptRef.current
    if (!cur || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError('')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    try {
      const data = await lmsFetch<any>(`/api/exam-attempts/${encodeURIComponent(cur.id)}/submit`, {
        method: 'POST',
        json: {
          answers: serializeAnswers(cur.questions, answersRef.current),
          flaggedQuestionIds: flaggedRef.current,
          revision: revisionRef.current,
        },
      })
      const result: ExamAttemptView | undefined = data?.attempt ?? (data?.id ? data : undefined)
      if (!result) throw new LmsApiError('Máy chủ không trả kết quả nộp bài.', 500)
      dirtyRef.current = false
      setConfirmOpen(false)
      setAttempt(result)
      void loadExams()
    } catch (err) {
      setSubmitError((err as LmsApiError).message || 'Không nộp được bài thi. Bài làm vẫn được giữ trên máy bạn, hãy thử lại.')
      autoSubmittedRef.current = false
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [loadExams])

  // Đồng hồ: bám expiresAt từ máy chủ + chênh lệch giờ.
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return
    const expires = new Date(attempt.expiresAt).getTime()
    const tick = () => {
      const left = expires - (Date.now() + offsetRef.current)
      setRemainingMs(left)
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true
        void submitAttempt()
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [attempt, submitAttempt])

  const startExam = async (examId: string) => {
    if (startingId) return
    setActionError('')
    setStartingId(examId)
    try {
      const data = await lmsFetch<any>(`/api/exams/${encodeURIComponent(examId)}/attempts`, { method: 'POST', json: {} })
      const next: ExamAttemptView | undefined = data?.attempt
      if (!next) throw new LmsApiError('Không thể mở đề thi.', 500)
      const initial: Record<string, AnswerState> = {}
      for (const q of next.questions) {
        const ids = q.selectedOptionIds?.length ? q.selectedOptionIds : q.selectedOptionId ? [q.selectedOptionId] : []
        if (ids.length || q.textAnswer) initial[q.questionId] = { optionIds: ids, text: q.textAnswer || '' }
      }
      noteServerTime(next.serverNow)
      revisionRef.current = next.revision ?? 0
      dirtyRef.current = false
      autoSubmittedRef.current = false
      setAnswers(initial)
      setFlagged(next.flaggedQuestionIds ?? [])
      setCurrentIdx(0)
      setSync('saved')
      setLastSavedAt(null)
      setSubmitError('')
      setAttempt(next)
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không thể mở đề thi.')
    } finally {
      setStartingId(null)
    }
  }

  const reviewAttempt = async (attemptId: string) => {
    if (reviewingId) return
    setActionError('')
    setReviewingId(attemptId)
    try {
      const data = await lmsFetch<any>(`/api/exam-attempts/${encodeURIComponent(attemptId)}`)
      const view: ExamAttemptView | undefined = data?.attempt ?? (data?.id ? data : undefined)
      if (!view) throw new LmsApiError('Không tải được kết quả lượt thi.', 500)
      setAttempt(view)
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không tải được kết quả lượt thi.')
    } finally {
      setReviewingId(null)
    }
  }

  const setOption = (q: AttemptQuestion, optionId: string) => {
    const t = qType(q)
    setAnswers((prev) => {
      const cur = prev[q.questionId]?.optionIds ?? []
      const nextIds = t === 'MULTI_CHOICE' ? (cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId]) : [optionId]
      return { ...prev, [q.questionId]: { optionIds: nextIds, text: '' } }
    })
    scheduleSave()
  }
  const setText = (q: AttemptQuestion, text: string) => {
    setAnswers((prev) => ({ ...prev, [q.questionId]: { optionIds: [], text } }))
    scheduleSave()
  }
  const toggleFlag = (id: string) => {
    setFlagged((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    scheduleSave()
  }

  const stats = useMemo(() => {
    if (!attempt) return { answered: 0, unanswered: 0, flaggedCount: 0 }
    const answered = attempt.questions.filter((q) => isAnswered(q, answers[q.questionId])).length
    return { answered, unanswered: attempt.questions.length - answered, flaggedCount: flagged.length }
  }, [attempt, answers, flagged])

  // ===== Màn hình làm bài / kết quả =====
  // ===== Màn hình làm bài / kết quả =====
  if (attempt) {
    if (attempt.status !== 'IN_PROGRESS') {
      return <ExamResultView attempt={attempt} onBack={() => { setAttempt(null); void loadExams() }} />
    }

    return (
      <div className="space-y-4 min-w-0">
        {sync === 'offline' && (
          <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
            Chưa lưu — mất kết nối. Đáp án vẫn được giữ trên màn hình này và sẽ tự lưu lại khi có mạng. Đồng hồ vẫn chạy theo giờ máy chủ.
          </div>
        )}
        {submitError && !confirmOpen && (
          <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
            {submitError}
          </div>
        )}

        <ExamRoomView
          attempt={attempt}
          answers={answers}
          flagged={flagged}
          currentIdx={currentIdx}
          remainingMs={remainingMs}
          sync={sync}
          lastSavedAt={lastSavedAt}
          submitting={submitting}
          answeredCount={stats.answered}
          onSelectIndex={setCurrentIdx}
          onSetOption={setOption}
          onSetText={setText}
          onToggleFlag={toggleFlag}
          onRetrySync={() => void flush()}
          onSubmit={() => { setSubmitError(''); setConfirmOpen(true) }}
        />

        {confirmOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label="Xác nhận nộp bài">
            <div className="fixed inset-0" onClick={() => !submitting && setConfirmOpen(false)} aria-hidden="true" />
            <div className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-5 space-y-3 shadow-2xl">
              <h2 className="text-base font-bold text-on-surface dark:text-white">Nộp bài thi?</h2>
              <ul className="space-y-1 text-sm text-on-surface">
                <li className="tabular-nums">Đã làm: <b>{stats.answered}</b>/{attempt.questions.length} câu</li>
                <li className={`tabular-nums ${stats.unanswered > 0 ? 'text-[#DC2626] dark:text-rose-300 font-semibold' : ''}`}>Chưa trả lời: <b>{stats.unanswered}</b> câu</li>
                <li className={`tabular-nums ${stats.flaggedCount > 0 ? 'text-[#B45309] dark:text-amber-300 font-semibold' : ''}`}>Đang gắn cờ xem lại: <b>{stats.flaggedCount}</b> câu</li>
              </ul>
              {sync !== 'saved' && <p className="text-xs font-semibold text-[#B45309] dark:text-amber-300">Một số đáp án chưa đồng bộ; hệ thống sẽ gửi kèm khi nộp.</p>}
              <p className="text-xs text-on-surface-variant">Sau khi nộp bạn không thể sửa bài.</p>
              {submitError && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{submitError}</div>}
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" disabled={submitting} onClick={() => setConfirmOpen(false)} className="rounded-xl border border-outline-variant px-4 py-2 text-xs font-semibold text-on-surface disabled:opacity-50">Quay lại làm bài</button>
                <button type="button" disabled={submitting} onClick={() => void submitAttempt()} className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                  {submitting ? 'Đang nộp…' : 'Xác nhận nộp bài'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ===== Danh sách đề thi =====
  const ds = deriveExamStats(exams)
  const hasExams = !loading && !error && exams.length > 0
  return (
    <div className="space-y-5 min-w-0">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">Phòng thi trực tuyến</h1>
          <p className="text-[13px] text-on-surface-variant mt-1">
            Làm bài đếm giờ theo máy chủ, tự động lưu đáp án và xem kết quả khi giảng viên công bố.
          </p>
        </div>
        {hasExams && <PerformanceTickBar passed={ds.passed} finished={ds.finished} pending={ds.pending} />}
      </div>

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">{actionError}</div>
      )}

      {loading ? (
        <SkeletonBlock rows={2} className="h-40" />
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void loadExams()} />
      ) : exams.length === 0 ? (
        <EmptyBlock icon="quiz" title="Chưa có đề thi nào được mở" hint="Khi giảng viên công bố đề cho khóa học của bạn, đề thi sẽ xuất hiện tại đây." />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2">
          {exams.map((exam) => {
            const now = Date.now()
            const notYet = exam.availableFrom ? new Date(exam.availableFrom).getTime() > now : false
            const closed = exam.availableUntil ? new Date(exam.availableUntil).getTime() < now : false
            const canStart = !notYet && !closed && (Boolean(exam.activeAttemptId) || exam.attemptsUsed < exam.maxAttempts)
            return (
              <div key={exam.id} className="tq-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-primary">{exam.courseTitle}</span>
                  <h2 className="text-[15px] font-bold text-on-surface">{exam.title}</h2>
                  {exam.description && <p className="text-xs text-on-surface-variant">{exam.description}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-semibold text-on-surface-variant tabular-nums">
                    <span className="rounded-md bg-surface-container px-2 py-0.5">{exam.questionCount} câu</span>
                    <span className="rounded-md bg-surface-container px-2 py-0.5">{exam.durationMinutes} phút</span>
                    <span className="rounded-md bg-surface-container px-2 py-0.5">Lượt: {exam.attemptsUsed}/{exam.maxAttempts}</span>
                    {exam.bestScore !== null && (
                      <span className="rounded-md bg-primary-container text-on-primary-container px-2 py-0.5">Cao nhất: {exam.bestScore}/{exam.totalPoints}</span>
                    )}
                  </div>
                  {(exam.availableFrom || exam.availableUntil) && (
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      Mở: {formatDateTimeVi(exam.availableFrom)} → {formatDateTimeVi(exam.availableUntil)}
                    </p>
                  )}
                  {notYet && <p className="text-[11px] font-semibold text-[#B45309] dark:text-amber-300">Chưa đến giờ mở đề.</p>}
                  {closed && <p className="text-[11px] font-semibold text-[#DC2626] dark:text-rose-300">Đề đã đóng.</p>}
                </div>
                {(() => {
                  const submitted = (exam.attempts ?? []).filter((x) => x.status !== 'IN_PROGRESS')
                  const reviewId = exam.latestSubmittedAttemptId ?? (submitted.length > 0 ? submitted[submitted.length - 1].id : null)
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4EAF2] dark:border-white/10 pt-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {submitted.length > 1 && submitted.map((x) => (
                          <button
                            key={x.id}
                            type="button"
                            disabled={reviewingId !== null}
                            onClick={() => void reviewAttempt(x.id)}
                            className="inline-flex h-8 items-center rounded-lg border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 text-[11px] font-bold tabular-nums text-[#182033] dark:text-slate-200 transition-[border-color,color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-[#0A54C2]/40 hover:text-[#0A54C2] active:scale-[0.98] disabled:opacity-50"
                          >
                            Lượt {x.attemptNo}{x.released && x.score !== null ? ` · ${x.score}` : ''}
                          </button>
                        ))}
                      </div>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        {reviewId && (
                          <button
                            type="button"
                            disabled={reviewingId !== null}
                            onClick={() => void reviewAttempt(reviewId)}
                            className="inline-flex h-9 items-center rounded-xl border border-[#0A54C2] px-3.5 text-xs font-bold text-[#0A54C2] dark:text-[#8EC5FF] dark:border-[#8EC5FF]/60 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#EAF3FD] dark:hover:bg-[#143560] active:scale-[0.98] disabled:opacity-50"
                          >
                            {reviewingId === reviewId ? 'Đang mở…' : 'Xem lại kết quả'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canStart || exam.questionCount === 0 || startingId === exam.id}
                          onClick={() => void startExam(exam.id)}
                          className="inline-flex h-9 items-center rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 text-xs font-bold text-white transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] disabled:opacity-40"
                        >
                          {startingId === exam.id ? 'Đang mở đề…' : exam.activeAttemptId ? 'Tiếp tục làm bài' : canStart ? 'Bắt đầu làm bài' : notYet ? 'Chưa mở' : closed ? 'Đã đóng' : 'Đã hết lượt thi'}
                        </button>
                      </div>
                    </div>
                  )
                })()}
              </div>
            )
          })}
          </div>
          <div className="min-w-0 space-y-4">
            <ScoreGauge percent={ds.avg} sub={`${ds.passed} đạt / ${ds.attempted} bài đã thi`} />
            <ActivityBars items={ds.recent} />
          </div>
        </div>
      )}
    </div>
  )
}
