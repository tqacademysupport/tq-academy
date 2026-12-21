'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BlockInspectorPanel, { RichTextEditor, btnSoft, fieldCls } from './BlockInspectorPanel'
import LessonBlocksRenderer from './LessonBlocksRenderer'
import { HistoryModal, Modal, PreviewModal, PublishModal, QuestionBankModal, TemplatesModal } from './LessonBuilderPanels'
import {
  BLOCK_META,
  BLOCK_ORDER,
  BuilderApiError,
  blockSummary,
  builderApi,
  cloneBlock,
  createBlock,
  lessonBuilderHref,
  moveItem,
  normalizeBlocks,
  reorder,
  type BlockType,
  type BuilderPayload,
  type LessonBlock,
  type ValidationError,
} from './builderTypes'

type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
type Dialog = null | 'preview' | 'history' | 'templates' | 'questions' | 'publish'

const AUTOSAVE_MS = 1500

const hhmm = (d: Date) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })

const tbBtn =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-2.5 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2]'

export default function LessonBuilderWorkspace({ lessonId }: { lessonId: string }) {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [payload, setPayload] = useState<BuilderPayload | null>(null)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [blocks, setBlocks] = useState<LessonBlock[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hasUnpublished, setHasUnpublished] = useState(false)

  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')

  const [dialog, setDialog] = useState<Dialog>(null)
  const [drawer, setDrawer] = useState<null | 'outline' | 'inspector'>(null)
  const [publishBusy, setPublishBusy] = useState(false)
  const [publishError, setPublishError] = useState('')
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([])
  const [busyAction, setBusyAction] = useState('')

  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const latest = useRef({ title, summary, blocks })
  latest.current = { title, summary, blocks }
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saving = useRef<Promise<boolean> | null>(null)
  const insertAfter = useRef<string | null>(null)

  /* ---------------- tải dữ liệu ---------------- */
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await builderApi<BuilderPayload>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/builder`)
      const list = normalizeBlocks(data.draftBlocks)
      setPayload({ ...data, draftBlocks: list, courseAssignments: data.courseAssignments || [], courseDocuments: data.courseDocuments || [] })
      setTitle(data.lesson?.title || '')
      setSummary(data.lesson?.summary || '')
      setBlocks(list)
      setSelectedId(list[0]?.id ?? null)
      setHasUnpublished(!!data.hasUnpublishedChanges)
      dirty.current = false
      setSaveState('idle')
    } catch (e: any) {
      setLoadError(e?.message || 'Không tải được trình soạn bài.')
    } finally {
      setLoading(false)
    }
  }, [lessonId])

  useEffect(() => {
    void load()
  }, [load])

  /* ---------------- tự động lưu nháp ---------------- */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (saving.current) await saving.current
    if (!dirty.current) return true
    dirty.current = false
    const snap = latest.current
    setSaveState('saving')
    setSaveError('')
    const run = (async () => {
      try {
        await builderApi(`/api/admin/lessons/${encodeURIComponent(lessonId)}/builder`, {
          method: 'PUT',
          body: JSON.stringify({ title: snap.title.trim() || 'Bài giảng chưa đặt tên', summary: snap.summary, blocks: reorder(snap.blocks) }),
        })
        setSavedAt(new Date())
        setHasUnpublished(true)
        if (dirty.current) {
          setSaveState('pending')
          timer.current = setTimeout(() => void flush(), AUTOSAVE_MS)
        } else setSaveState('saved')
        return true
      } catch (e: any) {
        dirty.current = true
        setSaveState('error')
        setSaveError(e instanceof BuilderApiError ? e.message : 'Không lưu được bản nháp.')
        return false
      }
    })()
    saving.current = run
    const ok = await run
    saving.current = null
    return ok
  }, [lessonId])

  const markDirty = useCallback(() => {
    dirty.current = true
    setSaveState((s) => (s === 'saving' ? s : 'pending'))
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS)
  }, [flush])

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(t)
  }, [notice])

  /* ---------------- thao tác khối ---------------- */
  const mutate = useCallback(
    (fn: (prev: LessonBlock[]) => LessonBlock[]) => {
      setBlocks((prev) => reorder(fn(prev)))
      markDirty()
    },
    [markDirty],
  )

  const patchBlock = useCallback(
    (id: string, patch: Record<string, any>) => {
      setBlocks((prev) =>
        prev.map((b) => {
          if (b.id !== id) return b
          const data = { ...b.data, ...patch }
          Object.keys(data).forEach((k) => data[k] === undefined && delete data[k])
          return { ...b, data }
        }),
      )
      markDirty()
    },
    [markDirty],
  )

  const focusCard = (id: string) =>
    requestAnimationFrame(() => {
      const el = document.getElementById(`blk-card-${id}`)
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })

  const addBlock = (type: BlockType, data?: Record<string, any>) => {
    const nb = createBlock(type)
    if (data) nb.data = { ...nb.data, ...data }
    mutate((prev) => {
      const anchor = insertAfter.current ?? selectedId
      const idx = anchor ? prev.findIndex((b) => b.id === anchor) : -1
      const next = prev.slice()
      next.splice(idx >= 0 ? idx + 1 : next.length, 0, nb)
      return next
    })
    insertAfter.current = null
    setSelectedId(nb.id)
    focusCard(nb.id)
  }

  const moveBlock = (id: string, dir: -1 | 1) => {
    const idx = blocks.findIndex((b) => b.id === id)
    const to = idx + dir
    if (idx < 0 || to < 0 || to >= blocks.length) return
    mutate((prev) => moveItem(prev, idx, to))
    focusCard(id)
  }

  const duplicateBlock = (id: string) => {
    const src = blocks.find((b) => b.id === id)
    if (!src) return
    const copy = cloneBlock(src)
    mutate((prev) => {
      const i = prev.findIndex((b) => b.id === id)
      const next = prev.slice()
      next.splice(i + 1, 0, copy)
      return next
    })
    setSelectedId(copy.id)
  }

  const deleteBlock = (id: string) => {
    const idx = blocks.findIndex((b) => b.id === id)
    if (idx < 0) return
    if (!window.confirm('Xóa khối này khỏi bài giảng?')) return
    const rest = blocks.filter((b) => b.id !== id)
    mutate((prev) => prev.filter((b) => b.id !== id))
    setSelectedId(rest[Math.min(idx, rest.length - 1)]?.id ?? null)
  }

  const dropOn = (targetId: string) => {
    if (dragId && dragId !== targetId) {
      const from = blocks.findIndex((b) => b.id === dragId)
      const to = blocks.findIndex((b) => b.id === targetId)
      if (from >= 0 && to >= 0) mutate((prev) => moveItem(prev, from, to))
    }
    setDragId(null)
    setOverId(null)
  }

  const selected = useMemo(() => blocks.find((b) => b.id === selectedId) || null, [blocks, selectedId])

  /* ---------------- hành động cấp bài ---------------- */
  const importLegacy = async () => {
    if (!(await flush())) return
    if (blocks.length > 0 && !window.confirm('Nội dung bài cũ sẽ được thêm vào cuối danh sách khối hiện tại. Tiếp tục?')) return
    setBusyAction('import')
    try {
      const res = await builderApi<{ draftBlocks: LessonBlock[] }>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/import-legacy`, { method: 'POST', body: '{}' })
      const incoming = normalizeBlocks(res.draftBlocks)
      const existingIds = new Set(blocks.map((b) => b.id))
      // Máy chủ có thể trả về cả bản nháp cũ + nội dung nhập; chỉ thêm các khối mới.
      const added = incoming.filter((b) => !existingIds.has(b.id))
      const finalList = blocks.length === 0 ? incoming : [...blocks, ...added]
      setBlocks(reorder(finalList))
      setSelectedId(finalList[0]?.id ?? null)
      dirty.current = false
      setHasUnpublished(true)
      setSaveState('saved')
      setSavedAt(new Date())
      setNotice(incoming.length ? 'Đã nhập nội dung bài cũ vào bản nháp.' : 'Bài cũ chưa có nội dung để nhập.')
      if (blocks.length > 0 && added.length > 0) {
        markDirty()
      }
    } catch (e: any) {
      setNotice(e?.message || 'Không nhập được nội dung bài cũ.')
    } finally {
      setBusyAction('')
    }
  }

  const duplicateLesson = async () => {
    if (!window.confirm('Nhân bản bài giảng này thành một bài mới (bản nháp)?')) return
    if (!(await flush())) return
    setBusyAction('duplicate')
    try {
      const res = await builderApi<{ lesson: { id: string } }>(`/api/admin/lessons/${encodeURIComponent(lessonId)}/duplicate`, { method: 'POST', body: '{}' })
      if (res?.lesson?.id) router.push(lessonBuilderHref(res.lesson.id))
      else setNotice('Đã nhân bản nhưng không nhận được mã bài mới.')
    } catch (e: any) {
      setNotice(e?.message || 'Không nhân bản được bài giảng.')
    } finally {
      setBusyAction('')
    }
  }

  const publish = async (changeNote: string) => {
    setPublishBusy(true)
    setPublishError('')
    setValidationErrors([])
    try {
      if (!(await flush())) throw new Error('Chưa lưu được bản nháp nên không thể công bố.')
      await builderApi(`/api/admin/lessons/${encodeURIComponent(lessonId)}/publish`, {
        method: 'POST',
        body: JSON.stringify(changeNote ? { changeNote } : {}),
      })
      setHasUnpublished(false)
      setDialog(null)
      setNotice('Đã công bố bài giảng cho học viên.')
      setPayload((p) => (p ? { ...p, versionsCount: (p.versionsCount || 0) + 1 } : p))
    } catch (e: any) {
      if (e instanceof BuilderApiError && e.validationErrors.length > 0) {
        setValidationErrors(e.validationErrors)
        setPublishError(e.message || 'Bài giảng chưa đủ điều kiện công bố.')
      } else setPublishError(e?.message || 'Không công bố được.')
    } finally {
      setPublishBusy(false)
    }
  }

  const selectFromOutline = (id: string) => {
    setSelectedId(id)
    setDrawer(null)
    focusCard(id)
  }

  /* ---------------- giao diện ---------------- */
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-14 animate-pulse rounded-2xl bg-[var(--lms-surface-subtle)]" />
        <div className="h-[60vh] animate-pulse rounded-2xl bg-[var(--lms-surface-subtle)]" />
      </div>
    )
  }
  if (loadError || !payload) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
        <p className="text-sm font-semibold text-[var(--lms-ink)]">{loadError || 'Không tìm thấy bài giảng.'}</p>
        <div className="mt-3 flex justify-center gap-2">
          <button type="button" className={tbBtn} onClick={() => router.back()}>Quay lại</button>
          <button type="button" className={tbBtn} onClick={() => void load()}>Thử lại</button>
        </div>
      </div>
    )
  }

  const statusNode = (() => {
    if (saveState === 'saving') return <span className="inline-flex items-center gap-1 text-[var(--lms-ink-muted)]"><span className="material-symbols-outlined animate-spin text-[14px]" aria-hidden>progress_activity</span>Đang lưu nháp...</span>
    if (saveState === 'pending') return <span className="text-[var(--lms-ink-muted)]">Chưa lưu · tự động lưu sau giây lát</span>
    if (saveState === 'error')
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-300">
          {saveError || 'Lưu nháp thất bại.'}
          <button type="button" className="underline" onClick={() => void flush()}>Thử lại</button>
        </span>
      )
    if (saveState === 'saved' && savedAt) return <span className="text-[#0E7A5F] dark:text-emerald-300">Đã lưu nháp lúc {hhmm(savedAt)}</span>
    return <span className="text-[var(--lms-ink-muted)]">Bản nháp đồng bộ</span>
  })()

  const outline = (
    <OutlineList
      blocks={blocks}
      selectedId={selectedId}
      dragId={dragId}
      overId={overId}
      onSelect={selectFromOutline}
      onMove={moveBlock}
      onDragStart={setDragId}
      onDragOver={setOverId}
      onDrop={dropOn}
      onDragEnd={() => { setDragId(null); setOverId(null) }}
      onQuickAdd={(t) => addBlock(t)}
    />
  )
  const inspector = (
    <BlockInspectorPanel
      block={selected}
      richInline
      onChange={(patch) => selected && patchBlock(selected.id, patch)}
      courseDocuments={payload.courseDocuments}
      courseAssignments={payload.courseAssignments}
      onOpenQuestionBank={() => { setDrawer(null); setDialog('questions') }}
    />
  )

  return (
    <div className="min-w-0 space-y-3" data-name="lesson-builder">
      {/* Thanh công cụ trên cùng */}
      <header className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button type="button" className={tbBtn} onClick={() => router.back()} aria-label="Quay lại">
            <span className="material-symbols-outlined text-[18px]" aria-hidden>arrow_back</span>
          </button>
          <div className="min-w-[160px] flex-1">
            <input
              value={title}
              onChange={(e) => { setTitle(e.target.value); markDirty() }}
              aria-label="Tên bài giảng"
              placeholder="Tên bài giảng"
              maxLength={200}
              className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-base font-bold text-[var(--lms-ink)] hover:border-[var(--lms-border-strong)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25"
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-2 text-[11px]" role="status" aria-live="polite">
              {statusNode}
              {hasUnpublished && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">Có thay đổi chưa công bố</span>}
              {!hasUnpublished && saveState !== 'error' && <span className="rounded-full bg-[#0E7A5F]/15 px-2 py-0.5 font-bold text-[#0E7A5F] dark:text-emerald-300">Đã công bố</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={tbBtn} onClick={() => setDialog('preview')} aria-label="Xem trước">
              <span className="material-symbols-outlined text-[18px]" aria-hidden>visibility</span><span className="hidden xl:inline">Xem trước</span>
            </button>
            <button type="button" className={tbBtn} onClick={() => setDialog('history')} aria-label="Lịch sử phiên bản">
              <span className="material-symbols-outlined text-[18px]" aria-hidden>history</span><span className="hidden xl:inline">Lịch sử</span>
            </button>
            <button type="button" className={tbBtn} onClick={() => setDialog('templates')} aria-label="Mẫu bài giảng">
              <span className="material-symbols-outlined text-[18px]" aria-hidden>dashboard_customize</span><span className="hidden xl:inline">Mẫu</span>
            </button>
            <button type="button" className={tbBtn} onClick={() => void importLegacy()} disabled={busyAction === 'import'} aria-label="Nhập từ nội dung bài cũ">
              <span className="material-symbols-outlined text-[18px]" aria-hidden>move_to_inbox</span><span className="hidden xl:inline">Nhập bài cũ</span>
            </button>
            <button type="button" className={tbBtn} onClick={() => void duplicateLesson()} disabled={busyAction === 'duplicate'} aria-label="Nhân bản bài giảng">
              <span className="material-symbols-outlined text-[18px]" aria-hidden>content_copy</span><span className="hidden xl:inline">Nhân bản</span>
            </button>
            <button
              type="button"
              onClick={() => { setPublishError(''); setValidationErrors([]); setDialog('publish') }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A54C2] px-3.5 text-xs font-bold text-white hover:bg-[#0846a3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A54C2]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden>publish</span>Công bố
            </button>
          </div>
        </div>
        {notice && <p role="status" className="mt-2 rounded-lg border border-[#0A54C2]/30 bg-[#0A54C2]/[0.07] px-3 py-1.5 text-xs font-semibold text-[var(--lms-ink)]">{notice}</p>}
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)_320px]">
        {/* Cột trái: cây cấu trúc */}
        <aside aria-label="Cấu trúc bài giảng" className="hidden max-h-[calc(100vh-190px)] min-w-0 overflow-y-auto rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] lg:sticky lg:top-3 lg:block">
          {outline}
        </aside>

        {/* Canvas giữa */}
        <main className="relative min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-bg)] p-3 sm:p-4" aria-label="Canvas soạn bài">
          <div className="mb-4 space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]" htmlFor="lb-summary">Tóm tắt bài học</label>
            <textarea
              id="lb-summary"
              rows={2}
              value={summary}
              onChange={(e) => { setSummary(e.target.value); markDirty() }}
              placeholder="Mô tả ngắn hiển thị đầu bài giảng"
              className={fieldCls}
            />
          </div>

          {blocks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-4 py-12 text-center">
              <span className="material-symbols-outlined text-[36px] text-[var(--lms-ink-muted)]" aria-hidden>edit_note</span>
              <p className="mt-2 text-sm font-semibold text-[var(--lms-ink)]">Bài giảng chưa có khối nào</p>
              <p className="mt-1 text-xs text-[var(--lms-ink-muted)]">Chọn loại khối ở thanh bên dưới, áp dụng một mẫu hoặc nhập nội dung từ bài cũ.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" className={btnSoft} onClick={() => setDialog('templates')}>Chọn mẫu</button>
                <button type="button" className={btnSoft} onClick={() => void importLegacy()}>Nhập từ bài cũ</button>
              </div>
            </div>
          ) : (
            <ol className="space-y-3">
              {blocks.map((b, i) => {
                const isSel = b.id === selectedId
                const meta = BLOCK_META[b.type]
                return (
                  <li
                    key={b.id}
                    id={`blk-card-${b.id}`}
                    tabIndex={0}
                    data-name={`block-${b.type}`}
                    aria-label={`Khối ${i + 1}: ${meta?.label}`}
                    onClick={() => setSelectedId(b.id)}
                    onFocus={(e) => { if (e.target === e.currentTarget) setSelectedId(b.id) }}
                    onKeyDown={(e) => {
                      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                        e.preventDefault()
                        moveBlock(b.id, e.key === 'ArrowUp' ? -1 : 1)
                      }
                    }}
                    onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(b.id) } }}
                    onDrop={(e) => { e.preventDefault(); dropOn(b.id) }}
                    className={`group min-w-0 rounded-2xl border bg-[var(--lms-surface)] outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-[#0A54C2] ${
                      isSel ? 'border-[#0A54C2] shadow-[0_0_0_2px_rgba(10,84,194,0.18)]' : 'border-[var(--lms-border)] hover:border-[var(--lms-border-strong)]'
                    } ${dragId === b.id ? 'opacity-50' : ''} ${overId === b.id && dragId && dragId !== b.id ? 'ring-2 ring-[#0E7A5F]' : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-1 border-b border-[var(--lms-border)] px-2 py-1.5">
                      <button
                        type="button"
                        draggable
                        aria-label="Kéo để sắp xếp khối"
                        title="Kéo để sắp xếp (hoặc Alt + mũi tên lên/xuống)"
                        onDragStart={(e) => {
                          setDragId(b.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', b.id)
                          const card = document.getElementById(`blk-card-${b.id}`)
                          if (card) e.dataTransfer.setDragImage(card, 20, 20)
                        }}
                        onDragEnd={() => { setDragId(null); setOverId(null) }}
                        className="flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-md text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)] active:cursor-grabbing"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden>drag_indicator</span>
                      </button>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-bold text-[var(--lms-ink)]">
                        <span className="material-symbols-outlined text-[16px] text-[#0A54C2] dark:text-sky-300" aria-hidden>{meta?.icon}</span>
                        <span className="truncate">{meta?.label}</span>
                      </span>
                      {([
                        ['arrow_upward', 'Chuyển lên', () => moveBlock(b.id, -1), i === 0],
                        ['arrow_downward', 'Chuyển xuống', () => moveBlock(b.id, 1), i === blocks.length - 1],
                        ['content_copy', 'Nhân bản khối', () => duplicateBlock(b.id), false],
                        ['delete', 'Xóa khối', () => deleteBlock(b.id), false],
                      ] as Array<[string, string, () => void, boolean]>).map(([icon, label, run, off]) => (
                        <button
                          key={icon}
                          type="button"
                          aria-label={label}
                          title={label}
                          disabled={off}
                          onClick={(e) => { e.stopPropagation(); run() }}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-[var(--lms-surface-subtle)] disabled:opacity-30 ${icon === 'delete' ? 'text-rose-600 dark:text-rose-300' : 'text-[var(--lms-ink-muted)]'}`}
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden>{icon}</span>
                        </button>
                      ))}
                    </div>
                    <div className="min-w-0 p-3 sm:p-4">
                      <CanvasBlock block={b} selected={isSel} lessonId={lessonId} onPatch={(p) => patchBlock(b.id, p)} />
                    </div>
                  </li>
                )
              })}
            </ol>
          )}

          {/* Dock chọn loại khối */}
          <nav aria-label="Thêm khối" className="sticky bottom-2 z-20 mt-4">
            <div className="mx-auto flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] p-1.5 shadow-lg [scrollbar-width:thin]">
              {BLOCK_ORDER.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addBlock(t)}
                  title={BLOCK_META[t].hint}
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[#0A54C2]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2]"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#0A54C2] dark:text-sky-300" aria-hidden>{BLOCK_META[t].icon}</span>
                  <span className="whitespace-nowrap">{BLOCK_META[t].label}</span>
                </button>
              ))}
            </div>
          </nav>
        </main>

        {/* Cột phải: thuộc tính */}
        <aside aria-label="Thuộc tính khối" className="hidden max-h-[calc(100vh-190px)] min-w-0 overflow-y-auto rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] lg:sticky lg:top-3 lg:block">
          {inspector}
        </aside>
      </div>

      {/* Thanh chuyển Cấu trúc / Thuộc tính trên tablet & mobile */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-[var(--lms-border)] bg-[var(--lms-surface)] p-2 lg:hidden">
        <button type="button" className={`${tbBtn} flex-1`} onClick={() => setDrawer('outline')}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden>account_tree</span>Cấu trúc ({blocks.length})
        </button>
        <button type="button" className={`${tbBtn} flex-1`} onClick={() => setDrawer('inspector')} disabled={!selected}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden>tune</span>Thuộc tính
        </button>
      </div>
      <div className="h-12 lg:hidden" aria-hidden />

      {drawer && (
        <div className="fixed inset-0 z-[55] lg:hidden" role="dialog" aria-modal="true" aria-label={drawer === 'outline' ? 'Cấu trúc bài giảng' : 'Thuộc tính khối'}>
          <div className="absolute inset-0 bg-slate-950/60" onClick={() => setDrawer(null)} aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col overflow-hidden rounded-t-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[360px] md:rounded-none md:rounded-l-2xl">
            <div className="flex items-center justify-between border-b border-[var(--lms-border)] px-4 py-2.5">
              <p className="text-sm font-bold text-[var(--lms-ink)]">{drawer === 'outline' ? 'Cấu trúc bài giảng' : 'Thuộc tính khối'}</p>
              <button type="button" onClick={() => setDrawer(null)} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--lms-border)] text-[var(--lms-ink-muted)]">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{drawer === 'outline' ? outline : inspector}</div>
          </div>
        </div>
      )}

      {dialog === 'preview' && (
        <PreviewModal lessonId={lessonId} title={title} summary={summary} localBlocks={blocks} flush={flush} onClose={() => setDialog(null)} />
      )}
      {dialog === 'history' && (
        <HistoryModal
          lessonId={lessonId}
          flush={flush}
          onClose={() => setDialog(null)}
          onRestored={async (msg) => {
            setDialog(null)
            await load()
            setNotice(msg)
          }}
        />
      )}
      {dialog === 'templates' && (
        <TemplatesModal
          courseId={payload.lesson.courseId}
          currentBlocks={blocks}
          onClose={() => setDialog(null)}
          onApply={(incoming, mode, name) => {
            mutate((prev) => (mode === 'replace' ? incoming : [...prev, ...incoming]))
            setSelectedId(incoming[0]?.id ?? null)
            setDialog(null)
            setNotice(`Đã áp dụng mẫu "${name}".`)
          }}
        />
      )}
      {dialog === 'questions' && (
        <QuestionBankModal
          lessonId={lessonId}
          onClose={() => setDialog(null)}
          onInsert={(data) => {
            if (selected?.type === 'QUICK_CHECK' && window.confirm('Thay nội dung khối Kiểm tra nhanh đang chọn bằng câu hỏi này? (Chọn Hủy để chèn thành khối mới)')) {
              patchBlock(selected.id, { ...data })
            } else {
              addBlock('QUICK_CHECK', data)
            }
            setDialog(null)
          }}
        />
      )}
      {dialog === 'publish' && (
        <PublishModal
          blocks={blocks}
          busy={publishBusy}
          error={publishError}
          validationErrors={validationErrors}
          onSubmit={(note) => void publish(note)}
          onSelectBlock={(id) => { setSelectedId(id); focusCard(id) }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function CanvasBlock({ block, selected, lessonId, onPatch }: { block: LessonBlock; selected: boolean; lessonId: string; onPatch: (p: Record<string, any>) => void }) {
  const d = block.data || {}
  if (block.type === 'HEADING') {
    const level = Number(d.level) || 2
    const size = level === 1 ? 'text-2xl sm:text-3xl' : level === 2 ? 'text-xl sm:text-2xl' : 'text-lg'
    return (
      <div className="space-y-1">
        <input
          value={d.text || ''}
          onChange={(e) => onPatch({ text: e.target.value })}
          aria-label="Tiêu đề"
          placeholder="Nhập tiêu đề"
          className={`w-full rounded-md border border-transparent bg-transparent px-1 font-bold tracking-tight text-[var(--lms-ink)] hover:border-[var(--lms-border)] focus:border-[#0A54C2] focus:outline-none ${size}`}
        />
        <input
          value={d.subtitle || ''}
          onChange={(e) => onPatch({ subtitle: e.target.value })}
          aria-label="Mô tả phụ"
          placeholder="Mô tả phụ (tùy chọn)"
          className="w-full rounded-md border border-transparent bg-transparent px-1 text-sm text-[var(--lms-ink-muted)] hover:border-[var(--lms-border)] focus:border-[#0A54C2] focus:outline-none"
        />
      </div>
    )
  }
  if (block.type === 'RICH_TEXT' && selected) {
    return <RichTextEditor value={d.html || ''} onChange={(html) => onPatch({ html })} />
  }
  return <LessonBlocksRenderer blocks={[block]} lessonId={lessonId} previewMode />
}

/* ------------------------------------------------------------------ */

function OutlineList({
  blocks, selectedId, dragId, overId, onSelect, onMove, onDragStart, onDragOver, onDrop, onDragEnd, onQuickAdd,
}: {
  blocks: LessonBlock[]
  selectedId: string | null
  dragId: string | null
  overId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, dir: -1 | 1) => void
  onDragStart: (id: string) => void
  onDragOver: (id: string) => void
  onDrop: (id: string) => void
  onDragEnd: () => void
  onQuickAdd: (t: BlockType) => void
}) {
  return (
    <div className="p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold text-[var(--lms-ink)]">Cấu trúc <span className="font-semibold text-[var(--lms-ink-muted)]">({blocks.length})</span></h2>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        <button type="button" className={btnSoft} onClick={() => onQuickAdd('RICH_TEXT')}><span className="material-symbols-outlined text-[14px]" aria-hidden>add</span>Văn bản</button>
        <button type="button" className={btnSoft} onClick={() => onQuickAdd('QUICK_CHECK')}><span className="material-symbols-outlined text-[14px]" aria-hidden>add</span>Câu hỏi</button>
      </div>
      {blocks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--lms-border-strong)] p-4 text-center text-xs text-[var(--lms-ink-muted)]">Chưa có khối nào.</p>
      ) : (
        <ol className="space-y-1">
          {blocks.map((b, i) => (
            <li
              key={b.id}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); onDragOver(b.id) } }}
              onDrop={(e) => { e.preventDefault(); onDrop(b.id) }}
              className={`flex items-center gap-1 rounded-lg border ${
                b.id === selectedId ? 'border-[#0A54C2] bg-[#0A54C2]/10' : 'border-transparent hover:bg-[var(--lms-surface-subtle)]'
              } ${dragId === b.id ? 'opacity-50' : ''} ${overId === b.id && dragId && dragId !== b.id ? 'ring-2 ring-[#0E7A5F]' : ''}`}
            >
              <span
                draggable
                onDragStart={(e) => { onDragStart(b.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.id) }}
                onDragEnd={onDragEnd}
                aria-hidden
                className="flex h-9 w-6 shrink-0 cursor-grab items-center justify-center text-[var(--lms-ink-muted)]"
              >
                <span className="material-symbols-outlined text-[16px]">drag_indicator</span>
              </span>
              <button type="button" onClick={() => onSelect(b.id)} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" aria-current={b.id === selectedId}>
                <span className="material-symbols-outlined text-[16px] text-[#0A54C2] dark:text-sky-300" aria-hidden>{BLOCK_META[b.type]?.icon}</span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-[var(--lms-ink)]">{i + 1}. {BLOCK_META[b.type]?.label}</span>
                  <span className="block truncate text-[11px] text-[var(--lms-ink-muted)]">{blockSummary(b)}</span>
                </span>
              </button>
              <span className="flex shrink-0">
                <button type="button" aria-label="Chuyển lên" disabled={i === 0} onClick={() => onMove(b.id, -1)} className="flex h-7 w-6 items-center justify-center text-[var(--lms-ink-muted)] disabled:opacity-30">
                  <span className="material-symbols-outlined text-[16px]">keyboard_arrow_up</span>
                </button>
                <button type="button" aria-label="Chuyển xuống" disabled={i === blocks.length - 1} onClick={() => onMove(b.id, 1)} className="flex h-7 w-6 items-center justify-center text-[var(--lms-ink-muted)] disabled:opacity-30">
                  <span className="material-symbols-outlined text-[16px]">keyboard_arrow_down</span>
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export { Modal }
