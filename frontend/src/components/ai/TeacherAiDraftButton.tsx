'use client'

import { useState } from 'react'
import { LmsApiError, lmsFetch } from '@/lib/lmsFetch'
import { btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import { useAiStatus } from './useAiStatus'

export interface AiQuestionDraft {
  questionType?: string
  type?: string
  difficulty?: string
  prompt?: string
  points?: number
  explanation?: string | null
  answerKey?: string | null
  rubricGuide?: string | null
  options?: { content: string; isCorrect: boolean }[]
}

type Props =
  | {
      mode: 'QUESTIONS'
      courseId: string
      label?: string
      /** Gợi ý ban đầu cho ô yêu cầu (VD loại câu hỏi). */
      context?: Record<string, unknown>
      onApply: (draft: AiQuestionDraft) => void
    }
  | {
      mode: 'LESSON_OUTLINE'
      courseId: string
      label?: string
      context?: Record<string, unknown>
      onApply: (draft: string) => void
    }
  | {
      mode: 'RUBRIC_FEEDBACK'
      courseId?: string
      label?: string
      context?: Record<string, unknown>
      onApply: (draft: string) => void
    }

interface AssistResponse {
  drafts?: AiQuestionDraft[]
  questions?: AiQuestionDraft[]
  items?: AiQuestionDraft[]
  draft?: AiQuestionDraft | string | boolean
  suggestedFeedback?: string
  outline?: string
  content?: string
  feedback?: string
  suggestion?: string
  fallback?: boolean
  fallbackReason?: string
  message?: string
}

export default function TeacherAiDraftButton(props: Props) {
  const ai = useAiStatus()
  const [open, setOpen] = useState(false)
  const [instruction, setInstruction] = useState('')
  const [count, setCount] = useState('3')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [questions, setQuestions] = useState<AiQuestionDraft[]>([])
  const [text, setText] = useState('')
  const [fallback, setFallback] = useState(false)

  if (ai.state !== 'ready' || !ai.status.enabled || !ai.status.teacherAssistantEnabled) return null

  const isQuestions = props.mode === 'QUESTIONS'
  const isOutline = props.mode === 'LESSON_OUTLINE'
  const label = props.label || (isQuestions ? 'Tạo nháp bằng AI' : isOutline ? 'Gợi ý dàn ý bài học bằng AI' : 'Gợi ý nhận xét bằng AI')

  const generate = async () => {
    setLoading(true)
    setError('')
    setQuestions([])
    setText('')
    try {
      const ctx = props.context || {}
      const topic = instruction.trim()
        || (typeof ctx.assignmentTitle === 'string' && ctx.assignmentTitle.trim())
        || (isQuestions ? 'Nội dung bài học chính trong khóa' : isOutline ? 'Dàn ý bài học cho khóa này' : 'Nhận xét bài nộp học viên')
      const res = await lmsFetch<AssistResponse>('/api/ai/teacher-assist', {
        method: 'POST',
        json: {
          mode: props.mode,
          courseId: props.courseId || undefined,
          topic,
          instruction: instruction.trim() || undefined,
          ...(isQuestions ? { count: Math.min(10, Math.max(1, Number(count) || 3)) } : {}),
          ...ctx,
        },
      })
      setFallback(res.fallback === true)
      if (isQuestions) {
        const rawList = res.drafts || res.questions || res.items || (res.draft && typeof res.draft === 'object' ? [res.draft] : [])
        const list = rawList.map((q) => ({ ...q, questionType: q.questionType || q.type || 'SINGLE_CHOICE' }))
        if (list.length === 0) setError(res.message || 'AI chưa tạo được bản nháp nào. Hãy mô tả cụ thể hơn.')
        setQuestions(list)
      } else {
        const t = res.outline || res.content || res.suggestedFeedback || res.feedback || res.suggestion || (typeof res.draft === 'string' ? res.draft : '') || ''
        if (!t) setError(res.message || (isOutline ? 'AI chưa gợi ý được dàn ý.' : 'AI chưa gợi ý được nhận xét.'))
        setText(t)
      }
    } catch (err) {
      const e = err as LmsApiError
      const code = e.code || (e.details as any)?.code
      if (e.status === 429 || code === 'AI_QUOTA_EXCEEDED') setError('Đã hết lượt dùng AI hôm nay.')
      else if (e.status === 403) setError('Bạn không có quyền dùng trợ lý AI cho khóa học này.')
      else setError(e.message || 'Không gọi được trợ lý AI.')
    } finally {
      setLoading(false)
    }
  }

  const apply = (draft: AiQuestionDraft | string) => {
    if (props.mode === 'QUESTIONS') props.onApply(draft as AiQuestionDraft)
    else props.onApply(String(draft))
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#B9DDC7] bg-[#EAF4EE] px-2.5 py-1 text-xs font-semibold text-[#106C3B] hover:bg-[#D7EDDF] dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300"
      >
        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">auto_awesome</span>
        {label}
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={label}>
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] bg-white shadow-2xl dark:border-white/10 dark:bg-[#131C2B]">
            <div className="flex items-center justify-between gap-3 border-b border-[#E4EAF2] p-4 dark:border-white/10">
              <h2 className="text-base font-bold text-[#182033] dark:text-white">{label}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="rounded-lg p-1 text-[#5F6B7E]">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4">
              <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
                {isQuestions ? 'Chủ đề / yêu cầu' : isOutline ? 'Chủ đề bài học / yêu cầu' : 'Điều bạn muốn nhấn mạnh (không bắt buộc)'}
                <textarea rows={2} value={instruction} onChange={(e) => setInstruction(e.target.value)} className={`${inputCls} mt-1`} placeholder={isQuestions ? 'VD: Câu hỏi về vòng lặp for, mức trung bình' : isOutline ? 'VD: Bài 3 – Vòng lặp for, 45 phút, có bài tập thực hành' : 'VD: Khích lệ, nêu 2 điểm cần cải thiện'} />
              </label>
              {isQuestions && (
                <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
                  Số câu (1–10)
                  <input type="number" min={1} max={10} value={count} onChange={(e) => setCount(e.target.value)} className={`${inputCls} mt-1 w-24 tabular-nums`} />
                </label>
              )}
              <button type="button" onClick={() => void generate()} disabled={loading} className={btnPrimary}>
                {loading ? 'AI đang soạn…' : 'Tạo bản nháp'}
              </button>

              {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">{error}</p>}
              {fallback && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">AI đang ở chế độ dự phòng — hãy kiểm tra kỹ nội dung.</p>}

              {(questions.length > 0 || text) && (
                <p className="rounded-lg bg-[#EAF4EE] px-3 py-1.5 text-[11px] font-bold text-[#106C3B] dark:bg-emerald-950/40 dark:text-emerald-300">
                  Bản nháp AI — cần giảng viên kiểm duyệt
                </p>
              )}

              {questions.map((q, i) => (
                <div key={i} className="space-y-1.5 rounded-xl border border-[#E4EAF2] p-3 dark:border-white/10">
                  <p className="text-sm font-semibold text-[#182033] dark:text-white">{i + 1}. {q.prompt}</p>
                  <p className="text-[11px] text-[#5F6B7E] dark:text-slate-400">{q.questionType || 'SINGLE_CHOICE'} · {q.difficulty || 'MEDIUM'}</p>
                  {q.options && q.options.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-[#182033] dark:text-slate-200">
                      {q.options.map((o, j) => (
                        <li key={j} className="flex gap-1.5">
                          <span aria-hidden="true">{o.isCorrect ? '✓' : '○'}</span>
                          <span className={o.isCorrect ? 'font-semibold' : ''}>{o.content}{o.isCorrect && <span className="ml-1 text-[#146B34] dark:text-emerald-300">(đáp án đúng)</span>}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {q.answerKey && <p className="text-xs text-[#182033] dark:text-slate-200">Đáp án: {q.answerKey}</p>}
                  <button type="button" onClick={() => apply(q)} className={btnGhost}>Đưa vào form</button>
                </div>
              ))}

              {text && (
                <div className="space-y-2">
                  <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} aria-label={isOutline ? 'Bản nháp dàn ý' : 'Bản nháp nhận xét'} />
                  <button type="button" onClick={() => apply(text)} className={btnPrimary}>{isOutline ? 'Chèn vào mô tả bài học' : 'Đưa vào ô nhận xét'}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
