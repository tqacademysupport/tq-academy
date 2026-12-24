'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatPosition, learnFetch } from './learnShared'

export interface LessonNoteItem {
  id: string
  userId: string
  courseId: string
  lessonId: string
  timestampSec: number | null
  content: string
  isBookmark: boolean
  tag: string
  createdAt: string
  updatedAt: string
}

interface Props {
  lessonId: string
  getCurrentTime: () => number
  onSeekTo: (sec: number) => void
  /** Tăng giá trị để focus ô nhập (phím tắt N). */
  focusSignal?: number
  onCountChange?: (lessonId: string, count: number) => void
  canSeek?: boolean
}

const TAGS = ['Quan trọng', 'Cần hỏi lại', 'Thực hành']

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export default function LessonNotebookPanel({ lessonId, getCurrentTime, onSeekTo, focusSignal = 0, onCountChange, canSeek = true }: Props) {
  const [notes, setNotes] = useState<LessonNoteItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [onlyBookmarks, setOnlyBookmarks] = useState(false)
  const [online, setOnline] = useState(true)

  const [content, setContent] = useState('')
  const [attachTime, setAttachTime] = useState(true)
  const [isBookmark, setIsBookmark] = useState(false)
  const [tag, setTag] = useState('')
  const [nowSec, setNowSec] = useState(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const textRef = useRef<HTMLTextAreaElement | null>(null)
  const countCb = useRef(onCountChange)
  countCb.current = onCountChange
  const filtered = !!debouncedQ || onlyBookmarks

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q.trim()), 300)
    return () => window.clearTimeout(t)
  }, [q])

  useEffect(() => {
    setOnline(navigator.onLine)
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    const read = () => setNowSec(Math.floor(getCurrentTime() || 0))
    read()
    const t = window.setInterval(read, 1000)
    return () => window.clearInterval(t)
  }, [getCurrentTime, lessonId])

  useEffect(() => {
    if (focusSignal > 0) textRef.current?.focus()
  }, [focusSignal])

  const load = useCallback(async () => {
    if (!lessonId) return
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (debouncedQ) params.set('q', debouncedQ)
      if (onlyBookmarks) params.set('bookmarkedOnly', 'true')
      const qs = params.toString()
      const res = await learnFetch(`/api/learn/lessons/${encodeURIComponent(lessonId)}/notes${qs ? `?${qs}` : ''}`)
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không tải được ghi chú.')
      const list: LessonNoteItem[] = Array.isArray(payload.notes) ? payload.notes : []
      setNotes(list)
      if (!filtered) countCb.current?.(lessonId, list.length)
    } catch (err: any) {
      setError(navigator.onLine ? err?.message || 'Không tải được ghi chú.' : 'Đang ngoại tuyến, chưa tải được ghi chú.')
    } finally {
      setLoading(false)
    }
  }, [lessonId, debouncedQ, onlyBookmarks, filtered])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setEditingId(null)
    setConfirmDeleteId(null)
    setContent('')
    setFormError('')
  }, [lessonId])

  const save = async () => {
    const text = content.trim()
    if (!text) {
      setFormError('Hãy nhập nội dung ghi chú.')
      textRef.current?.focus()
      return
    }
    if (!navigator.onLine) {
      setFormError('Đang ngoại tuyến — chưa thể lưu ghi chú. Nội dung của bạn vẫn được giữ lại, hãy thử lại khi có mạng.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const res = await learnFetch(`/api/learn/lessons/${encodeURIComponent(lessonId)}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          content: text,
          timestampSec: attachTime ? Math.floor(getCurrentTime() || 0) : null,
          isBookmark,
          tag,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không lưu được ghi chú.')
      setContent('')
      setIsBookmark(false)
      setTag('')
      if (filtered) await load()
      else {
        const next = [payload.note as LessonNoteItem, ...notes]
        setNotes(next)
        countCb.current?.(lessonId, next.length)
      }
    } catch (err: any) {
      setFormError(err?.message || 'Không lưu được ghi chú.')
    } finally {
      setSaving(false)
    }
  }

  const patch = async (note: LessonNoteItem, body: Partial<Pick<LessonNoteItem, 'content' | 'isBookmark' | 'tag' | 'timestampSec'>>) => {
    setBusyId(note.id)
    try {
      const res = await learnFetch(`/api/learn/notes/${encodeURIComponent(note.id)}`, { method: 'PUT', body: JSON.stringify(body) })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không cập nhật được ghi chú.')
      setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, ...(payload.note || body) } : n)))
      return true
    } catch (err: any) {
      setError(err?.message || 'Không cập nhật được ghi chú.')
      return false
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (note: LessonNoteItem) => {
    setBusyId(note.id)
    try {
      const res = await learnFetch(`/api/learn/notes/${encodeURIComponent(note.id)}`, { method: 'DELETE' })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(payload?.error || 'Không xóa được ghi chú.')
      }
      const next = notes.filter((n) => n.id !== note.id)
      setNotes(next)
      if (!filtered) countCb.current?.(lessonId, next.length)
      setConfirmDeleteId(null)
    } catch (err: any) {
      setError(err?.message || 'Không xóa được ghi chú.')
    } finally {
      setBusyId(null)
    }
  }

  const input =
    'w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3 py-2 text-sm text-[var(--lms-ink)] placeholder:text-[var(--lms-ink-muted)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25'
  const chip =
    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2]'
  const chipOff = 'border-[var(--lms-border-strong)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:border-[#0A54C2]'
  const chipOn = 'border-[#0A54C2] bg-[#0A54C2] text-white'
  const iconBtn =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lms-ink-muted)] transition-colors hover:bg-[var(--lms-surface-subtle)] hover:text-[var(--lms-ink)] disabled:opacity-40'

  return (
    <div className="min-w-0 space-y-4">
      {!online && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Đang ngoại tuyến — bạn vẫn đọc được ghi chú đã tải, nhưng chưa thể thêm hoặc sửa.
        </p>
      )}

      <div className="space-y-3 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={attachTime}
            onClick={() => setAttachTime((v) => !v)}
            className={`${chip} ${attachTime ? chipOn : chipOff}`}
            title={attachTime ? 'Bấm để ghi chú chung cho bài' : 'Bấm để gắn mốc thời gian hiện tại'}
          >
            <span className="material-symbols-outlined text-[14px]">schedule</span>
            {attachTime ? `@ ${formatPosition(nowSec)}` : 'Ghi chú chung'}
          </button>
          <button
            type="button"
            aria-pressed={isBookmark}
            onClick={() => setIsBookmark((v) => !v)}
            className={`${chip} ${isBookmark ? 'border-[#0E7A5F] bg-[#0E7A5F] text-white' : chipOff}`}
          >
            <span className="material-symbols-outlined text-[14px]">{isBookmark ? 'bookmark_added' : 'bookmark'}</span>
            Đánh dấu quan trọng
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Nhãn ghi chú">
          {TAGS.map((t) => (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag((cur) => (cur === t ? '' : t))} className={`${chip} ${tag === t ? chipOn : chipOff}`}>
              {t}
            </button>
          ))}
        </div>

        <textarea
          ref={textRef}
          value={content}
          rows={3}
          maxLength={4000}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault()
              void save()
            }
          }}
          placeholder="Ghi lại ý chính, câu hỏi hoặc việc cần thực hành…"
          aria-label="Nội dung ghi chú"
          className={`${input} resize-y`}
        />
        {formError && (
          <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--lms-ink-muted)]">Ctrl + Enter để lưu nhanh</span>
          <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60">
            {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[var(--lms-ink-muted)]">search</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong ghi chú" aria-label="Tìm ghi chú" className={`${input} pl-9`} />
        </div>
        <button type="button" aria-pressed={onlyBookmarks} onClick={() => setOnlyBookmarks((v) => !v)} className={`${chip} h-10 justify-center ${onlyBookmarks ? 'border-[#0E7A5F] bg-[#0E7A5F] text-white' : chipOff}`}>
          <span className="material-symbols-outlined text-[16px]">bookmark</span>
          Chỉ xem đánh dấu quan trọng
        </button>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Đang tải ghi chú">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          <span className="min-w-0 break-words">{error}</span>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-rose-300 px-3 py-1 font-bold hover:bg-white/60 dark:border-rose-400/40">
            Thử lại
          </button>
        </div>
      ) : notes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-6 text-center">
          <span className="material-symbols-outlined text-3xl text-[var(--lms-ink-muted)]">edit_note</span>
          <p className="mt-1 text-sm font-bold text-[var(--lms-ink)]">
            {filtered ? 'Không có ghi chú phù hợp bộ lọc' : 'Bạn chưa có ghi chú nào cho bài này'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--lms-ink-muted)]">
            {filtered ? 'Thử đổi từ khóa hoặc bỏ lọc đánh dấu quan trọng.' : 'Nhấn N để ghi nhanh tại đúng mốc đang xem.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => {
            const editing = editingId === note.id
            const busy = busyId === note.id
            return (
              <li key={note.id} className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {note.timestampSec != null ? (
                    <button
                      type="button"
                      onClick={() => onSeekTo(note.timestampSec as number)}
                      disabled={!canSeek}
                      title={canSeek ? 'Tua video tới mốc này' : 'Trình phát nhúng không hỗ trợ tua'}
                      className="inline-flex items-center gap-1 rounded-md bg-[#0A54C2]/10 px-2 py-0.5 text-xs font-bold tabular-nums text-[#0A54C2] hover:bg-[#0A54C2]/20 disabled:cursor-default dark:text-sky-300"
                    >
                      <span className="material-symbols-outlined text-[14px]">play_circle</span>
                      {formatPosition(note.timestampSec)}
                    </button>
                  ) : (
                    <span className="rounded-md bg-[var(--lms-surface-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--lms-ink-muted)]">Ghi chú chung</span>
                  )}
                  {note.tag && <span className="rounded-md bg-[#0E7A5F]/10 px-2 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:text-emerald-300">{note.tag}</span>}
                  <span className="text-[11px] text-[var(--lms-ink-muted)]">{formatDate(note.updatedAt || note.createdAt)}</span>
                  <span className="ml-auto flex items-center">
                    <button
                      type="button"
                      aria-pressed={note.isBookmark}
                      aria-label={note.isBookmark ? 'Bỏ đánh dấu quan trọng' : 'Đánh dấu quan trọng'}
                      disabled={busy}
                      onClick={() => void patch(note, { isBookmark: !note.isBookmark })}
                      className={`${iconBtn} ${note.isBookmark ? '!text-[#0E7A5F]' : ''}`}
                    >
                      <span className="material-symbols-outlined text-[18px]">{note.isBookmark ? 'bookmark_added' : 'bookmark'}</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Sửa ghi chú"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(note.id)
                        setEditText(note.content)
                      }}
                      className={iconBtn}
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                    <button type="button" aria-label="Xóa ghi chú" disabled={busy} onClick={() => setConfirmDeleteId(note.id)} className={iconBtn}>
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </span>
                </div>

                {editing ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      value={editText}
                      rows={3}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingId(null)
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && editText.trim()) {
                          e.preventDefault()
                          void patch(note, { content: editText.trim() }).then((ok) => ok && setEditingId(null))
                        }
                      }}
                      aria-label="Sửa nội dung ghi chú"
                      className={`${input} resize-y`}
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-[var(--lms-border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--lms-ink-muted)]">
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={busy || !editText.trim()}
                        onClick={() => void patch(note, { content: editText.trim() }).then((ok) => ok && setEditingId(null))}
                        className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--lms-ink)]">{note.content}</p>
                )}

                {confirmDeleteId === note.id && (
                  <div role="alertdialog" aria-label="Xác nhận xóa" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                    <span>Xóa ghi chú này?</span>
                    <span className="flex gap-2">
                      <button type="button" onClick={() => setConfirmDeleteId(null)} className="rounded-md border border-rose-300 px-2.5 py-1 dark:border-rose-400/40">
                        Giữ lại
                      </button>
                      <button type="button" disabled={busy} onClick={() => void remove(note)} className="rounded-md bg-rose-700 px-2.5 py-1 text-white disabled:opacity-60">
                        Xóa
                      </button>
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
