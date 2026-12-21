'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock } from '@/components/ui/StateBlocks'

interface QOption { content: string; isCorrect?: boolean }
interface BankQuestionLite {
  id: string
  prompt: string
  questionType?: string
  type?: string
  difficulty?: string
  points?: number
  category?: { name: string } | null
  options?: QOption[]
  answerKey?: string | null
}

/** Một dòng trong "Đề thi của bạn". points giữ dạng chuỗi để nhập liệu mượt. */
interface ExamRow {
  id: string
  prompt: string
  type: string
  difficulty?: string
  options?: QOption[]
  answerKey?: string | null
  points: string
}

const TYPE_PILL: Record<string, string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Nhiều đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  SHORT_ANSWER: 'Điền khuyết',
  ESSAY: 'Tự luận',
  PRACTICAL: 'Thực hành',
}
const DIFFICULTY_LABEL: Record<string, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Khó' }
const PAGE_SIZE = 20
const snapshot = (rows: ExamRow[]) => JSON.stringify(rows.map((r) => [r.id, Number(r.points) || 0]))
const typeOf = (it: { questionType?: string; type?: string }) => it.questionType || it.type || ''

function TypePill({ type }: { type: string }) {
  return <span className="inline-flex shrink-0 rounded-md bg-[#0A54C2] px-2 py-0.5 text-[11px] font-bold text-white">{TYPE_PILL[type] || type || 'Câu hỏi'}</span>
}

function Answers({ options, answerKey }: { options?: QOption[]; answerKey?: string | null }) {
  const hasCorrectInfo = (options ?? []).some((o) => o.isCorrect !== undefined)
  return (
    <div className="mt-2 space-y-1 rounded-xl bg-[var(--lms-surface-subtle)] p-3 text-xs">
      {options && options.length > 0 ? options.map((o, i) => (
        <p key={i} className={`flex items-start gap-1.5 break-words ${o.isCorrect ? 'font-bold text-[#0E7A5F] dark:text-[#6EE7A0]' : 'text-[var(--lms-ink)]'}`}>
          <span className="material-symbols-outlined shrink-0 text-[15px]" aria-hidden="true">{o.isCorrect ? 'check_circle' : 'radio_button_unchecked'}</span>
          <span><b>{String.fromCharCode(65 + i)}.</b> {o.content}{o.isCorrect && <span className="sr-only"> (đáp án đúng)</span>}</span>
        </p>
      )) : answerKey ? (
        <p className="break-words text-[var(--lms-ink)]"><b>Đáp án chuẩn:</b> {answerKey}</p>
      ) : (
        <p className="italic text-[var(--lms-ink-muted)]">Câu tự luận / thực hành — không có đáp án cố định.</p>
      )}
      {options && options.length > 0 && !hasCorrectInfo && <p className="italic text-[var(--lms-ink-muted)]">Đáp án đúng không hiển thị ở chế độ xem trước.</p>}
    </div>
  )
}

export default function QuestionBankPickerModal({
  exam,
  onClose,
  onSaved,
}: {
  exam: { id: string; courseId: string; title: string }
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const [items, setItems] = useState<BankQuestionLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [rows, setRows] = useState<ExamRow[]>([])
  const [existingState, setExistingState] = useState<'loading' | 'ok' | 'error'>('loading')
  const initialRef = useRef('[]')

  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [openLeft, setOpenLeft] = useState<Set<string>>(new Set())

  const [rq, setRq] = useState('')
  const [openRight, setOpenRight] = useState<Set<string>>(new Set())
  const [statsOpen, setStatsOpen] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')

  const bankMap = useMemo(() => new Map(items.map((it) => [it.id, it])), [items])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    lmsFetch(`/api/admin/question-bank?courseId=${encodeURIComponent(exam.courseId)}&status=PUBLISHED`)
      .then((p) => { if (active) setItems(asList<BankQuestionLite>(p)) })
      .catch((err) => {
        const e = err as LmsApiError
        if (active) setError({ status: e.status, message: e.message || 'Không tải được ngân hàng câu hỏi.' })
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [exam.courseId, reloadKey])

  // Lấy các câu đang có trong đề: API lưu là "thay toàn bộ danh sách" nên phải nạp trước khi cho lưu.
  useEffect(() => {
    let active = true
    setExistingState('loading')
    lmsFetch<any>(`/api/admin/exams/${encodeURIComponent(exam.id)}/preview`)
      .then((p) => {
        if (!active) return
        const list = (p?.questions ?? p?.exam?.questions ?? asList(p)) as any[]
        const next: ExamRow[] = list.map((it) => ({
          id: String(it.questionId ?? it.id),
          prompt: String(it.prompt ?? ''),
          type: String(it.questionType ?? it.type ?? ''),
          options: Array.isArray(it.options) ? it.options.map((o: any) => ({ content: String(o.content ?? '') })) : undefined,
          points: String(it.points ?? 1),
        }))
        initialRef.current = snapshot(next)
        setRows(next)
        setExistingState('ok')
      })
      .catch(() => { if (active) setExistingState('error') })
    return () => { active = false }
  }, [exam.id, reloadKey])

  const dirty = existingState === 'ok' && snapshot(rows) !== initialRef.current

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saving, dirty])

  const requestClose = () => {
    if (saving) return
    if (dirty && !window.confirm('Các thay đổi chưa lưu sẽ bị bỏ. Đóng trình dựng đề?')) return
    onClose()
  }

  // Làm giàu dòng trong đề bằng dữ liệu ngân hàng (độ khó, đáp án đúng).
  const rowsView = useMemo(() => rows.map((r) => {
    const b = bankMap.get(r.id)
    return b ? { ...r, difficulty: b.difficulty, options: b.options ?? r.options, answerKey: b.answerKey, type: typeOf(b) || r.type } : r
  }), [rows, bankMap])
  const inExam = useMemo(() => new Set(rows.map((r) => r.id)), [rows])

  const shown = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return items.filter((it) => {
      if (type && typeOf(it) !== type) return false
      if (difficulty && it.difficulty !== difficulty) return false
      if (kw && !it.prompt.toLowerCase().includes(kw)) return false
      return true
    })
  }, [items, q, type, difficulty])
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const curPage = Math.min(page, pageCount)
  const pageItems = shown.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE)

  const rightShown = useMemo(() => {
    const kw = rq.trim().toLowerCase()
    return kw ? rowsView.filter((r) => r.prompt.toLowerCase().includes(kw)) : rowsView
  }, [rowsView, rq])

  const totalPoints = rows.reduce((s, r) => s + (Number(r.points) || 0), 0)
  const checkedAddable = [...checked].filter((id) => !inExam.has(id))

  const toggleSet = (setter: (fn: (s: Set<string>) => Set<string>) => void, id: string) =>
    setter((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const addChecked = () => {
    if (checkedAddable.length === 0) return
    const add = checkedAddable.map((id) => bankMap.get(id)).filter(Boolean) as BankQuestionLite[]
    setRows((r) => [...r, ...add.map((it) => ({
      id: it.id, prompt: it.prompt, type: typeOf(it), difficulty: it.difficulty, options: it.options, answerKey: it.answerKey, points: String(it.points ?? 1),
    }))])
    setChecked(new Set())
    setSaveError('')
    setNotice(`Đã thêm ${add.length} câu hỏi vào đề thi`)
  }

  const removeRow = (id: string) => { setRows((r) => r.filter((x) => x.id !== id)); setNotice('Đã gỡ câu hỏi khỏi đề thi') }
  const move = (id: string, dir: -1 | 1) => setRows((r) => {
    const i = r.findIndex((x) => x.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= r.length) return r
    const n = [...r]; [n[i], n[j]] = [n[j], n[i]]
    return n
  })
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return
    setRows((r) => {
      const from = r.findIndex((x) => x.id === dragId)
      const to = r.findIndex((x) => x.id === targetId)
      if (from < 0 || to < 0) return r
      const n = [...r]; const [m] = n.splice(from, 1); n.splice(to, 0, m)
      return n
    })
    setDragId(null)
  }
  const setPoints = (id: string, v: string) => setRows((r) => r.map((x) => (x.id === id ? { ...x, points: v } : x)))

  const expandAllLeft = () => setOpenLeft((s) => (s.size >= pageItems.length && pageItems.every((it) => s.has(it.id)) ? new Set() : new Set(pageItems.map((it) => it.id))))
  const expandAllRight = () => setOpenRight((s) => (rightShown.every((r) => s.has(r.id)) ? new Set() : new Set(rightShown.map((r) => r.id))))

  const stats = useMemo(() => {
    const byDiff: Record<string, number> = {}
    const byType: Record<string, number> = {}
    for (const r of rowsView) {
      const d = r.difficulty ? DIFFICULTY_LABEL[r.difficulty] || r.difficulty : 'Chưa rõ'
      byDiff[d] = (byDiff[d] || 0) + 1
      const t = TYPE_PILL[r.type] || r.type || 'Khác'
      byType[t] = (byType[t] || 0) + 1
    }
    return { byDiff, byType }
  }, [rowsView])

  const save = async (exitAfter: boolean) => {
    if (saving || existingState !== 'ok' || !dirty) return
    for (const r of rows) {
      const v = Number(r.points)
      if (!Number.isFinite(v) || v <= 0) return setSaveError('Điểm mỗi câu phải lớn hơn 0.')
      if (v > 100) return setSaveError('Điểm mỗi câu tối đa 100.')
    }
    setSaving(true)
    setSaveError('')
    try {
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}/bank-questions`, {
        method: 'PUT',
        json: { questions: rows.map((r) => ({ questionId: r.id, points: Number(r.points) })) },
      })
      await onSaved()
      if (exitAfter) { onClose(); return }
      initialRef.current = snapshot(rows)
      setNotice('Đã lưu đề thi')
    } catch (err) {
      setSaveError((err as LmsApiError).message || 'Không lưu được câu hỏi vào đề.')
    } finally {
      setSaving(false)
    }
  }

  const iconBtn = 'inline-flex h-9 items-center justify-center rounded-lg border border-[var(--lms-border-strong)] px-3 text-xs font-semibold text-[var(--lms-ink)] transition-colors hover:bg-[var(--lms-surface-subtle)] disabled:opacity-40'
  const searchCls = 'h-10 min-w-0 flex-1 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] pl-9 pr-3 text-sm text-[var(--lms-ink)] placeholder:text-[var(--lms-ink-muted)] focus:border-[#0A54C2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]/30'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Dựng đề thi từ ngân hàng câu hỏi">
      <div className="fixed inset-0" onClick={requestClose} aria-hidden="true" />
      <div className="relative z-10 flex h-[96vh] w-full max-w-[1360px] flex-col overflow-hidden rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-bg)] shadow-2xl">
        {/* Thanh trên */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--lms-border)] bg-[var(--lms-surface)] px-4 py-3 sm:px-5">
          <button type="button" onClick={requestClose} aria-label="Đóng trình dựng đề" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--lms-border-strong)] text-[var(--lms-ink-muted)]">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          </button>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A54C2] dark:text-[#8EC5FF]">Dựng đề · Quản lý câu hỏi</p>
            <h2 className="truncate text-base font-bold text-[var(--lms-ink)]" title={exam.title}>{exam.title}</h2>
          </div>
          {notice && (
            <p role="status" className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#0E7A5F]/12 px-4 py-1.5 text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7A0]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
              <span className="truncate">{notice}</span>
              <button type="button" onClick={() => setNotice('')} aria-label="Ẩn thông báo" className="ml-1 leading-none">×</button>
            </p>
          )}
          <p className="ml-auto text-sm tabular-nums text-[var(--lms-ink-muted)]">
            Tổng số câu: <b className="text-[var(--lms-ink)]">{rows.length}</b> · Tổng điểm: <b className="text-[var(--lms-ink)]">{totalPoints.toFixed(2)}</b>
          </p>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-4 lg:grid-cols-2 lg:overflow-hidden">
          {/* Cột trái: ngân hàng */}
          <section aria-label="Thêm từ ngân hàng câu hỏi" className="flex min-h-[460px] min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] lg:min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A54C2] px-4 py-3 text-white">
              <h3 className="text-sm font-bold !text-white">Thêm từ Ngân hàng câu hỏi</h3>
              <button type="button" disabled={checkedAddable.length === 0} onClick={addChecked} className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-3 text-xs font-bold text-[#0A54C2] disabled:opacity-50">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>Thêm {checkedAddable.length > 0 ? `${checkedAddable.length} câu` : 'câu đã chọn'}
              </button>
            </div>
            <div className="flex items-center gap-2 p-3">
              <div className="relative flex min-w-0 flex-1">
                <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[var(--lms-ink-muted)]" aria-hidden="true">search</span>
                <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Tìm theo từ khóa…" aria-label="Tìm câu hỏi" className={searchCls} />
              </div>
              <button type="button" onClick={() => setFilterOpen((v) => !v)} aria-expanded={filterOpen} className={`${iconBtn} h-10 ${type || difficulty ? 'border-[#0A54C2] text-[#0A54C2] dark:text-[#8EC5FF]' : ''}`}>
                <span className="material-symbols-outlined mr-1 text-[16px]" aria-hidden="true">filter_list</span>Lọc
              </button>
            </div>
            {filterOpen && (
              <div className="grid grid-cols-1 gap-2 px-3 pb-3 sm:grid-cols-2">
                <select value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} aria-label="Lọc theo loại câu hỏi" className="h-10 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-2 text-sm text-[var(--lms-ink)]">
                  <option value="">Mọi loại câu</option>
                  {Object.entries(TYPE_PILL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(1) }} aria-label="Lọc theo độ khó" className="h-10 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-2 text-sm text-[var(--lms-ink)]">
                  <option value="">Mọi độ khó</option>
                  {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-y border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] px-4 py-2">
              <span className="text-xs font-semibold tabular-nums text-[var(--lms-ink-muted)]">{shown.length} câu hỏi</span>
              <button type="button" onClick={expandAllLeft} className="rounded-md border border-[#0A54C2]/40 px-2.5 py-1 text-xs font-bold text-[#0A54C2] dark:text-[#8EC5FF]">Mở rộng tất cả</button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading ? (
                <div className="p-3"><SkeletonBlock rows={4} className="h-16" /></div>
              ) : error ? (
                <div className="p-3"><ApiErrorBlock error={error} onRetry={() => setReloadKey((k) => k + 1)} /></div>
              ) : items.length === 0 ? (
                <div className="p-3"><EmptyBlock icon="quiz" title="Ngân hàng chưa có câu hỏi đã công bố (0)" hint="Soạn và công bố câu hỏi ở tab Ngân hàng câu hỏi trước." /></div>
              ) : shown.length === 0 ? (
                <div className="p-3"><EmptyBlock icon="search" title="Không có câu nào khớp bộ lọc (0)" hint="Thử bỏ bớt từ khóa hoặc bộ lọc." /></div>
              ) : (
                <ul>
                  {pageItems.map((it) => {
                    const added = inExam.has(it.id)
                    const isOpen = openLeft.has(it.id)
                    return (
                      <li key={it.id} className="flex items-start gap-3 border-b border-[var(--lms-border)] px-4 py-3">
                        <input
                          type="checkbox"
                          checked={added || checked.has(it.id)}
                          disabled={added}
                          onChange={() => toggleSet(setChecked, it.id)}
                          aria-label={`Chọn câu: ${it.prompt.slice(0, 60)}`}
                          className="mt-1 size-4 shrink-0 accent-[#0A54C2]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <TypePill type={typeOf(it)} />
                            {added && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7A5F] dark:text-[#6EE7A0]"><span className="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>Đã trong đề</span>}
                            <span className="text-[11px] text-[var(--lms-ink-muted)]">
                              {it.difficulty ? DIFFICULTY_LABEL[it.difficulty] || it.difficulty : ''}{it.category?.name ? ` · ${it.category.name}` : ''}
                            </span>
                          </div>
                          <p className={`mt-1 break-words text-sm text-[var(--lms-ink)] ${isOpen ? '' : 'line-clamp-2'}`}>{it.prompt}</p>
                          <button type="button" onClick={() => toggleSet(setOpenLeft, it.id)} aria-expanded={isOpen} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0A54C2] underline-offset-2 hover:underline dark:text-[#8EC5FF]">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{isOpen ? 'expand_circle_up' : 'expand_circle_down'}</span>{isOpen ? 'Ẩn đáp án' : 'Xem đáp án'}
                          </button>
                          {isOpen && <Answers options={it.options} answerKey={it.answerKey} />}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--lms-border)] px-3 py-2">
              <div className="flex items-center gap-1">
                <button type="button" disabled={curPage <= 1} onClick={() => setPage(curPage - 1)} aria-label="Trang trước" className={`${iconBtn} w-9 px-0`}><span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span></button>
                <span className="px-2 text-xs font-bold tabular-nums text-[var(--lms-ink)]">{curPage} / {pageCount}</span>
                <button type="button" disabled={curPage >= pageCount} onClick={() => setPage(curPage + 1)} aria-label="Trang sau" className={`${iconBtn} w-9 px-0`}><span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span></button>
              </div>
              <span className="text-xs tabular-nums text-[var(--lms-ink-muted)]">{shown.length === 0 ? '0' : `${(curPage - 1) * PAGE_SIZE + 1}–${Math.min(curPage * PAGE_SIZE, shown.length)}`} / {shown.length}</span>
            </div>
          </section>

          {/* Cột phải: đề thi */}
          <section aria-label="Đề thi của bạn" className="flex min-h-[460px] min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] lg:min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0E7A5F] px-4 py-3 text-white">
              <h3 className="text-sm font-bold !text-white">Đề thi của bạn</h3>
              <span className="text-xs font-semibold tabular-nums !text-white/90">{rows.length} câu</span>
            </div>
            <div className="flex items-center gap-2 p-3">
              <div className="relative flex min-w-0 flex-1">
                <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-[var(--lms-ink-muted)]" aria-hidden="true">search</span>
                <input value={rq} onChange={(e) => setRq(e.target.value)} placeholder="Tìm trong đề…" aria-label="Tìm trong đề thi" className={searchCls} />
              </div>
              <button type="button" onClick={() => setStatsOpen((v) => !v)} aria-expanded={statsOpen} className={`${iconBtn} h-10 ${statsOpen ? 'border-[#0E7A5F] text-[#0E7A5F] dark:text-[#6EE7A0]' : ''}`}>Thống kê đề thi</button>
            </div>
            {statsOpen && (
              <div className="mx-3 mb-3 grid gap-3 rounded-xl bg-[var(--lms-surface-subtle)] p-3 text-xs sm:grid-cols-2" role="region" aria-label="Thống kê đề thi">
                {([['Theo độ khó', stats.byDiff], ['Theo loại câu', stats.byType]] as const).map(([title, map]) => (
                  <div key={title}>
                    <p className="mb-1 font-bold text-[var(--lms-ink)]">{title}</p>
                    {Object.keys(map).length === 0 ? <p className="text-[var(--lms-ink-muted)]">Chưa có câu hỏi.</p> : (
                      <ul className="space-y-1">
                        {Object.entries(map).map(([k, v]) => (
                          <li key={k} className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-[var(--lms-ink-muted)]">{k}</span>
                            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--lms-border)]"><span className="block h-full rounded-full bg-[#0E7A5F]" style={{ width: `${(v / rows.length) * 100}%` }} /></span>
                            <b className="w-6 text-right tabular-nums text-[var(--lms-ink)]">{v}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-y border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] px-4 py-2">
              <span className="text-xs font-semibold tabular-nums text-[var(--lms-ink-muted)]">{rightShown.length}{rq ? ` / ${rows.length}` : ''} câu trong đề</span>
              <button type="button" onClick={expandAllRight} className="rounded-md border border-[#0E7A5F]/40 px-2.5 py-1 text-xs font-bold text-[#0E7A5F] dark:text-[#6EE7A0]">Mở rộng tất cả</button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {existingState === 'loading' ? (
                <div className="p-3"><SkeletonBlock rows={3} className="h-16" /></div>
              ) : existingState === 'error' ? (
                <div className="p-3"><ApiErrorBlock error={{ message: 'Không tải được các câu hiện có trong đề nên tạm khóa lưu để tránh ghi đè.' }} onRetry={() => setReloadKey((k) => k + 1)} /></div>
              ) : rows.length === 0 ? (
                <div className="p-3"><EmptyBlock icon="playlist_add" title="Đề chưa có câu hỏi (0)" hint="Tick chọn câu ở cột bên trái rồi bấm “Thêm câu đã chọn”." /></div>
              ) : rightShown.length === 0 ? (
                <div className="p-3"><EmptyBlock icon="search" title="Không có câu nào khớp (0)" hint="Thử đổi từ khóa tìm trong đề." /></div>
              ) : (
                <ul>
                  {rightShown.map((r) => {
                    const idx = rows.findIndex((x) => x.id === r.id)
                    const isOpen = openRight.has(r.id)
                    return (
                      <li
                        key={r.id}
                        draggable={!rq}
                        onDragStart={() => setDragId(r.id)}
                        onDragOver={(e) => { if (dragId) e.preventDefault() }}
                        onDrop={() => dropOn(r.id)}
                        onDragEnd={() => setDragId(null)}
                        className={`flex items-start gap-2 border-b border-[var(--lms-border)] px-3 py-3 ${dragId === r.id ? 'opacity-50' : ''}`}
                      >
                        <div className="flex shrink-0 flex-col items-center gap-0.5">
                          <span className={`material-symbols-outlined text-[18px] text-[var(--lms-ink-muted)] ${rq ? '' : 'cursor-grab'}`} aria-hidden="true">drag_indicator</span>
                          <button type="button" disabled={!!rq || idx === 0} onClick={() => move(r.id, -1)} aria-label="Chuyển câu lên" className="flex h-6 w-6 items-center justify-center rounded text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-30"><span className="material-symbols-outlined text-[16px]" aria-hidden="true">keyboard_arrow_up</span></button>
                          <button type="button" disabled={!!rq || idx === rows.length - 1} onClick={() => move(r.id, 1)} aria-label="Chuyển câu xuống" className="flex h-6 w-6 items-center justify-center rounded text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-30"><span className="material-symbols-outlined text-[16px]" aria-hidden="true">keyboard_arrow_down</span></button>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold tabular-nums text-[var(--lms-ink-muted)]">#{idx + 1}</span>
                            <TypePill type={r.type} />
                            {r.difficulty && <span className="text-[11px] text-[var(--lms-ink-muted)]">{DIFFICULTY_LABEL[r.difficulty] || r.difficulty}</span>}
                          </div>
                          <p className={`mt-1 break-words text-sm text-[var(--lms-ink)] ${isOpen ? '' : 'line-clamp-2'}`}>{r.prompt}</p>
                          <button type="button" onClick={() => toggleSet(setOpenRight, r.id)} aria-expanded={isOpen} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0E7A5F] underline-offset-2 hover:underline dark:text-[#6EE7A0]">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{isOpen ? 'expand_circle_up' : 'expand_circle_down'}</span>{isOpen ? 'Ẩn đáp án' : 'Xem đáp án'}
                          </button>
                          {isOpen && <Answers options={r.options} answerKey={r.answerKey} />}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <label className="sr-only" htmlFor={`pt-${r.id}`}>Điểm câu hỏi</label>
                          <input
                            id={`pt-${r.id}`}
                            type="number"
                            min="0.25"
                            max="100"
                            step="0.25"
                            value={r.points}
                            onChange={(e) => setPoints(r.id, e.target.value)}
                            className="h-9 w-20 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-2 text-right text-sm tabular-nums text-[var(--lms-ink)] focus:border-[#0E7A5F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A5F]/30"
                          />
                          <button type="button" onClick={() => removeRow(r.id)} aria-label="Xóa câu khỏi đề" className="flex h-8 w-8 items-center justify-center rounded-lg text-[#BE123C] hover:bg-rose-500/10 dark:text-rose-300">
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>

        <footer className="space-y-2 border-t border-[var(--lms-border)] bg-[var(--lms-surface)] px-4 py-3 sm:px-5">
          {saveError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">{saveError}</div>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={requestClose} disabled={saving} className="h-10 rounded-xl border border-[var(--lms-border-strong)] px-5 text-sm font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-50">Hủy</button>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void save(false)} disabled={saving || !dirty} className="h-10 rounded-xl border border-[#0A54C2] px-5 text-sm font-bold text-[#0A54C2] hover:bg-[#0A54C2]/8 disabled:opacity-50 dark:border-[#8EC5FF] dark:text-[#8EC5FF]">{saving ? 'Đang lưu...' : 'Lưu đề thi'}</button>
              <button type="button" onClick={() => void save(true)} disabled={saving || !dirty} className="h-10 rounded-xl bg-[#0A54C2] px-5 text-sm font-bold text-white hover:bg-[#0844A0] disabled:opacity-50">Lưu &amp; Thoát</button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
