'use client'

import { useCallback, useEffect, useState } from 'react'
import { LmsApiError } from '@/lib/lmsFetch'
import { inputCls } from '@/components/ui/StateBlocks'
import { cockpitFetch, type RubricComment } from './cockpitTypes'

interface Props {
  courseId?: string | null
  /** Chèn nhận xét vào ô đang soạn (nối thêm). */
  onInsert?: (text: string) => void
  compact?: boolean
}

export default function RubricCommentBankPanel({ courseId, onInsert, compact }: Props) {
  const [comments, setComments] = useState<RubricComment[]>([])
  const [starters, setStarters] = useState<RubricComment[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [tag, setTag] = useState('')
  const [copied, setCopied] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const qs = new URLSearchParams()
      if (courseId) qs.set('courseId', courseId)
      if (q.trim()) qs.set('q', q.trim())
      const res = await cockpitFetch<{ comments?: RubricComment[]; starterComments?: RubricComment[] }>(`/api/admin/rubric-comments?${qs}`)
      setComments(res.comments ?? [])
      setStarters(res.starterComments ?? [])
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không tải được kho nhận xét.')
    } finally {
      setLoading(false)
    }
  }, [courseId, q])

  useEffect(() => {
    const t = window.setTimeout(load, q ? 250 : 0)
    return () => window.clearTimeout(t)
  }, [load, q])

  const use = async (c: RubricComment) => {
    if (onInsert) onInsert(c.content)
    else {
      try { await navigator.clipboard?.writeText(c.content); setCopied(c.id); window.setTimeout(() => setCopied(''), 1500) } catch { /* bỏ qua */ }
    }
    if (c.id && !c.isStarter && !String(c.id).startsWith('starter')) {
      cockpitFetch(`/api/admin/rubric-comments/${c.id}/use`, { method: 'POST' }).catch(() => {})
    }
  }

  const add = async () => {
    if (!draft.trim()) return
    try {
      await cockpitFetch('/api/admin/rubric-comments', { method: 'POST', json: { courseId: courseId || undefined, tag: tag.trim() || undefined, content: draft.trim() } })
      setDraft('')
      setTag('')
      setAdding(false)
      await load()
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không lưu được nhận xét.')
    }
  }

  const remove = async (c: RubricComment) => {
    try {
      await cockpitFetch(`/api/admin/rubric-comments/${c.id}`, { method: 'DELETE' })
      setComments((l) => l.filter((x) => x.id !== c.id))
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không xóa được nhận xét.')
    }
  }

  const chip = (c: RubricComment, own: boolean) => (
    <span key={c.id} className="inline-flex max-w-full items-stretch overflow-hidden rounded-full border border-[#0A54C2]/30 bg-[#0A54C2]/10 text-xs text-[#0A54C2] dark:text-[#8ec5ff]">
      <button type="button" onClick={() => use(c)} title={c.content} className="max-w-[260px] truncate px-3 py-1.5 text-left font-medium hover:bg-[#0A54C2]/10">
        {copied === c.id ? 'Đã sao chép ✓' : c.tag ? <><b>{c.tag}:</b> {c.content}</> : c.content}
      </button>
      {own && (
        <button type="button" onClick={() => remove(c)} aria-label="Xóa nhận xét này" className="border-l border-[#0A54C2]/20 px-2 hover:bg-[#BE123C]/10 hover:text-[#BE123C]">×</button>
      )}
    </span>
  )

  return (
    <div data-name="comment-bank" className={compact ? '' : 'rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] p-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-[color:var(--lms-ink)]">Kho nhận xét mẫu</h4>
        <button type="button" onClick={() => setAdding((v) => !v)} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">{adding ? 'Đóng' : '+ Thêm nhận xét'}</button>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nhận xét mẫu…" aria-label="Tìm nhận xét mẫu" className={`${inputCls} mt-2`} />
      {adding && (
        <div className="mt-2 space-y-1.5">
          <input value={tag} onChange={(e) => setTag(e.target.value)} maxLength={30} placeholder="Nhãn (tùy chọn, VD: Điểm mạnh)" aria-label="Nhãn nhận xét" className={inputCls} />
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={500} placeholder="Nội dung nhận xét mẫu…" aria-label="Nội dung nhận xét mẫu" className={inputCls} />
          <button type="button" onClick={add} disabled={!draft.trim()} className="min-h-8 rounded-lg bg-[#0A54C2] px-3 text-xs font-bold text-white disabled:opacity-50">Lưu vào kho</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#BE123C] dark:text-[#fda4af]">{error}</p>}
      {loading ? (
        <p className="mt-2 text-xs text-[color:var(--lms-ink-muted)]">Đang tải…</p>
      ) : (
        <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
          {comments.map((c) => chip(c, true))}
          {starters.map((c) => chip({ ...c, isStarter: true }, false))}
          {!comments.length && !starters.length && <p className="text-xs text-[color:var(--lms-ink-muted)]">Chưa có nhận xét nào khớp.</p>}
        </div>
      )}
      <p className="mt-1.5 text-[11px] text-[color:var(--lms-ink-muted)]">{onInsert ? 'Bấm một chip để chèn vào ô nhận xét.' : 'Bấm một chip để sao chép nhanh.'}</p>
    </div>
  )
}
