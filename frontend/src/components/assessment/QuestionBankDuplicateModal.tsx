'use client'

import { useCallback, useEffect, useState } from 'react'
import { lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { btnGhost, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import { btnDanger, modalCard, modalShell, noticeErr, noticeOk, similarityPercent, lblCls, type BankQuestion, type CourseLite } from './questionBankShared'

interface Side { id: string; prompt: string; status?: string }
interface Pair { a: Side; b: Side; similarity: number }

const side = (x: any): Side => ({
  id: String(x?.id ?? x?.questionId ?? ''),
  prompt: String(x?.prompt ?? x?.question?.prompt ?? ''),
  status: x?.status,
})

function toPairs(res: any): Pair[] {
  const list: any[] = res?.pairs ?? res?.duplicates ?? res?.groups ?? res?.items ?? []
  return list
    .map((p) => {
      const a = side(p.a ?? p.questionA ?? p.left ?? p.first ?? p.source ?? p.questions?.[0])
      const b = side(p.b ?? p.questionB ?? p.right ?? p.second ?? p.match ?? p.target ?? p.questions?.[1])
      return { a, b, similarity: similarityPercent(p.similarity ?? p.score ?? p.percent) }
    })
    .filter((p) => p.a.id && p.b.id)
}

interface Props {
  courses: CourseLite[]
  defaultCourseId: string
  allQuestions: BankQuestion[]
  onClose: () => void
  onEdit: (q: BankQuestion) => void
  onChanged: () => Promise<void>
}

export default function QuestionBankDuplicateModal({ courses, defaultCourseId, allQuestions, onClose, onEdit, onChanged }: Props) {
  const [courseId, setCourseId] = useState(defaultCourseId || courses[0]?.id || '')
  const [pairs, setPairs] = useState<Pair[]>([])
  const [loading, setLoading] = useState(false)
  const [scanned, setScanned] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [archived, setArchived] = useState<Set<string>>(new Set())

  const scan = useCallback(async () => {
    if (!courseId) return
    setLoading(true); setError(''); setNotice('')
    try {
      const res = await lmsFetch('/api/admin/question-bank/duplicates/check', { method: 'POST', json: { mode: 'SCAN', courseId } })
      setPairs(toPairs(res))
      setArchived(new Set())
      setScanned(true)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không quét được trùng lặp.')
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => { void scan() }, [scan])

  const archive = async (id: string) => {
    if (!window.confirm('Lưu trữ câu hỏi này? Câu hỏi không bị xóa và có thể khôi phục.')) return
    try {
      await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(id)}/archive`, { method: 'PATCH', json: {} })
      setArchived((s) => new Set(s).add(id))
      setNotice('Đã lưu trữ câu hỏi.')
      await onChanged()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu trữ được câu hỏi.')
    }
  }

  const edit = (id: string) => {
    const known = allQuestions.find((q) => q.id === id)
    if (known) onEdit(known)
    else setError('Câu hỏi này không nằm trong danh sách đang hiển thị. Hãy lọc theo khóa học rồi mở Sửa từ bảng.')
  }

  const Card = ({ s }: { s: Side }) => {
    const done = archived.has(s.id)
    return (
      <div className={`min-w-0 rounded-xl border p-3 space-y-2 ${done ? 'opacity-60 border-[#E4EAF2] dark:border-white/10' : 'border-[#E4EAF2] dark:border-white/10'} bg-white dark:bg-[#172130]`}>
        <p className="text-xs text-[#1B2124] dark:text-white break-words line-clamp-4">{s.prompt}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btnGhost} !py-1`} disabled={done} onClick={() => edit(s.id)}>Sửa</button>
          <button type="button" className={`${btnDanger} !py-1`} disabled={done} onClick={() => void archive(s.id)}>{done ? 'Đã lưu trữ' : 'Lưu trữ'}</button>
        </div>
      </div>
    )
  }

  return (
    <div className={modalShell} role="dialog" aria-modal="true" aria-label="Kiểm tra trùng lặp ngân hàng">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className={`${modalCard} max-w-4xl space-y-3`}>
        <h3 className="text-base font-bold text-[#17325C] dark:text-white">Kiểm tra trùng lặp ngân hàng câu hỏi</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className={`${lblCls} flex-1 min-w-[12rem]`}>Khóa học
            <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <button type="button" className={btnGhost} onClick={() => void scan()} disabled={loading}>Quét lại</button>
        </div>
        {error && <div role="alert" className={noticeErr}>{error}</div>}
        {notice && <div role="status" className={noticeOk}>{notice}</div>}

        {loading ? (
          <p className="flex items-center gap-2 text-xs text-[#5f6b7e] dark:text-slate-400"><Spinner size={16} label="Đang quét" />Đang quét ngân hàng câu hỏi…</p>
        ) : scanned && pairs.length === 0 && !error ? (
          <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 p-6 text-center text-xs text-[#5f6b7e] dark:text-slate-400">Không phát hiện cặp câu hỏi trùng hoặc gần trùng (0 cặp).</div>
        ) : (
          <ul className="space-y-3">
            {pairs.map((p, i) => (
              <li key={`${p.a.id}-${p.b.id}-${i}`} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 p-3 space-y-2">
                <p className="text-xs font-bold text-[#B45309] dark:text-amber-300 tabular-nums">Tương đồng {p.similarity}%</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2"><Card s={p.a} /><Card s={p.b} /></div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  )
}
