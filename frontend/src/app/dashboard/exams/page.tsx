'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lmsFetch, LmsApiError, formatDateTimeVi } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock } from '@/components/ui/StateBlocks'

interface MyExamItem {
  id: string
  courseId: string
  courseTitle: string
  title: string
  description: string | null
  durationMinutes: number
  maxAttempts: number
  passingScore: number
  questionCount: number
  totalPoints: number
  attemptsUsed: number
  activeAttemptId: string | null
  bestScore: number | null
  passed: boolean
  availableFrom?: string | null
  availableUntil?: string | null
  latestSubmittedAttemptId?: string | null
  attempts?: ExamAttemptSummary[]
}

interface ExamAttemptSummary {
  id: string
  attemptNo: number
  status: string
  gradingStatus: string
  submittedAt: string | null
  released: boolean
  score: number | null
  passed: boolean | null
}

type QType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY' | 'PRACTICAL'

interface AttemptQuestion {
  questionId: string
  orderNo: number
  points: number
  prompt: string
  questionType?: QType
  type?: QType
  explanation: string | null
  selectedOptionId: string | null
  selectedOptionIds?: string[] | null
  textAnswer?: string | null
  isCorrect: boolean | null
  earnedScore: number | null
  manualFeedback?: string | null
  answerKey?: string | null
  options: { id: string; orderNo: number; content: string; isCorrect?: boolean }[]
}

interface ExamAttemptView {
  id: string
  attemptNo: number
  status: string
  gradingStatus?: 'PENDING_MANUAL' | 'AUTO_GRADED' | 'GRADED' | 'RELEASED' | string
  released?: boolean
  startedAt: string
  expiresAt: string
  serverNow?: string
  submittedAt: string | null
  score: number | null
  totalPoints: number
  passingScore: number
  passed: boolean | null
  revision?: number
  flaggedQuestionIds?: string[]
  showExplanation?: boolean
  exam: { id: string; title: string; courseTitle: string; durationMinutes: number }
  questions: AttemptQuestion[]
}

interface AnswerState { optionIds: string[]; text: string }
type SyncState = 'saved' | 'saving' | 'offline'

const qType = (q: AttemptQuestion): QType => {
  if (q.questionType) return q.questionType
  if (q.type) return q.type
  return 'SINGLE_CHOICE'
}
const isTextType = (t: QType) => t === 'SHORT_ANSWER' || t === 'ESSAY' || t === 'PRACTICAL'
const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0)
const isAnswered = (q: AttemptQuestion, a?: AnswerState) => {
  if (!a) return false
  return isTextType(qType(q)) ? a.text.trim().length > 0 : a.optionIds.length > 0
}

function formatRemaining(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

function serializeAnswers(questions: AttemptQuestion[], answers: Record<string, AnswerState>) {
  return questions
    .filter((q) => answers[q.questionId])
    .map((q) => {
      const a = answers[q.questionId]
      return isTextType(qType(q))
        ? { questionId: q.questionId, textAnswer: a.text }
        : { questionId: q.questionId, selectedOptionId: a.optionIds[0] ?? null, selectedOptionIds: a.optionIds }
    })
}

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
  if (attempt) {
    const inProgress = attempt.status === 'IN_PROGRESS'
    if (!inProgress) {
      return <ResultView attempt={attempt} onBack={() => { setAttempt(null); void loadExams() }} />
    }

    const q = attempt.questions[currentIdx]
    const t = q ? qType(q) : 'SINGLE_CHOICE'
    const a = q ? answers[q.questionId] : undefined
    const low = remainingMs <= 60_000

    return (
      <div className="space-y-4 min-w-0">
        <div className="sticky top-0 z-20 space-y-3 rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white/95 dark:bg-[#172130]/95 p-4 sm:p-5 backdrop-blur-sm" aria-label="Thanh phòng thi">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface-variant">{attempt.exam.courseTitle} · Lượt {attempt.attemptNo}</p>
              <h1 className="text-lg sm:text-xl font-bold text-on-surface dark:text-white break-words">{attempt.exam.title}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <SyncBadge state={sync} savedAt={lastSavedAt} onRetry={() => void flush()} />
              <span
                role="timer"
                aria-label="Thời gian còn lại"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-mono text-lg font-bold tabular-nums ${low ? 'border-rose-300 bg-rose-100 text-[#B91C1C] dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200' : 'border-[#E4EAF2] dark:border-white/10 bg-[#EAF3FD] text-[#0A54C2] dark:bg-[#143560] dark:text-[#8EC5FF]'}`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">timer</span>
                {formatRemaining(remainingMs)}
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setSubmitError(''); setConfirmOpen(true) }}
                className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2.5 text-xs font-bold text-white transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? 'Đang nộp…' : 'Nộp bài'}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E8EFF7] dark:bg-white/10"
              role="progressbar"
              aria-label="Tiến độ làm bài"
              aria-valuemin={0}
              aria-valuemax={attempt.questions.length}
              aria-valuenow={stats.answered}
            >
              <div
                className="h-full rounded-full bg-[#146B34] dark:bg-emerald-400 transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ width: `${attempt.questions.length ? (stats.answered / attempt.questions.length) * 100 : 0}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-bold tabular-nums text-on-surface dark:text-slate-200">
              Đã làm {stats.answered}/{attempt.questions.length} câu
            </span>
          </div>
        </div>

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

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 items-start">
          {q && (
            <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm sm:text-base font-bold text-on-surface dark:text-white break-words">
                  Câu {currentIdx + 1}/{attempt.questions.length}. {q.prompt}
                </h2>
                <span className="shrink-0 text-xs font-semibold text-on-surface-variant tabular-nums">{q.points}đ</span>
              </div>

              {t === 'MULTI_CHOICE' && <p className="text-[11px] font-semibold text-[#4338CA] dark:text-indigo-300">Chọn tất cả đáp án đúng.</p>}

              {isTextType(t) ? (
                <div className="space-y-1.5">
                  {t === 'SHORT_ANSWER' ? (
                    <input
                      type="text"
                      value={a?.text ?? ''}
                      onChange={(e) => setText(q, e.target.value)}
                      aria-label="Câu trả lời ngắn"
                      placeholder="Nhập câu trả lời…"
                      className="w-full rounded-xl border border-outline-variant bg-white dark:bg-[#172130] px-3.5 py-2.5 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                    />
                  ) : (
                    <>
                      <textarea
                        rows={9}
                        value={a?.text ?? ''}
                        onChange={(e) => setText(q, e.target.value)}
                        aria-label={t === 'PRACTICAL' ? 'Bài làm thực hành' : 'Bài làm tự luận'}
                        placeholder={t === 'PRACTICAL' ? 'Mô tả các bước thực hiện / dán đường dẫn sản phẩm…' : 'Viết bài làm của bạn…'}
                        className="w-full rounded-xl border border-outline-variant bg-white dark:bg-[#172130] px-3.5 py-2.5 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                      />
                      <p className="text-right text-[11px] font-semibold text-on-surface-variant tabular-nums">{wordCount(a?.text ?? '')} từ</p>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2" role={t === 'MULTI_CHOICE' ? 'group' : 'radiogroup'} aria-label="Các lựa chọn">
                  {q.options.map((opt, oi) => {
                    const selected = a?.optionIds.includes(opt.id) ?? false
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role={t === 'MULTI_CHOICE' ? 'checkbox' : 'radio'}
                        aria-checked={selected}
                        onClick={() => setOption(q, opt.id)}
                        className={`w-full text-left rounded-xl border px-4 py-2.5 text-xs sm:text-sm transition-colors flex items-center gap-2.5 ${
                          selected ? 'border-primary bg-primary-container dark:bg-primary/15' : 'border-outline-variant dark:border-white/10 hover:bg-surface-container-low dark:hover:bg-white/5'
                        }`}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center border text-[11px] ${t === 'MULTI_CHOICE' ? 'rounded-md' : 'rounded-full'} ${selected ? 'border-primary bg-primary text-white' : 'border-outline'}`} aria-hidden="true">
                          {selected ? '✓' : ''}
                        </span>
                        <span className="font-mono font-bold text-xs opacity-70">{String.fromCharCode(65 + oi)}.</span>
                        <span className="flex-1 break-words">{opt.content}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => toggleFlag(q.questionId)}
                  aria-pressed={flagged.includes(q.questionId)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${flagged.includes(q.questionId) ? 'border-amber-400 bg-amber-100 text-[#B45309] dark:bg-amber-950/40 dark:text-amber-300' : 'border-outline-variant text-on-surface'}`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">flag</span>
                  {flagged.includes(q.questionId) ? 'Bỏ gắn cờ' : 'Gắn cờ xem lại'}
                </button>
                <div className="flex gap-2">
                  <button type="button" disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => i - 1)} className="rounded-xl border border-outline-variant px-4 py-2 text-xs font-semibold text-on-surface disabled:opacity-40">Câu trước</button>
                  <button type="button" disabled={currentIdx >= attempt.questions.length - 1} onClick={() => setCurrentIdx((i) => i + 1)} className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-bold text-white disabled:opacity-40">Câu sau</button>
                </div>
              </div>
            </div>
          )}

          <aside className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface p-4 space-y-3 lg:sticky lg:top-40" aria-label="Điều hướng câu hỏi">
            <p className="text-xs font-bold text-on-surface">Danh sách câu hỏi</p>
            <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-1.5">
              {attempt.questions.map((qq, i) => {
                const done = isAnswered(qq, answers[qq.questionId])
                const flag = flagged.includes(qq.questionId)
                const cur = i === currentIdx
                return (
                  <button
                    key={qq.questionId}
                    type="button"
                    onClick={() => setCurrentIdx(i)}
                    aria-label={`Câu ${i + 1}: ${done ? 'đã làm' : 'chưa làm'}${flag ? ', gắn cờ xem lại' : ''}`}
                    aria-current={cur ? 'step' : undefined}
                    className={`relative h-9 rounded-lg border text-xs font-bold tabular-nums ${
                      done ? 'border-emerald-500 bg-emerald-100 text-[#146B34] dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-outline-variant bg-surface text-on-surface'
                    } ${cur ? 'ring-2 ring-primary' : ''}`}
                  >
                    {i + 1}
                    {flag && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
            <dl className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-semibold text-on-surface-variant">
              <div><dt>Đã làm</dt><dd className="text-sm font-bold tabular-nums text-[#146B34] dark:text-emerald-300">{stats.answered}</dd></div>
              <div><dt>Chưa làm</dt><dd className="text-sm font-bold tabular-nums text-on-surface">{stats.unanswered}</dd></div>
              <div><dt>Gắn cờ</dt><dd className="text-sm font-bold tabular-nums text-[#B45309] dark:text-amber-300">{stats.flaggedCount}</dd></div>
            </dl>
          </aside>
        </div>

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
  return (
    <div className="space-y-5 min-w-0">
      <div>
        <h1 className="academy-page-title text-on-surface">Phòng thi trực tuyến</h1>
        <p className="text-[13px] text-on-surface-variant mt-1">
          Làm bài đếm giờ theo máy chủ, tự động lưu đáp án và xem kết quả khi giảng viên công bố.
        </p>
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
      )}
    </div>
  )
}

function SyncBadge({ state, savedAt, onRetry }: { state: SyncState; savedAt: string | null; onRetry: () => void }) {
  if (state === 'saved') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/40 px-3 py-1 text-xs font-bold text-[#146B34] dark:text-emerald-300">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cloud_done</span>
        Đã lưu{savedAt ? <span className="font-medium tabular-nums"> · {new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(savedAt))}</span> : null}
      </span>
    )
  }
  if (state === 'saving') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/40 px-3 py-1 text-xs font-bold text-[#B45309] dark:text-amber-300">
        <span className="material-symbols-outlined text-[14px] animate-spin" aria-hidden="true">sync</span>
        Đang lưu...
      </span>
    )
  }
  return (
    <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/40 px-3 py-1 text-xs font-bold text-[#DC2626] dark:text-rose-300" title="Bấm để thử lưu lại">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cloud_off</span>
      Chưa lưu — mất kết nối
    </button>
  )
}

function ResultView({ attempt, onBack }: { attempt: ExamAttemptView; onBack: () => void }) {
  const gs = attempt.gradingStatus
  const released = attempt.released ?? (gs === 'RELEASED' || (!gs && attempt.score !== null))
  return (
    <div className="space-y-5 min-w-0">
      <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-on-surface-variant">{attempt.exam.courseTitle} · Lượt {attempt.attemptNo}</p>
            <h1 className="text-lg sm:text-xl font-bold text-on-surface dark:text-white break-words">{attempt.exam.title}</h1>
            <p className="text-[11px] text-on-surface-variant tabular-nums">Nộp lúc {formatDateTimeVi(attempt.submittedAt)}</p>
          </div>
          <button type="button" onClick={onBack} className="rounded-xl border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-on-surface">
            Danh sách đề thi
          </button>
        </div>

        {!released && gs === 'PENDING_MANUAL' && (
          <StatusBanner icon="hourglass_top" tone="amber" title="Đang chờ giảng viên chấm tự luận" text="Bài của bạn đã được ghi nhận an toàn. Điểm sẽ hiển thị sau khi giảng viên chấm và công bố." />
        )}
        {!released && (gs === 'AUTO_GRADED' || gs === 'GRADED') && (
          <StatusBanner icon="task_alt" tone="indigo" title="Đã ghi nhận — chờ công bố điểm" text="Bài thi đã được chấm xong. Điểm sẽ hiển thị khi giảng viên công bố kết quả." />
        )}
        {released && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3.5 py-1 text-sm font-bold tabular-nums ${attempt.passed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
              {attempt.passed ? 'Đạt' : 'Chưa đạt'} · {attempt.score ?? 0}/{attempt.totalPoints} điểm
            </span>
            <span className="text-xs text-on-surface-variant tabular-nums">Điểm đạt: {attempt.passingScore}</span>
          </div>
        )}
        {!gs && !released && (
          <StatusBanner icon="task_alt" tone="indigo" title="Đã ghi nhận bài làm" text="Kết quả sẽ hiển thị khi được công bố." />
        )}
      </div>

      {released && (
        <div className="space-y-4">
          {attempt.questions.map((q) => {
            const t = qType(q)
            const text = isTextType(t)
            return (
              <div key={q.questionId} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-on-surface dark:text-white break-words">Câu {q.orderNo}. {q.prompt}</h2>
                  <span className="shrink-0 text-xs font-semibold text-on-surface-variant tabular-nums">{q.earnedScore ?? 0}/{q.points}</span>
                </div>
                {text ? (
                  <div className="space-y-2">
                    <div className="rounded-lg bg-surface-container-low dark:bg-white/5 px-3.5 py-2 text-xs whitespace-pre-wrap break-words text-on-surface">
                      {q.textAnswer || <span className="italic text-on-surface-variant">Bạn đã bỏ trống.</span>}
                    </div>
                    {q.answerKey && (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-[#146B34] dark:text-emerald-200">
                        <strong>Đáp án chuẩn: </strong>{q.answerKey}
                      </div>
                    )}
                    {q.manualFeedback && (
                      <div className="rounded-lg border border-primary/20 bg-primary-container/40 px-3.5 py-2 text-xs text-on-surface">
                        <strong className="text-primary">Nhận xét giảng viên: </strong>{q.manualFeedback}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const selected = q.selectedOptionIds?.includes(opt.id) || q.selectedOptionId === opt.id
                      const tone = opt.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-primary/15 text-emerald-900 dark:text-emerald-200'
                        : selected ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200' : 'border-outline-variant dark:border-white/10'
                      return (
                        <div key={opt.id} className={`rounded-xl border px-4 py-2.5 text-xs sm:text-sm flex items-center gap-2.5 ${tone}`}>
                          <span className="font-mono font-bold text-xs opacity-70">{String.fromCharCode(65 + oi)}.</span>
                          <span className="flex-1 break-words">{opt.content}</span>
                          {selected && <span className="text-[11px] font-bold">Bạn chọn</span>}
                          {opt.isCorrect && <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Đúng</span>}
                        </div>
                      )
                    })}
                  </div>
                )}
                {q.explanation && attempt.showExplanation !== false && (
                  <div className="rounded-lg bg-surface-container-low dark:bg-white/5 px-3.5 py-2 text-xs text-on-surface-variant dark:text-slate-300">
                    <strong className="text-on-surface dark:text-white">Giải thích: </strong>{q.explanation}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StatusBanner({ icon, tone, title, text }: { icon: string; tone: 'amber' | 'indigo'; title: string; text: string }) {
  const cls = tone === 'amber'
    ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
    : 'border-indigo-200 bg-indigo-50 dark:bg-indigo-950/30 dark:border-indigo-500/30 text-indigo-900 dark:text-indigo-200'
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${cls}`}>
      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{icon}</span>
      <div>
        <p className="text-sm font-bold">{title}</p>
        <p className="text-xs">{text}</p>
      </div>
    </div>
  )
}
