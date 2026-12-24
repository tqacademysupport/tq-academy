'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import LessonBlocksRenderer from './LessonBlocksRenderer'
import { btnSoft, fieldCls } from './BlockInspectorPanel'
import {
  BLOCK_META,
  BuilderApiError,
  blockSummary,
  builderApi,
  normalizeBlocks,
  uid,
  type LessonBlock,
  type ValidationError,
} from './builderTypes'

const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A54C2] px-4 py-2 text-xs font-bold text-white hover:bg-[#0846a3] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A54C2]'

const asArray = (payload: any, keys: string[]): any[] => {
  if (Array.isArray(payload)) return payload
  for (const k of keys) if (Array.isArray(payload?.[k])) return payload[k]
  return []
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function Modal({ title, icon, onClose, children, wide = false }: { title: string; icon: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        className={`relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] shadow-2xl outline-none sm:rounded-2xl ${wide ? 'sm:max-w-4xl' : 'sm:max-w-2xl'}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--lms-border)] px-4 py-3">
          <h2 className="flex min-w-0 items-center gap-2 text-base font-bold text-[var(--lms-ink)]">
            <span className="material-symbols-outlined text-[20px] text-[#0A54C2] dark:text-sky-300" aria-hidden>{icon}</span>
            <span className="truncate">{title}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--lms-border)] text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)]">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  )
}

const ErrorLine = ({ text }: { text: string }) =>
  text ? <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-200">{text}</p> : null

/* ------------------------------------------------------------------ */
/* Xem trước như học viên                                              */
/* ------------------------------------------------------------------ */

export function PreviewModal({ lessonId, title, summary, localBlocks, flush, onClose }: {
  lessonId: string
  title: string
  summary: string
  localBlocks: LessonBlock[]
  flush: () => Promise<boolean>
  onClose: () => void
}) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [blocks, setBlocks] = useState<LessonBlock[]>(localBlocks)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [info, setInfo] = useState<{ title: string; summary: string }>({ title, summary })

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await flush()
        const data = await builderApi<any>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/preview`)
        if (!alive) return
        const list = data?.blocks ?? data?.previewBlocks ?? data?.draftBlocks ?? data?.lesson?.draftBlocks ?? data?.publishedBlocks
        if (Array.isArray(list)) setBlocks(normalizeBlocks(list))
        const l = data?.lesson || data
        setInfo({ title: l?.title || title, summary: l?.summary ?? summary })
      } catch (e: any) {
        if (alive) setError((e?.message || 'Không tải được bản xem trước.') + ' Đang hiển thị bản nháp hiện tại trên máy.')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId])

  return (
    <Modal title="Xem trước như học viên" icon="visibility" onClose={onClose} wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-[var(--lms-border-strong)] p-0.5" role="group" aria-label="Thiết bị xem trước">
          {([['desktop', 'desktop_windows', 'Máy tính'], ['mobile', 'smartphone', 'Điện thoại']] as const).map(([id, icon, label]) => (
            <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${device === id ? 'bg-[#0A54C2] text-white' : 'text-[var(--lms-ink)]'}`}>
              <span className="material-symbols-outlined text-[16px]" aria-hidden>{icon}</span>{label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--lms-ink-muted)]">Bạn có thể thử trả lời Kiểm tra nhanh, kết quả không được lưu.</span>
      </div>
      <ErrorLine text={error} />
      {loading ? (
        <div className="mt-3 h-40 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
      ) : (
        <div className="mt-3 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-bg)] p-3 sm:p-4">
          <div className={`mx-auto w-full min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4 sm:p-5 ${device === 'mobile' ? 'max-w-[390px]' : ''}`}>
            <h3 className="break-words text-lg font-bold text-[var(--lms-ink)]">{info.title}</h3>
            {info.summary && <p className="mt-1 break-words text-sm text-[var(--lms-ink-muted)]">{info.summary}</p>}
            <div className="mt-4">
              {blocks.length === 0 ? (
                <p className="text-sm text-[var(--lms-ink-muted)]">Bài giảng chưa có khối nội dung nào.</p>
              ) : (
                <LessonBlocksRenderer blocks={blocks} lessonId={lessonId} previewMode />
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Lịch sử phiên bản                                                   */
/* ------------------------------------------------------------------ */

export function HistoryModal({ lessonId, flush, onClose, onRestored }: {
  lessonId: string
  flush: () => Promise<boolean>
  onClose: () => void
  onRestored: (msg: string) => void
}) {
  const [versions, setVersions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [publishNow, setPublishNow] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    builderApi<any>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/versions`)
      .then((d) => alive && setVersions(asArray(d, ['versions', 'items'])))
      .catch((e: any) => alive && setError(e?.message || 'Không tải được lịch sử.'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [lessonId])

  const restore = async (v: any) => {
    const label = v.versionNo ?? v.version ?? ''
    if (!window.confirm(`Khôi phục phiên bản ${label}? Bản nháp hiện tại sẽ được thay bằng nội dung phiên bản này.`)) return
    setBusyId(v.id)
    setError('')
    try {
      await flush()
      await builderApi(`/api/admin/lessons/${encodeURIComponent(lessonId)}/versions/${encodeURIComponent(v.id)}/restore`, {
        method: 'POST',
        body: JSON.stringify({ publishNow, changeNote: `Khôi phục phiên bản ${label}` }),
      })
      onRestored(publishNow ? `Đã khôi phục phiên bản ${label} và công bố.` : `Đã khôi phục phiên bản ${label} vào bản nháp.`)
    } catch (e: any) {
      setError(e?.message || 'Không khôi phục được.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Modal title="Lịch sử phiên bản" icon="history" onClose={onClose} wide>
      <ErrorLine text={error} />
      <label className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--lms-ink)]">
        <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} className="h-4 w-4 accent-[#0A54C2]" />
        Công bố ngay sau khi khôi phục
      </label>
      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
      ) : versions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-6 text-center text-sm text-[var(--lms-ink-muted)]">Bài giảng chưa có phiên bản đã công bố.</p>
      ) : (
        <ul className="space-y-2">
          {versions.map((v) => {
            const blocks = Array.isArray(v.blocks) ? normalizeBlocks(v.blocks) : null
            return (
              <li key={v.id} className="rounded-xl border border-[var(--lms-border)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#0A54C2]/10 px-2.5 py-0.5 text-xs font-bold text-[#0A54C2] dark:text-sky-300">Phiên bản {v.versionNo ?? v.version ?? '—'}</span>
                  {v.isCurrent || v.isPublished ? <span className="rounded-full bg-[#0E7A5F]/15 px-2 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:text-emerald-300">Đang công bố</span> : null}
                  <span className="text-xs text-[var(--lms-ink-muted)]">{fmtDateTime(v.publishedAt || v.createdAt)}</span>
                  {(v.createdByName || v.author?.name) && <span className="text-xs text-[var(--lms-ink-muted)]">· {v.createdByName || v.author?.name}</span>}
                  <span className="ml-auto flex gap-1.5">
                    {blocks && (
                      <button type="button" className={btnSoft} onClick={() => setOpenId(openId === v.id ? null : v.id)}>
                        {openId === v.id ? 'Ẩn' : 'Xem'}
                      </button>
                    )}
                    <button type="button" className={btnPrimary} disabled={busyId === v.id} onClick={() => void restore(v)}>
                      {busyId === v.id ? 'Đang khôi phục…' : 'Khôi phục'}
                    </button>
                  </span>
                </div>
                {v.changeNote && <p className="mt-1.5 break-words text-sm text-[var(--lms-ink)]">{v.changeNote}</p>}
                {openId === v.id && blocks && (
                  <div className="mt-3 rounded-lg border border-[var(--lms-border)] bg-[var(--lms-bg)] p-3">
                    <LessonBlocksRenderer blocks={blocks} lessonId={lessonId} previewMode />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Mẫu bài giảng                                                       */
/* ------------------------------------------------------------------ */

export function TemplatesModal({ courseId, currentBlocks, onApply, onClose }: {
  courseId?: string
  currentBlocks: LessonBlock[]
  onApply: (blocks: LessonBlock[], mode: 'replace' | 'append', name: string) => void
  onClose: () => void
}) {
  const [templates, setTemplates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const q = courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''
      setTemplates(asArray(await builderApi<any>(`/api/admin/lesson-templates${q}`), ['templates', 'items']))
    } catch (e: any) {
      setError(e?.message || 'Không tải được mẫu.')
    } finally {
      setLoading(false)
    }
  }, [courseId])
  useEffect(() => {
    void load()
  }, [load])

  const fresh = (t: any): LessonBlock[] => normalizeBlocks(t.blocks ?? t.data?.blocks ?? []).map((b) => ({ ...b, id: uid('blk') }))

  const saveTemplate = async () => {
    if (!name.trim()) return setError('Hãy nhập tên mẫu.')
    if (currentBlocks.length === 0) return setError('Bài giảng chưa có khối nào để lưu thành mẫu.')
    setSaving(true)
    setError('')
    try {
      await builderApi('/api/admin/lesson-templates', {
        method: 'POST',
        body: JSON.stringify({ title: name.trim(), name: name.trim(), description: desc.trim() || '', courseId: courseId || undefined, blocks: currentBlocks }),
      })
      setName('')
      setDesc('')
      setNotice('Đã lưu thành mẫu mới.')
      await load()
    } catch (e: any) {
      setError(e?.message || 'Không lưu được mẫu.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (t: any) => {
    if (!window.confirm(`Xóa mẫu "${t.name || t.title}"?`)) return
    try {
      await builderApi(`/api/admin/lesson-templates/${encodeURIComponent(t.id)}`, { method: 'DELETE' })
      await load()
    } catch (e: any) {
      setError(e?.message || 'Không xóa được mẫu.')
    }
  }

  return (
    <Modal title="Mẫu bài giảng" icon="dashboard_customize" onClose={onClose} wide>
      <ErrorLine text={error} />
      {notice && <p role="status" className="mb-2 rounded-lg border border-[#0E7A5F]/40 bg-[#0E7A5F]/10 px-3 py-2 text-xs font-semibold text-[var(--lms-ink)]">{notice}</p>}
      <div className="grid gap-4 md:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]">Áp dụng mẫu có sẵn</h3>
          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
          ) : templates.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-5 text-center text-sm text-[var(--lms-ink-muted)]">Chưa có mẫu nào. Hãy lưu bài hiện tại thành mẫu.</p>
          ) : (
            templates.map((t) => {
              const count = Array.isArray(t.blocks) ? t.blocks.length : t.blockCount ?? 0
              return (
                <div key={t.id} className="rounded-xl border border-[var(--lms-border)] p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-bold text-[var(--lms-ink)]">{t.name || t.title}</p>
                      {t.description && <p className="break-words text-xs text-[var(--lms-ink-muted)]">{t.description}</p>}
                      <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">{count} khối{t.isSystem || t.scope === 'SYSTEM' ? ' · Mẫu hệ thống' : ''}</p>
                    </div>
                    {!(t.isSystem || t.scope === 'SYSTEM') && (
                      <button type="button" aria-label={`Xóa mẫu ${t.name || ''}`} className="text-rose-600 dark:text-rose-300" onClick={() => void remove(t)}>
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" className={btnPrimary} onClick={() => onApply(fresh(t), currentBlocks.length ? 'replace' : 'append', t.name || t.title)}>
                      {currentBlocks.length ? 'Thay thế nội dung' : 'Áp dụng mẫu'}
                    </button>
                    {currentBlocks.length > 0 && (
                      <button type="button" className={btnSoft} onClick={() => onApply(fresh(t), 'append', t.name || t.title)}>Thêm vào cuối</button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
        <div className="space-y-2 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]">Lưu bài hiện tại thành mẫu</h3>
          <input className={fieldCls} placeholder="Tên mẫu *" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className={fieldCls} rows={3} placeholder="Mô tả ngắn (tùy chọn)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <button type="button" className={`${btnPrimary} w-full`} disabled={saving} onClick={() => void saveTemplate()}>
            {saving ? 'Đang lưu…' : 'Lưu thành mẫu'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Ngân hàng câu hỏi tái sử dụng                                        */
/* ------------------------------------------------------------------ */

export function questionToQuickCheck(q: any): Record<string, any> {
  if (q?.quickCheck && typeof q.quickCheck === 'object') return { ...q.quickCheck, sourceQuestionId: q.id }
  const text = q.prompt ?? q.content ?? q.question ?? q.text ?? q.title ?? ''
  const rawType = String(q.type ?? q.kind ?? '').toUpperCase()
  const rawOpts: any[] = Array.isArray(q.options) ? q.options : Array.isArray(q.choices) ? q.choices : []
  const opts = rawOpts.map((o) =>
    typeof o === 'string'
      ? { id: uid('o'), label: o, correct: false }
      : { id: String(o.id ?? uid('o')), label: o.label ?? o.text ?? o.content ?? '', correct: !!(o.isCorrect ?? o.correct) },
  )
  let kind: string = 'SINGLE_CHOICE'
  if (/TRUE|FALSE|BOOL/.test(rawType)) kind = 'TRUE_FALSE'
  else if (/MULTI/.test(rawType)) kind = 'MULTI_CHOICE'
  else if (/SHORT|TEXT|ESSAY|FILL/.test(rawType) || opts.length === 0) kind = /TRUE|FALSE/.test(rawType) ? 'TRUE_FALSE' : 'SHORT_ANSWER'
  else if (opts.filter((o) => o.correct).length > 1) kind = 'MULTI_CHOICE'

  const base = { question: text, kind, explanation: q.explanation ?? '', points: Number(q.points ?? q.score ?? 1) || 1, maxAttempts: 3, sourceQuestionId: q.id }
  if (kind === 'TRUE_FALSE') {
    const ans = q.correctAnswer ?? q.answer ?? opts.find((o) => o.correct)?.label
    const isTrue = /^(true|đúng|dung|1)$/i.test(String(ans ?? 'true').trim())
    return { ...base, options: [{ id: 'true', label: 'Đúng' }, { id: 'false', label: 'Sai' }], correctOptionIds: [isTrue ? 'true' : 'false'] }
  }
  if (kind === 'SHORT_ANSWER') {
    const acc = Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : q.correctAnswer ? [String(q.correctAnswer)] : q.answer ? [String(q.answer)] : ['']
    return { ...base, acceptedAnswers: acc }
  }
  let correctIds = opts.filter((o) => o.correct).map((o) => o.id)
  if (correctIds.length === 0 && q.correctAnswer != null) {
    const ca = String(q.correctAnswer)
    correctIds = opts.filter((o) => o.id === ca || o.label === ca).map((o) => o.id)
  }
  return { ...base, options: opts.map(({ id, label }) => ({ id, label })), correctOptionIds: correctIds.length ? correctIds : opts.slice(0, 1).map((o) => o.id) }
}

export function QuestionBankModal({ lessonId, onInsert, onClose }: { lessonId: string; onInsert: (data: Record<string, any>) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [questions, setQuestions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const d = await builderApi<any>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/reusable-questions?q=${encodeURIComponent(q.trim())}`)
        if (alive) {
          setQuestions(asArray(d, ['questions', 'items']))
          setError('')
        }
      } catch (e: any) {
        if (alive) setError(e?.message || 'Không tải được ngân hàng câu hỏi.')
      } finally {
        if (alive) setLoading(false)
      }
    }, q ? 300 : 0)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [lessonId, q])

  return (
    <Modal title="Chèn câu hỏi từ Ngân hàng khóa học" icon="library_books" onClose={onClose}>
      <input className={fieldCls} type="search" placeholder="Tìm câu hỏi…" aria-label="Tìm câu hỏi" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="mt-3 space-y-2">
        <ErrorLine text={error} />
        {loading ? (
          <div className="h-28 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
        ) : questions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-5 text-center text-sm text-[var(--lms-ink-muted)]">Không có câu hỏi phù hợp.</p>
        ) : (
          questions.map((item) => {
            const converted = questionToQuickCheck(item)
            return (
              <div key={item.id} className="flex items-start gap-3 rounded-xl border border-[var(--lms-border)] p-3">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-3 break-words text-sm font-semibold text-[var(--lms-ink)]">{converted.question || '(Không có nội dung)'}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">{({ SINGLE_CHOICE: 'Một đáp án', MULTI_CHOICE: 'Nhiều đáp án', TRUE_FALSE: 'Đúng/Sai', SHORT_ANSWER: 'Trả lời ngắn' } as any)[converted.kind]}</p>
                </div>
                <button type="button" className={btnPrimary} onClick={() => onInsert(converted)}>Chèn</button>
              </div>
            )
          })
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Công bố                                                             */
/* ------------------------------------------------------------------ */

export function PublishModal({ blocks, busy, error, validationErrors, onSubmit, onSelectBlock, onClose }: {
  blocks: LessonBlock[]
  busy: boolean
  error: string
  validationErrors: ValidationError[]
  onSubmit: (note: string) => void
  onSelectBlock: (id: string) => void
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <Modal title="Công bố bài giảng" icon="publish" onClose={onClose}>
      <p className="text-sm text-[var(--lms-ink-muted)]">Học viên sẽ thấy nội dung mới ngay sau khi công bố. Phiên bản trước vẫn được lưu trong lịch sử để khôi phục.</p>
      <label className="mt-3 block space-y-1">
        <span className="text-xs font-bold text-[var(--lms-ink-muted)]">Ghi chú thay đổi (tùy chọn)</span>
        <input className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Bổ sung phần kiểm tra nhanh" maxLength={300} />
      </label>
      <div className="mt-3 space-y-2">
        <ErrorLine text={error} />
        {validationErrors.length > 0 && (
          <ul className="space-y-1.5 rounded-xl border border-rose-500/40 bg-rose-500/[0.07] p-3" aria-label="Lỗi cần sửa trước khi công bố">
            {validationErrors.map((v, i) => {
              const idx = blocks.findIndex((b) => b.id === v.blockId)
              const b = idx >= 0 ? blocks[idx] : null
              return (
                <li key={i} className="flex items-start gap-2 text-sm text-[var(--lms-ink)]">
                  <span className="material-symbols-outlined mt-0.5 text-[16px] text-rose-600 dark:text-rose-300" aria-hidden>error</span>
                  <span className="min-w-0 flex-1 break-words">
                    {b && <strong>Khối {idx + 1} · {BLOCK_META[b.type]?.label} ({blockSummary(b).slice(0, 40)}): </strong>}
                    {v.message}
                  </span>
                  {b && (
                    <button type="button" className="shrink-0 text-xs font-bold text-[#0A54C2] underline dark:text-sky-300" onClick={() => { onSelectBlock(b.id); onClose() }}>
                      Đến khối
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btnSoft} onClick={onClose}>Hủy</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => onSubmit(note.trim())}>
          {busy ? 'Đang công bố…' : 'Công bố ngay'}
        </button>
      </div>
    </Modal>
  )
}

export { BuilderApiError }
