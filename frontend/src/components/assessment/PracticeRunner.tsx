'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lmsFetch, LmsApiError, formatDateTimeVi } from '@/lib/lmsFetch'
import Spinner from '@/components/ui/Spinner'
import {
  type PracticeQuestionFeedback,
  type PracticeQuestionItem,
  type PracticeSessionDetail,
  MASTERY_META,
  PRACTICE_MODE_META,
  countWords,
  formatAccuracy,
  formatCountdown,
  isPracticeTextType,
  normalizePracticeSession,
  practiceBloomLabel,
  practiceDifficultyLabel,
  practiceQuestionTypeLabel,
} from './practiceShared'

interface AnswerDraft {
  selectedOptionIds: string[]
  textAnswer: string
}

interface Props {
  initialSession: PracticeSessionDetail
  onBack: () => void
  onStartWrongReview?: () => void
}

const QUESTION_HINT: Record<string, string> = {
  SINGLE_CHOICE: 'Chọn một đáp án đúng nhất:',
  TRUE_FALSE: 'Chọn Đúng hoặc Sai:',
  MULTI_CHOICE: 'Chọn tất cả đáp án đúng:',
  SHORT_ANSWER: 'Nhập câu trả lời ngắn của bạn:',
  ESSAY: 'Trình bày câu trả lời tự luận của bạn:',
  PRACTICAL: 'Mô tả các bước thực hiện / dán đường dẫn bài thực hành:',
}

function buildInitialDrafts(session: PracticeSessionDetail): Record<string, AnswerDraft> {
  const map: Record<string, AnswerDraft> = {}
  for (const q of session.questions) {
    map[q.questionId] = {
      selectedOptionIds: [...q.selectedOptionIds],
      textAnswer: q.textAnswer || '',
    }
  }
  return map
}

function isQuestionAnswered(q: PracticeQuestionItem, draft?: AnswerDraft): boolean {
  if (!draft) return false
  return isPracticeTextType(q.questionType)
    ? draft.textAnswer.trim().length > 0
    : draft.selectedOptionIds.length > 0
}

function ResultBadge({ isCorrect, answered }: { isCorrect: boolean | null; answered: boolean }) {
  if (!answered) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lms-surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--lms-ink-muted)]">
        Bỏ trống
      </span>
    )
  }
  if (isCorrect === true) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
        Chính xác
      </span>
    )
  }
  if (isCorrect === false) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cancel</span>
        Chưa chính xác
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">fact_check</span>
      Tự đối chiếu đáp án
    </span>
  )
}

export default function PracticeRunner({ initialSession, onBack, onStartWrongReview }: Props) {
  const [session, setSession] = useState<PracticeSessionDetail>(initialSession)
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>(() => buildInitialDrafts(initialSession))
  const [currentIdx, setCurrentIdx] = useState(0)
  const [checkingId, setCheckingId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [completing, setCompleting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [reviewFilter, setReviewFilter] = useState<'ALL' | 'WRONG' | 'CORRECT'>('ALL')
  const [remainingMs, setRemainingMs] = useState<number | null>(null)

  const completingRef = useRef(false)
  const autoCompletedRef = useRef(false)
  const dirtyTextTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts

  useEffect(() => {
    setSession(initialSession)
    setDrafts(buildInitialDrafts(initialSession))
    setCurrentIdx(0)
    setActionError('')
    setConfirmOpen(false)
    setReviewFilter('ALL')
    completingRef.current = false
    autoCompletedRef.current = false
  }, [initialSession])

  useEffect(() => {
    const timers = dirtyTextTimersRef.current
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t))
    }
  }, [])

  const isMockExam = session.mode === 'MOCK_EXAM'
  const isCompleted = session.status === 'COMPLETED'
  const modeMeta = PRACTICE_MODE_META[session.mode]

  const persistAnswer = useCallback(
    async (question: PracticeQuestionItem, draft: AnswerDraft, checkNow: boolean) => {
      if (session.status !== 'IN_PROGRESS') return
      setActionError('')
      if (checkNow) setCheckingId(question.questionId)
      else setSavingId(question.questionId)

      try {
        const res = await lmsFetch<any>(`/api/practice/sessions/${encodeURIComponent(session.id)}/answers`, {
          method: 'PUT',
          json: {
            questionId: question.questionId,
            selectedOptionIds: isPracticeTextType(question.questionType) ? [] : draft.selectedOptionIds,
            textAnswer: isPracticeTextType(question.questionType) ? draft.textAnswer : '',
            checkNow,
          },
        })

        const fbRaw = res?.feedback
        const ansRaw = res?.answer
        const progressRaw = res?.progress

        setSession((prev) => {
          const nextQuestions = prev.questions.map((item) => {
            if (item.questionId !== question.questionId) return item
            const correctOptionIds: string[] = Array.isArray(fbRaw?.correctOptionIds)
              ? fbRaw.correctOptionIds.map((x: any) => String(x))
              : item.options.filter((o) => o.isCorrect === true).map((o) => o.id)

            const nextOptions = checkNow && correctOptionIds.length > 0
              ? item.options.map((o) => ({ ...o, isCorrect: correctOptionIds.includes(o.id) }))
              : item.options

            const nextIsCorrect: boolean | null = checkNow
              ? typeof fbRaw?.isCorrect === 'boolean'
                ? fbRaw.isCorrect
                : typeof ansRaw?.isCorrect === 'boolean'
                  ? ansRaw.isCorrect
                  : null
              : item.isCorrect

            const nextFeedback: PracticeQuestionFeedback | null = checkNow
              ? {
                  isCorrect: nextIsCorrect,
                  correctOptionIds,
                  answerKey: fbRaw?.answerKey ?? item.answerKey ?? null,
                  explanation: fbRaw?.explanation ?? item.explanation ?? null,
                  rubricGuide: fbRaw?.rubricGuide ?? item.rubricGuide ?? null,
                  message: fbRaw?.message ?? null,
                }
              : item.feedback

            return {
              ...item,
              selectedOptionIds: [...draft.selectedOptionIds],
              textAnswer: draft.textAnswer,
              options: nextOptions,
              isCorrect: nextIsCorrect,
              checked: checkNow ? true : item.checked,
              answerKey: checkNow ? (fbRaw?.answerKey ?? item.answerKey) : item.answerKey,
              explanation: checkNow ? (fbRaw?.explanation ?? item.explanation) : item.explanation,
              rubricGuide: checkNow ? (fbRaw?.rubricGuide ?? item.rubricGuide) : item.rubricGuide,
              feedback: nextFeedback,
            }
          })

          return {
            ...prev,
            answeredCount: typeof progressRaw?.answeredCount === 'number' ? progressRaw.answeredCount : prev.answeredCount,
            correctCount: typeof progressRaw?.correctCount === 'number' ? progressRaw.correctCount : prev.correctCount,
            accuracyPercent:
              progressRaw?.accuracyPercent !== undefined ? progressRaw.accuracyPercent : prev.accuracyPercent,
            questions: nextQuestions,
          }
        })
      } catch (err) {
        setActionError((err as LmsApiError).message || 'Không lưu được câu trả lời. Vui lòng thử lại.')
      } finally {
        if (checkNow) setCheckingId(null)
        else setSavingId(null)
      }
    },
    [session.id, session.status],
  )

  const handleComplete = useCallback(async () => {
    if (completingRef.current || session.status !== 'IN_PROGRESS') return
    completingRef.current = true
    setCompleting(true)
    setActionError('')

    try {
      // Flush any pending debounced text timers before completing
      Object.values(dirtyTextTimersRef.current).forEach((t) => clearTimeout(t))
      dirtyTextTimersRef.current = {}

      const currentQ = session.questions[currentIdx]
      if (currentQ && isPracticeTextType(currentQ.questionType)) {
        const draft = draftsRef.current[currentQ.questionId]
        if (draft && draft.textAnswer !== currentQ.textAnswer) {
          await lmsFetch(`/api/practice/sessions/${encodeURIComponent(session.id)}/answers`, {
            method: 'PUT',
            json: {
              questionId: currentQ.questionId,
              selectedOptionIds: [],
              textAnswer: draft.textAnswer,
              checkNow: false,
            },
          }).catch(() => { /* continue completing even if optional pre-flush fails */ })
        }
      }

      const res = await lmsFetch<any>(`/api/practice/sessions/${encodeURIComponent(session.id)}/complete`, {
        method: 'POST',
      })
      const completed = normalizePracticeSession(res)
      setSession(completed)
      setDrafts(buildInitialDrafts(completed))
      setConfirmOpen(false)
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không hoàn tất được phiên luyện tập. Vui lòng thử lại.')
      autoCompletedRef.current = false
    } finally {
      completingRef.current = false
      setCompleting(false)
    }
  }, [currentIdx, session.id, session.questions, session.status])

  // Countdown timer for MOCK_EXAM
  useEffect(() => {
    if (!isMockExam || isCompleted) {
      setRemainingMs(null)
      return
    }
    const serverOffset = session.serverNow && !Number.isNaN(new Date(session.serverNow).getTime())
      ? new Date(session.serverNow).getTime() - Date.now()
      : 0

    let targetEndMs: number | null = null
    if (session.expiresAt && !Number.isNaN(new Date(session.expiresAt).getTime())) {
      targetEndMs = new Date(session.expiresAt).getTime()
    } else if (session.durationMinutes && session.durationMinutes > 0) {
      const startMs = new Date(session.startedAt).getTime()
      targetEndMs = (Number.isNaN(startMs) ? Date.now() : startMs) + session.durationMinutes * 60_000
    }
    if (targetEndMs === null) {
      setRemainingMs(null)
      return
    }

    const tick = () => {
      const left = targetEndMs! - (Date.now() + serverOffset)
      setRemainingMs(Math.max(0, left))
      if (left <= 0 && !autoCompletedRef.current) {
        autoCompletedRef.current = true
        void handleComplete()
      }
    }
    tick()
    const iv = setInterval(tick, 1000)
    return () => clearInterval(iv)
  }, [handleComplete, isCompleted, isMockExam, session.durationMinutes, session.expiresAt, session.serverNow, session.startedAt])

  const selectOption = (q: PracticeQuestionItem, optionId: string) => {
    if (isCompleted) return
    const prevDraft = draftsRef.current[q.questionId] ?? { selectedOptionIds: [], textAnswer: '' }
    const nextOptionIds = q.questionType === 'MULTI_CHOICE'
      ? prevDraft.selectedOptionIds.includes(optionId)
        ? prevDraft.selectedOptionIds.filter((id) => id !== optionId)
        : [...prevDraft.selectedOptionIds, optionId]
      : [optionId]
    const nextDraft: AnswerDraft = { selectedOptionIds: nextOptionIds, textAnswer: '' }
    setDrafts((prev) => ({ ...prev, [q.questionId]: nextDraft }))
    void persistAnswer(q, nextDraft, false)
  }

  const updateTextAnswer = (q: PracticeQuestionItem, text: string) => {
    if (isCompleted) return
    const nextDraft: AnswerDraft = { selectedOptionIds: [], textAnswer: text }
    setDrafts((prev) => ({ ...prev, [q.questionId]: nextDraft }))
    const prevTimer = dirtyTextTimersRef.current[q.questionId]
    if (prevTimer) clearTimeout(prevTimer)
    dirtyTextTimersRef.current[q.questionId] = setTimeout(() => {
      void persistAnswer(q, nextDraft, false)
    }, 650)
  }

  const stats = useMemo(() => {
    const total = session.questions.length
    let answered = 0
    let checked = 0
    let correct = 0
    let wrong = 0
    for (const q of session.questions) {
      if (isQuestionAnswered(q, drafts[q.questionId])) answered += 1
      if (q.checked || isCompleted) {
        if (q.checked) checked += 1
        if (q.isCorrect === true) correct += 1
        else if (q.isCorrect === false) wrong += 1
      }
    }
    return { total, answered, unanswered: Math.max(0, total - answered), checked, correct, wrong }
  }, [drafts, isCompleted, session.questions])

  // ===== MÀN HÌNH TỔNG KẾT & XEM LẠI ĐÁP ÁN =====
  if (isCompleted) {
    const wrongCount = session.questions.filter((q) => q.isCorrect === false).length
    const correctCount = session.questions.filter((q) => q.isCorrect === true).length
    const filteredQuestions = session.questions.filter((q) => {
      if (reviewFilter === 'WRONG') return q.isCorrect === false
      if (reviewFilter === 'CORRECT') return q.isCorrect === true
      return true
    })

    return (
      <div className="min-w-0 space-y-5">
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0A54C2]/25 bg-[#EAF2FF] px-4 py-2.5 text-xs font-semibold text-[#0A54C2] dark:border-[#8EC5FF]/30 dark:bg-[#132A47] dark:text-[#8EC5FF]"
        >
          <span className="inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">verified_user</span>
            Không gian luyện tập cá nhân — kết quả hoàn toàn tách biệt với điểm thi và sổ điểm chính thức.
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${modeMeta.badgeCls}`}>
            {modeMeta.shortLabel}
          </span>
        </div>

        {/* Summary Header */}
        <div className="tq-card min-w-0 space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {session.courseTitle && (
                  <span className="text-xs font-semibold text-[#086FB5] dark:text-[#7DC1FF]">{session.courseTitle}</span>
                )}
                {isMockExam && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
                    Đề thi thử — không tính điểm chính thức
                  </span>
                )}
              </div>
              <h1 className="break-words text-xl font-bold text-[var(--lms-ink)]">{session.title}</h1>
              <p className="text-xs text-[var(--lms-ink-muted)] tabular-nums">
                Hoàn thành lúc {formatDateTimeVi(session.completedAt || session.startedAt)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {wrongCount > 0 && onStartWrongReview && (
                <button
                  type="button"
                  onClick={onStartWrongReview}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D97706]/40 bg-amber-50 px-3.5 text-xs font-bold text-[#D97706] transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">history_edu</span>
                  Ôn lại câu sai
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] px-4 text-xs font-bold !text-white transition-colors hover:bg-[#0844A0]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                Quay lại Trung tâm luyện tập
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-4">
              <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Độ chính xác tổng</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">
                {formatAccuracy(session.accuracyPercent)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-4">
              <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Số câu đúng</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#0E7A5F] dark:text-[#6EE7A0]">
                {session.correctCount}/{session.totalQuestions}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-4">
              <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Đã trả lời</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">
                {session.answeredCount}/{session.totalQuestions}
              </p>
            </div>
          </div>
        </div>

        {/* Topic Breakdown */}
        {session.topicBreakdown.length > 0 && (
          <section aria-label="Phân tích thành thạo theo chủ đề" className="tq-card min-w-0 space-y-3 p-5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#0A54C2] dark:text-[#8EC5FF]" aria-hidden="true">
                analytics
              </span>
              <h2 className="tq-section-title">Phân tích thành thạo theo chủ đề</h2>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {session.topicBreakdown.map((tb, idx) => {
                const m = MASTERY_META[tb.status]
                const pct = tb.accuracyPercent !== null ? Math.max(0, Math.min(100, tb.accuracyPercent)) : 0
                return (
                  <div
                    key={`${tb.topic}-${idx}`}
                    className="min-w-0 space-y-2 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-bold text-[var(--lms-ink)]">{tb.topic}</p>
                      <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${m.badgeCls}`}>
                        {m.label}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--lms-border)]">
                      <div className={`h-full rounded-full transition-all ${m.barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--lms-ink-muted)] tabular-nums">
                      <span>Đúng {tb.correct}/{tb.total} câu</span>
                      <span className="font-bold text-[var(--lms-ink)]">{formatAccuracy(tb.accuracyPercent)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Question-by-question Review */}
        <section aria-label="Xem lại từng câu hỏi" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="tq-section-title">Xem lại chi tiết từng câu ({filteredQuestions.length})</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `Tất cả (${session.questions.length})` },
                  { id: 'WRONG', label: `Câu sai (${wrongCount})` },
                  { id: 'CORRECT', label: `Câu đúng (${correctCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                    reviewFilter === tab.id
                      ? 'bg-[#0A54C2] !text-white'
                      : 'border border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:text-[var(--lms-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="tq-card p-6 text-center text-xs text-[var(--lms-ink-muted)]">
              Không có câu hỏi nào thuộc bộ lọc này.
            </div>
          ) : (
            filteredQuestions.map((q) => {
              const text = isPracticeTextType(q.questionType)
              const answered = isQuestionAnswered(q, {
                selectedOptionIds: q.selectedOptionIds,
                textAnswer: q.textAnswer,
              })
              const correctIds = q.feedback?.correctOptionIds?.length
                ? q.feedback.correctOptionIds
                : q.options.filter((o) => o.isCorrect === true).map((o) => o.id)

              return (
                <article
                  key={q.questionId}
                  className="tq-card min-w-0 space-y-3 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tq-badge">{practiceQuestionTypeLabel(q.questionType)}</span>
                        {q.topic && <span className="tq-badge">{q.topic}</span>}
                        {q.difficulty && <span className="tq-badge">{practiceDifficultyLabel(q.difficulty)}</span>}
                        {q.bloomLevel && <span className="tq-badge">Bloom: {practiceBloomLabel(q.bloomLevel)}</span>}
                      </div>
                      <h3 className="break-words text-sm font-bold text-[var(--lms-ink)] sm:text-base">
                        Câu {q.orderNo}. {q.prompt}
                      </h3>
                    </div>
                    <ResultBadge isCorrect={q.isCorrect} answered={answered} />
                  </div>

                  {text ? (
                    <div className="space-y-2">
                      <div className="whitespace-pre-wrap break-words rounded-xl bg-[var(--lms-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--lms-ink)]">
                        {q.textAnswer || <span className="italic text-[var(--lms-ink-muted)]">Bạn đã bỏ trống câu này.</span>}
                      </div>
                      {q.answerKey && (
                        <div className="rounded-xl border border-[#0E7A5F]/30 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-[#0E7A5F] dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-[#6EE7A0]">
                          <strong>Đáp án gợi ý: </strong>{q.answerKey}
                        </div>
                      )}
                      {q.rubricGuide && (
                        <div className="rounded-xl border border-[#0A54C2]/25 bg-[#EAF2FF]/70 px-3.5 py-2.5 text-xs text-[var(--lms-ink)] dark:border-[#8EC5FF]/25 dark:bg-[#132A47]/60">
                          <strong className="text-[#0A54C2] dark:text-[#8EC5FF]">Tiêu chí đối chiếu: </strong>{q.rubricGuide}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => {
                        const selected = q.selectedOptionIds.includes(opt.id)
                        const isRight = opt.isCorrect === true || correctIds.includes(opt.id)
                        const tone = isRight
                          ? 'border-[#0E7A5F] bg-emerald-50/80 dark:border-emerald-500/60 dark:bg-emerald-950/30'
                          : selected
                            ? 'border-[#BE123C]/70 bg-rose-50/80 dark:border-rose-500/50 dark:bg-rose-950/30'
                            : 'border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/50'
                        return (
                          <div key={opt.id} className={`flex min-w-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${tone}`}>
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                isRight
                                  ? 'bg-[#0E7A5F] !text-white'
                                  : selected
                                    ? 'bg-[#BE123C] !text-white'
                                    : 'border border-[var(--lms-border-strong)] text-[var(--lms-ink-muted)]'
                              }`}
                              aria-hidden="true"
                            >
                              {isRight ? (
                                <span className="material-symbols-outlined text-[16px]">check</span>
                              ) : (
                                String.fromCharCode(65 + oi)
                              )}
                            </span>
                            <span className="min-w-0 flex-1 break-words text-[var(--lms-ink)]">{opt.content}</span>
                            {selected && (
                              <span className="shrink-0 text-[11px] font-bold text-[var(--lms-ink-muted)]">Bạn chọn</span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {q.explanation && (
                    <div className="rounded-xl border border-[#0A54C2]/20 bg-[#EAF2FF]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--lms-ink)] dark:border-[#8EC5FF]/25 dark:bg-[#132A47]/60">
                      <strong className="text-[#0A54C2] dark:text-[#8EC5FF]">Giải thích chi tiết: </strong>
                      {q.explanation}
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      </div>
    )
  }

  // ===== MÀN HÌNH ĐANG LÀM BÀI LUYỆN TẬP =====
  const q = session.questions[currentIdx]
  if (!q) {
    return (
      <div className="tq-card space-y-3 p-6 text-center">
        <p className="text-sm font-bold text-[var(--lms-ink)]">Phiên luyện tập này chưa có câu hỏi nào.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center rounded-xl bg-[#0A54C2] px-4 text-xs font-bold !text-white hover:bg-[#0844A0]"
        >
          Quay lại Trung tâm luyện tập
        </button>
      </div>
    )
  }

  const currentDraft = drafts[q.questionId] ?? { selectedOptionIds: [], textAnswer: '' }
  const isText = isPracticeTextType(q.questionType)
  const answeredCurrent = isQuestionAnswered(q, currentDraft)
  const canRevealNow = !isMockExam && q.checked
  const correctIds = q.feedback?.correctOptionIds?.length
    ? q.feedback.correctOptionIds
    : q.options.filter((o) => o.isCorrect === true).map((o) => o.id)
  const isLowTime = remainingMs !== null && remainingMs <= 60_000

  return (
    <div className="min-w-0 space-y-4">
      {/* Top isolation banner & session header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lms-border)] pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface)] px-2.5 text-xs font-semibold text-[var(--lms-ink-muted)] hover:text-[var(--lms-ink)]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
              Thoát
            </button>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${modeMeta.badgeCls}`}>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{modeMeta.icon}</span>
              {isMockExam ? 'Đề thi thử — không tính điểm chính thức' : modeMeta.shortLabel}
            </span>
          </div>
          <h1 className="break-words text-lg font-bold text-[var(--lms-ink)]">{session.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isMockExam && remainingMs !== null && (
            <div
              role="timer"
              aria-label="Thời gian còn lại"
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 font-mono text-sm font-bold tabular-nums ${
                isLowTime
                  ? 'border-rose-300 bg-rose-50 text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-300'
                  : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink)]'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">timer</span>
              {formatCountdown(remainingMs)}
            </div>
          )}
          <span className="inline-flex h-9 items-center rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] px-3 text-xs font-bold tabular-nums text-[var(--lms-ink)]">
            Đã làm: {stats.answered}/{stats.total}
          </span>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Question Navigator */}
        <aside aria-label="Điều hướng câu hỏi luyện tập" className="tq-card min-w-0 space-y-4 p-4 lg:sticky lg:top-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--lms-ink)]">
              Danh sách câu hỏi
            </p>
            {savingId && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--lms-ink-muted)]">
                <Spinner size={12} />Đang lưu
              </span>
            )}
          </div>

          <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5">
            {session.questions.map((qq, idx) => {
              const cur = idx === currentIdx
              const done = isQuestionAnswered(qq, drafts[qq.questionId])
              let tone = 'border-[var(--lms-border-strong)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:border-[#0A54C2]/50'
              if (cur) {
                tone = 'border-transparent bg-[#0A54C2] !text-white shadow-sm'
              } else if (!isMockExam && qq.checked && qq.isCorrect === true) {
                tone = 'border-[#0E7A5F]/50 bg-emerald-50 text-[#0E7A5F] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-[#6EE7A0]'
              } else if (!isMockExam && qq.checked && qq.isCorrect === false) {
                tone = 'border-[#BE123C]/50 bg-rose-50 text-[#BE123C] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
              } else if (done) {
                tone = 'border-[#086FB5]/40 bg-[#EAF2FF] text-[#086FB5] dark:border-[#7DC1FF]/35 dark:bg-[#132A47] dark:text-[#8EC5FF]'
              }
              return (
                <button
                  key={qq.questionId}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  aria-current={cur ? 'step' : undefined}
                  aria-label={`Câu ${idx + 1}: ${done ? 'đã làm' : 'chưa làm'}`}
                  className={`flex aspect-square min-h-9 items-center justify-center rounded-xl border-2 text-xs font-bold tabular-nums transition-colors ${tone}`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          <div className="space-y-1.5 border-t border-[var(--lms-border)] pt-3 text-[11px] text-[var(--lms-ink-muted)]">
            <p className="tabular-nums">Đã trả lời: <strong className="text-[var(--lms-ink)]">{stats.answered}/{stats.total}</strong></p>
            {!isMockExam && (
              <p className="tabular-nums">
                Đã kiểm tra: <strong className="text-[var(--lms-ink)]">{stats.checked}</strong>
                {stats.checked > 0 ? ` · Đúng ${stats.correct}` : ''}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={completing}
            onClick={() => setConfirmOpen(true)}
            className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold !text-white transition-colors disabled:opacity-50 ${
              isMockExam ? 'bg-[#0E7A5F] hover:bg-[#0B614C]' : 'bg-[#0A54C2] hover:bg-[#0844A0]'
            }`}
          >
            {completing && <Spinner size={14} />}
            {isMockExam ? 'Nộp đề thi thử' : 'Hoàn thành phiên luyện tập'}
          </button>
        </aside>

        {/* Active Question Workspace */}
        <section aria-label={`Câu hỏi ${currentIdx + 1}`} className="tq-card min-w-0 space-y-5 p-4 sm:p-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                  Câu {currentIdx + 1}/{session.questions.length}
                </span>
                <span className="tq-badge">{practiceQuestionTypeLabel(q.questionType)}</span>
                {q.topic && <span className="tq-badge">{q.topic}</span>}
                {q.difficulty && <span className="tq-badge">{practiceDifficultyLabel(q.difficulty)}</span>}
                {q.bloomLevel && <span className="tq-badge">Bloom: {practiceBloomLabel(q.bloomLevel)}</span>}
              </div>
              {canRevealNow && <ResultBadge isCorrect={q.isCorrect} answered={answeredCurrent} />}
            </div>

            <h2 className="break-words text-base font-bold leading-relaxed text-[var(--lms-ink)] sm:text-lg">
              {q.prompt}
            </h2>
            <p className="text-xs font-medium text-[var(--lms-ink-muted)]">
              {QUESTION_HINT[q.questionType] || 'Chọn đáp án của bạn:'}
            </p>
          </div>

          {isText ? (
            <div className="space-y-2">
              {q.questionType === 'SHORT_ANSWER' ? (
                <input
                  type="text"
                  value={currentDraft.textAnswer}
                  onChange={(e) => updateTextAnswer(q, e.target.value)}
                  placeholder="Nhập câu trả lời ngắn của bạn…"
                  className="w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3.5 py-2.5 text-sm text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25"
                />
              ) : (
                <textarea
                  rows={q.questionType === 'PRACTICAL' ? 6 : 5}
                  value={currentDraft.textAnswer}
                  onChange={(e) => updateTextAnswer(q, e.target.value)}
                  placeholder={
                    q.questionType === 'PRACTICAL'
                      ? 'Mô tả thao tác thực hiện hoặc dán liên kết bài thực hành của bạn…'
                      : 'Trình bày câu trả lời của bạn tại đây…'
                  }
                  className="w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25"
                />
              )}
              <div className="flex items-center justify-between text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                <span>
                  {q.questionType === 'SHORT_ANSWER'
                    ? 'Hệ thống tự đối chiếu theo đáp án chuẩn.'
                    : 'Câu tự luận/thực hành được đối chiếu theo gợi ý đáp án chuẩn.'}
                </span>
                <span>{countWords(currentDraft.textAnswer)} từ</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {q.options.map((opt, oi) => {
                const selected = currentDraft.selectedOptionIds.includes(opt.id)
                const isRight = canRevealNow && (opt.isCorrect === true || correctIds.includes(opt.id))
                const isWrongSelected = canRevealNow && selected && !isRight && correctIds.length > 0
                let cardCls = 'border-[var(--lms-border)] bg-[var(--lms-surface)] hover:border-[#0A54C2]/50'
                if (isRight) {
                  cardCls = 'border-[#0E7A5F] bg-emerald-50/80 dark:border-emerald-500/60 dark:bg-emerald-950/30'
                } else if (isWrongSelected) {
                  cardCls = 'border-[#BE123C] bg-rose-50/80 dark:border-rose-500/60 dark:bg-rose-950/30'
                } else if (selected) {
                  cardCls = 'border-[#0A54C2] bg-[#EAF2FF] dark:border-[#8EC5FF] dark:bg-[#132A47]'
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectOption(q, opt.id)}
                    aria-pressed={selected}
                    className={`flex min-w-0 items-center gap-3 rounded-xl border-2 px-3.5 py-3 text-left text-sm transition-colors ${cardCls}`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isRight
                          ? 'bg-[#0E7A5F] !text-white'
                          : isWrongSelected
                            ? 'bg-[#BE123C] !text-white'
                            : selected
                              ? 'bg-[#0A54C2] !text-white'
                              : 'border border-[var(--lms-border-strong)] text-[var(--lms-ink-muted)]'
                      }`}
                      aria-hidden="true"
                    >
                      {q.questionType === 'MULTI_CHOICE' && selected && !isRight && !isWrongSelected ? (
                        <span className="material-symbols-outlined text-[16px]">check</span>
                      ) : isRight ? (
                        <span className="material-symbols-outlined text-[16px]">check</span>
                      ) : isWrongSelected ? (
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      ) : (
                        String.fromCharCode(65 + oi)
                      )}
                    </span>
                    <span className="min-w-0 flex-1 break-words font-medium text-[var(--lms-ink)]">
                      {opt.content}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Immediate feedback for TOPIC_DRILL & WRONG_REVIEW */}
          {canRevealNow && (
            <div
              role="status"
              className={`space-y-2 rounded-xl border p-4 text-xs leading-relaxed ${
                q.isCorrect === true
                  ? 'border-[#0E7A5F]/35 bg-emerald-50/75 text-[#0E7A5F] dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-[#6EE7A0]'
                  : q.isCorrect === false
                    ? 'border-[#BE123C]/35 bg-rose-50/75 text-[#BE123C] dark:border-rose-500/35 dark:bg-rose-950/30 dark:text-rose-200'
                    : 'border-[#D97706]/35 bg-amber-50/75 text-[#B45309] dark:border-amber-500/35 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              <p className="text-sm font-bold">
                {q.isCorrect === true
                  ? 'Chính xác! Bạn đã nắm chắc ý này.'
                  : q.isCorrect === false
                    ? 'Chưa chính xác — hãy xem đáp án đúng và giải thích bên dưới.'
                    : 'Đã lưu câu trả lời — hãy tự đối chiếu với đáp án gợi ý bên dưới.'}
              </p>
              {q.feedback?.message && <p>{q.feedback.message}</p>}
              {q.answerKey && (
                <p className="text-[var(--lms-ink)]">
                  <strong>Đáp án chuẩn: </strong>{q.answerKey}
                </p>
              )}
              {q.rubricGuide && (
                <p className="text-[var(--lms-ink)]">
                  <strong>Gợi ý chấm/đối chiếu: </strong>{q.rubricGuide}
                </p>
              )}
              {q.explanation && (
                <p className="text-[var(--lms-ink)]">
                  <strong>Giải thích chi tiết: </strong>{q.explanation}
                </p>
              )}
            </div>
          )}

          {/* Action footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--lms-border)] pt-4">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--lms-border-strong)] px-3.5 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_left</span>
              Câu trước
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {!isMockExam && (
                <button
                  type="button"
                  disabled={!answeredCurrent || checkingId === q.questionId}
                  onClick={() => void persistAnswer(q, currentDraft, true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-4 text-xs font-bold !text-white transition-colors hover:bg-[#0B614C] disabled:opacity-40"
                >
                  {checkingId === q.questionId ? (
                    <Spinner size={14} />
                  ) : (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">fact_check</span>
                  )}
                  {checkingId === q.questionId ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
                </button>
              )}

              {currentIdx < session.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(session.questions.length - 1, i + 1))}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#0A54C2] px-4 text-xs font-bold !text-white hover:bg-[#0844A0]"
                >
                  Câu tiếp
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_right</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={completing}
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] px-4 text-xs font-bold !text-white hover:bg-[#0844A0] disabled:opacity-50"
                >
                  {completing && <Spinner size={14} />}
                  {isMockExam ? 'Nộp đề thi thử' : 'Hoàn thành phiên'}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Confirm Complete Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isMockExam ? 'Xác nhận nộp đề thi thử' : 'Xác nhận hoàn thành phiên luyện tập'}
        >
          <div className="fixed inset-0" onClick={() => !completing && setConfirmOpen(false)} aria-hidden="true" />
          <div className="relative z-10 w-full max-w-md space-y-3 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-5 shadow-2xl">
            <h2 className="text-base font-bold text-[var(--lms-ink)]">
              {isMockExam ? 'Nộp đề thi thử?' : 'Hoàn thành phiên luyện tập?'}
            </h2>
            <ul className="space-y-1 text-sm text-[var(--lms-ink)] tabular-nums">
              <li>Đã trả lời: <strong>{stats.answered}</strong>/{stats.total} câu</li>
              <li className={stats.unanswered > 0 ? 'font-semibold text-[#D97706] dark:text-amber-300' : ''}>
                Chưa trả lời: <strong>{stats.unanswered}</strong> câu
              </li>
            </ul>
            <p className="text-xs text-[var(--lms-ink-muted)]">
              {isMockExam
                ? 'Đề thi thử không tính vào điểm chính thức. Sau khi nộp, bạn sẽ thấy tổng kết độ chính xác, phân tích theo chủ đề và lời giải từng câu.'
                : 'Sau khi hoàn thành, hệ thống sẽ tổng hợp độ chính xác và cập nhật bản đồ thành thạo theo chủ đề của bạn.'}
            </p>
            {actionError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
                {actionError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={completing}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-[var(--lms-border-strong)] px-4 py-2 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-50"
              >
                Tiếp tục làm
              </button>
              <button
                type="button"
                disabled={completing}
                onClick={() => void handleComplete()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A54C2] px-4 py-2 text-xs font-bold !text-white hover:bg-[#0844A0] disabled:opacity-50"
              >
                {completing && <Spinner size={14} />}
                {completing ? 'Đang xử lý…' : isMockExam ? 'Xác nhận nộp đề' : 'Hoàn thành'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
