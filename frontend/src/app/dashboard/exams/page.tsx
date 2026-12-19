'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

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
}

interface AttemptQuestion {
  questionId: string
  orderNo: number
  points: number
  prompt: string
  explanation: string | null
  selectedOptionId: string | null
  isCorrect: boolean | null
  earnedScore: number | null
  options: { id: string; orderNo: number; content: string; isCorrect?: boolean }[]
}

interface ExamAttemptView {
  id: string
  attemptNo: number
  status: string
  startedAt: string
  expiresAt: string
  submittedAt: string | null
  score: number | null
  totalPoints: number
  passingScore: number
  passed: boolean | null
  exam: { id: string; title: string; courseTitle: string; durationMinutes: number }
  questions: AttemptQuestion[]
}

function formatRemaining(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function StudentExamsPage() {
  const [exams, setExams] = useState<MyExamItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState<ExamAttemptView | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [remainingMs, setRemainingMs] = useState<number>(0)
  const [submitting, setSubmitting] = useState(false)
  const autoSubmittedRef = useRef(false)

  const loadExams = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const res = await fetch('/api/my/exams', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => [])
      if (!res.ok) throw new Error(data?.error || 'Không tải được danh sách đề thi.')
      setExams(Array.isArray(data) ? data : [])
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải đề thi.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadExams()
  }, [loadExams])

  const submitAttempt = useCallback(async (targetAttempt: ExamAttemptView, currentAnswers: Record<string, string>) => {
    if (submitting) return
    setSubmitting(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/exam-attempts/${encodeURIComponent(targetAttempt.id)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          answers: Object.entries(currentAnswers).map(([questionId, selectedOptionId]) => ({ questionId, selectedOptionId })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.attempt) {
        setAttempt(data.attempt)
        await loadExams()
      } else {
        setError(data?.error || 'Không nộp được bài thi.')
      }
    } finally {
      setSubmitting(false)
    }
  }, [loadExams, submitting])

  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return
    autoSubmittedRef.current = false
    const tick = () => {
      const left = new Date(attempt.expiresAt).getTime() - Date.now()
      setRemainingMs(left)
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true
        void submitAttempt(attempt, answers)
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [attempt, answers, submitAttempt])

  const startExam = async (examId: string) => {
    setError('')
    const token = localStorage.getItem('tq_token')
    const res = await fetch(`/api/exams/${encodeURIComponent(examId)}/attempts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.attempt) {
      setError(data?.error || 'Không thể mở đề thi.')
      return
    }
    const nextAttempt: ExamAttemptView = data.attempt
    const initial: Record<string, string> = {}
    for (const q of nextAttempt.questions) {
      if (q.selectedOptionId) initial[q.questionId] = q.selectedOptionId
    }
    setAnswers(initial)
    setAttempt(nextAttempt)
  }

  const chooseOption = async (questionId: string, selectedOptionId: string) => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return
    setAnswers((prev) => ({ ...prev, [questionId]: selectedOptionId }))
    const token = localStorage.getItem('tq_token')
    void fetch(`/api/exam-attempts/${encodeURIComponent(attempt.id)}/answers`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ answers: [{ questionId, selectedOptionId }] }),
    }).catch(() => {})
  }

  if (attempt) {
    const isSubmitted = attempt.status === 'SUBMITTED'
    return (
      <div className="space-y-5 min-w-0">
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#77878F]">{attempt.exam.courseTitle} · Lượt {attempt.attemptNo}</p>
            <h1 className="text-lg sm:text-xl font-bold text-[#1B2124] dark:text-white">{attempt.exam.title}</h1>
          </div>
          {isSubmitted ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3.5 py-1 text-xs font-bold ${attempt.passed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                {attempt.passed ? 'Đạt' : 'Chưa đạt'} · {attempt.score ?? 0}/{attempt.totalPoints} điểm
              </span>
              <button
                type="button"
                onClick={() => setAttempt(null)}
                className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3.5 py-1.5 text-xs font-semibold text-[#1B2124] dark:text-white"
              >
                ← Danh sách đề thi
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className={`rounded-xl px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums ${remainingMs <= 60_000 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-[#EAF3FD] text-[#0872b6] dark:bg-[#143560] dark:text-[#7DB1F5]'}`}>
                ⏱ {formatRemaining(remainingMs)}
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitAttempt(attempt, answers)}
                className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {submitting ? 'Đang chấm...' : 'Nộp bài'}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {attempt.questions.map((q) => (
            <div key={q.questionId} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white">
                  Câu {q.orderNo}. {q.prompt}
                </h2>
                <span className="shrink-0 text-xs font-semibold text-[#77878F] tabular-nums">
                  {isSubmitted ? `${q.earnedScore ?? 0}/${q.points}` : `${q.points}đ`}
                </span>
              </div>

              <div className="space-y-2">
                {q.options.map((opt) => {
                  const selected = (isSubmitted ? q.selectedOptionId : answers[q.questionId]) === opt.id
                  const tone = isSubmitted
                    ? opt.isCorrect
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : selected
                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200'
                        : 'border-[#DBE6EB] dark:border-white/10'
                    : selected
                      ? 'border-[#146B34] bg-[#E6F5F0] dark:bg-emerald-950/40'
                      : 'border-[#DBE6EB] dark:border-white/10 hover:bg-[#F4F8FB] dark:hover:bg-white/5'
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSubmitted}
                      onClick={() => void chooseOption(q.questionId, opt.id)}
                      className={`w-full text-left rounded-xl border px-4 py-2.5 text-xs sm:text-sm transition-colors flex items-center gap-2.5 ${tone}`}
                    >
                      <span className="font-mono font-bold text-xs opacity-70">{String.fromCharCode(64 + opt.orderNo)}.</span>
                      <span className="flex-1">{opt.content}</span>
                      {isSubmitted && opt.isCorrect && (
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Đúng</span>
                      )}
                    </button>
                  )
                })}
              </div>

              {isSubmitted && q.explanation && (
                <div className="rounded-lg bg-[#F4F8FB] dark:bg-white/5 px-3.5 py-2 text-xs text-[#4D595E] dark:text-slate-300">
                  <strong className="text-[#1B2124] dark:text-white">Giải thích: </strong>{q.explanation}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5">
        <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">Thi thử &amp; Kiểm tra kiến thức</h1>
        <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-1">
          Làm bài trắc nghiệm đếm giờ trực tiếp cho các khóa học bạn đã ghi danh và xem kết quả chấm tự động ngay lập tức.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-40 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : exams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-[#77878F]">quiz</span>
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">Chưa có đề thi thử nào được mở</p>
          <p className="text-xs text-[#77878F]">Khi giảng viên phát hành đề kiểm tra cho khóa học của bạn, đề thi sẽ xuất hiện tại đây.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.map((exam) => {
            const canStart = Boolean(exam.activeAttemptId) || exam.attemptsUsed < exam.maxAttempts
            return (
              <div key={exam.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#3385F0]">{exam.courseTitle}</span>
                  <h2 className="text-base font-bold text-[#1B2124] dark:text-white">{exam.title}</h2>
                  {exam.description && <p className="text-xs text-[#4D595E] dark:text-slate-400">{exam.description}</p>}
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">
                    <span className="rounded-md bg-[#F4F8FB] dark:bg-white/5 px-2 py-0.5">{exam.questionCount} câu</span>
                    <span className="rounded-md bg-[#F4F8FB] dark:bg-white/5 px-2 py-0.5">{exam.durationMinutes} phút</span>
                    <span className="rounded-md bg-[#F4F8FB] dark:bg-white/5 px-2 py-0.5">Lượt: {exam.attemptsUsed}/{exam.maxAttempts}</span>
                    {exam.bestScore !== null && (
                      <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-[#146B34] dark:text-emerald-300 px-2 py-0.5">
                        Cao nhất: {exam.bestScore}/{exam.totalPoints}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canStart || exam.questionCount === 0}
                    onClick={() => void startExam(exam.id)}
                    className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    {exam.activeAttemptId ? 'Tiếp tục làm bài' : canStart ? 'Bắt đầu làm bài' : 'Đã hết lượt thi'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
