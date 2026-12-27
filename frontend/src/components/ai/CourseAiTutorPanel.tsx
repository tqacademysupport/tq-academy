'use client'

import { useState } from 'react'
import { LmsApiError, lmsFetch } from '@/lib/lmsFetch'
import { inputCls } from '@/components/ui/StateBlocks'
import { useAiStatus } from './useAiStatus'

interface Props {
  courseId: string
  lessonId?: string
  lessonTitle?: string
}

interface TutorSource { lessonId?: string; title?: string; name?: string }
interface TutorResponse {
  answer?: string
  sources?: (TutorSource | string)[]
  remainingToday?: number | null
  fallback?: boolean
  message?: string
}

interface Turn {
  question: string
  answer: string
  sources: string[]
  fallback: boolean
}

export default function CourseAiTutorPanel({ courseId, lessonId, lessonTitle }: Props) {
  const ai = useAiStatus()
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ code?: string; message: string } | null>(null)
  const [remaining, setRemaining] = useState<number | null | undefined>(undefined)

  if (ai.state === 'loading') return null
  const status = ai.state === 'ready' ? ai.status : null
  const enabled = !!status && status.enabled && status.studentTutorEnabled

  if (!enabled) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-[#5f6b7e] dark:text-slate-400" data-name="ai-tutor-off">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">smart_toy</span>
        Trợ lý AI học tập hiện chưa bật
      </p>
    )
  }

  const left = remaining !== undefined ? remaining : status?.remainingToday

  const ask = async (e: React.FormEvent) => {
    e.preventDefault()
    const q = question.trim()
    if (!q || loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await lmsFetch<TutorResponse>('/api/ai/tutor', { method: 'POST', json: { courseId, lessonId: lessonId || undefined, question: q, message: q } })
      setRemaining(res.remainingToday)
      setTurns((prev) => [
        ...prev,
        {
          question: q,
          answer: res.answer || res.message || '',
          sources: (res.sources || []).map((s) => (typeof s === 'string' ? s : s.title || s.name || '')).filter(Boolean),
          fallback: res.fallback === true,
        },
      ])
      setQuestion('')
    } catch (err) {
      const e2 = err as LmsApiError
      const code = e2.code || (e2.details as any)?.code
      if (code === 'EXAM_IN_PROGRESS') setError({ code, message: 'Bạn đang có bài thi chưa nộp trong khóa học này, nên trợ lý AI tạm khóa cho đến khi bạn nộp bài.' })
      else if (code === 'AI_QUOTA_EXCEEDED' || e2.status === 429) setError({ code: 'AI_QUOTA_EXCEEDED', message: 'Bạn đã dùng hết lượt hỏi AI hôm nay. Lượt hỏi sẽ được làm mới vào ngày mai.' })
      else setError({ code, message: e2.message || 'Trợ lý AI chưa trả lời được. Vui lòng thử lại.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <section data-name="ai-tutor" className="rounded-xl border border-[#B9DDC7] dark:border-emerald-500/30 bg-[#EAF4EE] dark:bg-emerald-950/20">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-[#106C3B] dark:text-emerald-300">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">smart_toy</span>
          Trợ lý AI học tập
        </span>
        <span className="flex items-center gap-2 text-[11px] tabular-nums text-[#106C3B] dark:text-emerald-300">
          {left !== null && left !== undefined && <span>Còn {left} lượt hôm nay</span>}
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{open ? 'expand_less' : 'expand_more'}</span>
        </span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-[#B9DDC7] dark:border-emerald-500/30 px-4 py-3">
          <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">
            Chỉ trả lời dựa trên học liệu của khóa học này{lessonTitle ? <> (đang xem: <strong>{lessonTitle}</strong>)</> : null}. Hãy đối chiếu với bài giảng gốc.
          </p>

          {turns.map((t, i) => (
            <div key={i} className="space-y-1.5 rounded-lg bg-white dark:bg-[#111822] p-3">
              <p className="text-xs font-semibold text-[#182033] dark:text-white">Bạn: {t.question}</p>
              {t.fallback && (
                <p role="status" className="rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 px-2 py-1 text-[11px] text-amber-900 dark:text-amber-200">
                  Trợ lý AI đang dùng chế độ dự phòng — câu trả lời có thể chưa đầy đủ.
                </p>
              )}
              <p className="whitespace-pre-wrap text-sm text-[#182033] dark:text-slate-100">{t.answer || 'Không có nội dung trả lời.'}</p>
              {t.sources.length > 0 ? (
                <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">
                  Nguồn bài học: {t.sources.join(' · ')}
                </p>
              ) : (
                <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">Không có bài học nguồn phù hợp.</p>
              )}
            </div>
          ))}

          {error && (
            <p role="alert" className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {error.message}
            </p>
          )}

          <form onSubmit={ask} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={1000}
              className={inputCls}
              placeholder="Hỏi về bài học đang xem…"
              aria-label="Câu hỏi cho trợ lý AI"
              disabled={loading || error?.code === 'EXAM_IN_PROGRESS'}
            />
            <button
              type="submit"
              disabled={loading || !question.trim() || error?.code === 'EXAM_IN_PROGRESS'}
              className="shrink-0 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Đang trả lời…' : 'Hỏi AI'}
            </button>
          </form>
        </div>
      )}
    </section>
  )
}
