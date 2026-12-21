'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import QuestionBankAnalysisPanel from './QuestionBankAnalysisPanel'
import QuestionBankFormModal from './QuestionBankFormModal'
import QuestionBankImportModal from './QuestionBankImportModal'
import QuestionBankDuplicateModal from './QuestionBankDuplicateModal'
import QuestionBankVersionsModal from './QuestionBankVersionsModal'
import {
  BLOOM_LABEL, BLOOM_ORDER, DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, SORT_LABEL, STATUS_LABEL, STATUS_ORDER,
  Badge, BloomBadge, StatusBadge, btnDanger, btnSuccess, chapterName, countOf, normalizeStats, noticeErr, noticeOk, num, questionTags,
  type BankQuestion, type Category, type ChapterLite, type CourseLite, type QuestionType,
} from './questionBankShared'

// Giữ export cũ để các màn khác (nếu có) vẫn import được.
export type { QuestionType }
export { QUESTION_TYPE_LABEL }

interface Props { courses: CourseLite[] }

const EMPTY_FILTERS = {
  courseId: '', chapterId: '', categoryId: '', topic: '', bloomLevel: '', difficulty: '', questionType: '',
  status: '', tag: '', q: '', sort: 'newest',
}
type Filters = typeof EMPTY_FILTERS
const PAGE_SIZE = 20

interface Taxonomy {
  chapters: ChapterLite[]
  categories: Category[]
  topics: { name: string; count: number | null }[]
  tags: { name: string; count: number | null }[]
  bloomCounts: any
  statusCounts: any
}
const EMPTY_TAXONOMY: Taxonomy = { chapters: [], categories: [], topics: [], tags: [], bloomCounts: null, statusCounts: null }

const nameCount = (arr: any): { name: string; count: number | null }[] =>
  (Array.isArray(arr) ? arr : [])
    .map((x) => (typeof x === 'string' ? { name: x, count: null } : { name: String(x?.name ?? x?.topic ?? x?.tag ?? x?.value ?? ''), count: x?.count !== undefined ? num(x.count) : x?.questionCount !== undefined ? num(x.questionCount) : null }))
    .filter((x) => x.name)

export default function QuestionBankTab({ courses }: Props) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<BankQuestion[]>([])
  const [total, setTotal] = useState(0)
  const [taxonomy, setTaxonomy] = useState<Taxonomy>(EMPTY_TAXONOMY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [editing, setEditing] = useState<BankQuestion | 'new' | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [dupOpen, setDupOpen] = useState(false)
  const [versionsFor, setVersionsFor] = useState<BankQuestion | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v) })
      params.set('page', String(page))
      params.set('limit', String(PAGE_SIZE))
      const payload = await lmsFetch(`/api/admin/question-bank?${params.toString()}`)
      const list = asList<BankQuestion>(payload?.questions ? { questions: payload.questions } : payload)
      setItems(list)
      setTotal(num(payload?.total, list.length))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được ngân hàng câu hỏi.' })
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  const loadTaxonomy = useCallback(async () => {
    try {
      const qs = filters.courseId ? `?courseId=${encodeURIComponent(filters.courseId)}` : ''
      const p = await lmsFetch<any>(`/api/admin/question-bank/taxonomy${qs}`)
      setTaxonomy({
        chapters: Array.isArray(p?.chapters) ? p.chapters : [],
        categories: Array.isArray(p?.categories) ? p.categories : [],
        topics: nameCount(p?.topics),
        tags: nameCount(p?.tags),
        bloomCounts: p?.bloomCounts ?? null,
        statusCounts: p?.statusCounts ?? null,
      })
    } catch {
      // Fallback: ít nhất vẫn có danh sách chủ đề
      try {
        const cats = asList<Category>(await lmsFetch('/api/admin/question-categories'))
        setTaxonomy({ ...EMPTY_TAXONOMY, categories: cats })
      } catch { setTaxonomy(EMPTY_TAXONOMY) }
    }
  }, [filters.courseId])

  useEffect(() => {
    const t = setTimeout(() => void load(), filters.q ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, filters.q])
  useEffect(() => { void loadTaxonomy() }, [loadTaxonomy])

  const setFilter = (k: keyof Filters, v: string) => {
    setPage(1)
    setExpandedId(null)
    setFilters((f) => {
      const next = { ...f, [k]: v }
      if (k === 'courseId') { next.chapterId = ''; next.categoryId = ''; next.topic = '' }
      if (k === 'categoryId') next.topic = ''
      return next
    })
  }
  const resetFilters = () => { setPage(1); setFilters(EMPTY_FILTERS) }
  const hasFilter = Object.entries(filters).some(([k, v]) => v && !(k === 'sort' && v === 'newest'))

  const refreshAll = async () => { await Promise.all([load(), loadTaxonomy()]) }

  const fail = (err: unknown, fallback: string) => {
    const e = err as LmsApiError
    setNotice('')
    setError({ status: e.status, message: e.message || fallback })
  }

  const archive = async (qn: BankQuestion) => {
    if (!window.confirm('Lưu trữ câu hỏi này? Đề đã công bố vẫn giữ nguyên bản chụp cũ.')) return
    try {
      await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(qn.id)}/archive`, { method: 'PATCH', json: {} })
      setNotice('Đã lưu trữ câu hỏi.')
      await refreshAll()
    } catch (err) { fail(err, 'Không lưu trữ được câu hỏi.') }
  }

  const workflow = async (qn: BankQuestion, action: string, note?: string) => {
    try {
      await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(qn.id)}/workflow`, { method: 'PATCH', json: { action, ...(note ? { note } : {}) } })
      const done: Record<string, string> = {
        SUBMIT_REVIEW: 'Đã gửi duyệt câu hỏi.', APPROVE: 'Đã duyệt câu hỏi.', REJECT: 'Đã trả câu hỏi về nháp.',
        PUBLISH: 'Đã công bố câu hỏi.', RESTORE: 'Đã khôi phục câu hỏi.',
      }
      setNotice(done[action] || 'Đã cập nhật trạng thái.')
      await refreshAll()
    } catch (err) { fail(err, 'Không cập nhật được trạng thái câu hỏi.') }
  }

  const createCategory = async (name: string) => {
    await lmsFetch('/api/admin/question-categories', { method: 'POST', json: { name, courseId: filters.courseId || null } })
    setNotice(`Đã tạo chủ đề “${name}”.`)
    await loadTaxonomy()
  }

  const courseChapters = useMemo(
    () => taxonomy.chapters.filter((c) => !filters.courseId || !c.courseId || c.courseId === filters.courseId),
    [taxonomy.chapters, filters.courseId],
  )
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filterBase = 'rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-[#1B2124] dark:text-white min-w-0 w-full'

  return (
    <section className="space-y-4 min-w-0" aria-label="Ngân hàng câu hỏi">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#17325C] dark:text-white">Ngân hàng câu hỏi</h2>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400">Soạn một lần, duyệt theo quy trình, dùng cho nhiều đề.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btnGhost} lg:hidden`} aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((v) => !v)}>
            {sidebarOpen ? 'Ẩn danh mục' : 'Danh mục'}
          </button>
          <button type="button" className={btnGhost} onClick={() => setDupOpen(true)}>Kiểm tra trùng lặp</button>
          <button type="button" className={btnGhost} onClick={() => setImportOpen(true)}>Nhập Excel/CSV</button>
          <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>+ Thêm câu hỏi</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)] gap-4 items-start">
        <aside className={`${sidebarOpen ? 'block' : 'hidden'} lg:block min-w-0`} aria-label="Cây danh mục và phân loại">
          <TaxonomySidebar
            taxonomy={taxonomy}
            filters={filters}
            totalAll={taxonomy.statusCounts ? ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED'].reduce((s, k) => s + num(taxonomy.statusCounts[k]), 0) : total}
            onPick={(k, v) => { setFilter(k, v); setSidebarOpen(false) }}
            onCreate={createCategory}
          />
        </aside>

        <div className="space-y-3 min-w-0">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2" role="search" aria-label="Bộ lọc câu hỏi">
            <input className={`${filterBase} col-span-2 md:col-span-3 xl:col-span-2`} placeholder="Tìm nội dung…" value={filters.q} onChange={(e) => setFilter('q', e.target.value)} aria-label="Tìm kiếm" />
            <select className={filterBase} value={filters.courseId} onChange={(e) => setFilter('courseId', e.target.value)} aria-label="Khóa học">
              <option value="">Mọi khóa học</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <select className={filterBase} value={filters.chapterId} disabled={!filters.courseId} onChange={(e) => setFilter('chapterId', e.target.value)} aria-label="Chương">
              <option value="">{filters.courseId ? 'Mọi chương' : 'Chọn khóa học để lọc chương'}</option>
              {courseChapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <select className={filterBase} value={filters.difficulty} onChange={(e) => setFilter('difficulty', e.target.value)} aria-label="Độ khó">
              <option value="">Mọi độ khó</option>
              {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className={filterBase} value={filters.bloomLevel} onChange={(e) => setFilter('bloomLevel', e.target.value)} aria-label="Mức Bloom">
              <option value="">Mọi mức Bloom</option>
              {BLOOM_ORDER.map((k) => <option key={k} value={k}>{BLOOM_LABEL[k]}</option>)}
            </select>
            <select className={filterBase} value={filters.questionType} onChange={(e) => setFilter('questionType', e.target.value)} aria-label="Dạng câu hỏi">
              <option value="">Mọi dạng</option>
              {Object.entries(QUESTION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className={filterBase} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Trạng thái">
              <option value="">Đang dùng (mặc định)</option>
              {STATUS_ORDER.map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
              <option value="ALL">Tất cả trạng thái</option>
            </select>
            <select className={filterBase} value={filters.tag} onChange={(e) => setFilter('tag', e.target.value)} aria-label="Thẻ">
              <option value="">Mọi thẻ</option>
              {taxonomy.tags.map((t) => <option key={t.name} value={t.name}>{t.name}{t.count !== null ? ` (${t.count})` : ''}</option>)}
            </select>
            <select className={filterBase} value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)} aria-label="Sắp xếp">
              {Object.entries(SORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {hasFilter && (
            <button type="button" className="text-xs font-bold text-[#0A54C2] dark:text-sky-300" onClick={resetFilters}>Xóa bộ lọc</button>
          )}

          {notice && <div role="status" className={noticeOk}>{notice}</div>}

          {loading ? (
            <SkeletonBlock rows={4} className="h-16" />
          ) : error ? (
            <ApiErrorBlock error={error} onRetry={() => void load()} />
          ) : items.length === 0 ? (
            <EmptyBlock
              icon="quiz"
              title="Không có câu hỏi nào (0)"
              hint="Thử đổi bộ lọc, hoặc thêm câu hỏi đầu tiên vào ngân hàng."
              action={<button type="button" className={btnPrimary} onClick={() => setEditing('new')}>+ Thêm câu hỏi</button>}
            />
          ) : (
            <>
              <p className="text-xs text-[#5f6b7e] dark:text-slate-400 tabular-nums">{total} câu hỏi</p>
              <div className="hidden xl:grid grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_5.5rem_6.5rem_8rem] gap-3 px-3 text-[11px] font-bold uppercase tracking-wide text-[#5f6b7e] dark:text-slate-400" aria-hidden="true">
                <span>STT</span><span>Câu hỏi</span><span>Dạng</span><span>Độ khó</span><span>Trạng thái</span><span>Lượt dùng · Đúng</span>
              </div>
              <ul className="space-y-2">
                {items.map((qn, idx) => (
                  <QuestionRow
                    key={qn.id}
                    qn={qn}
                    index={(page - 1) * PAGE_SIZE + idx + 1}
                    expanded={expandedId === qn.id}
                    onToggle={() => setExpandedId((cur) => (cur === qn.id ? null : qn.id))}
                    onEdit={() => setEditing(qn)}
                    onHistory={() => setVersionsFor(qn)}
                    onArchive={() => void archive(qn)}
                    onWorkflow={(a, n) => workflow(qn, a, n)}
                  />
                ))}
              </ul>
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button type="button" className={btnGhost} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trang trước</button>
                  <span className="text-xs tabular-nums text-[#5f6b7e] dark:text-slate-400">Trang {page}/{totalPages}</span>
                  <button type="button" className={btnGhost} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Trang sau</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {editing && (
        <QuestionBankFormModal
          question={editing === 'new' ? null : editing}
          courses={courses}
          categories={taxonomy.categories}
          defaultCourseId={filters.courseId}
          onCategoryCreated={loadTaxonomy}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); setNotice('Đã lưu câu hỏi.'); await refreshAll() }}
        />
      )}
      {importOpen && (
        <QuestionBankImportModal
          courses={courses}
          defaultCourseId={filters.courseId}
          onClose={() => setImportOpen(false)}
          onDone={async (n) => { setNotice(`Đã nhập ${n} câu hỏi.`); await refreshAll() }}
        />
      )}
      {dupOpen && (
        <QuestionBankDuplicateModal
          courses={courses}
          defaultCourseId={filters.courseId}
          allQuestions={items}
          onClose={() => setDupOpen(false)}
          onEdit={(q) => { setDupOpen(false); setEditing(q) }}
          onChanged={refreshAll}
        />
      )}
      {versionsFor && (
        <QuestionBankVersionsModal
          question={versionsFor}
          onClose={() => setVersionsFor(null)}
          onRestored={async () => { setNotice('Đã khôi phục phiên bản câu hỏi.'); await refreshAll() }}
        />
      )}
    </section>
  )
}

/* ───────────────────────── Sidebar ───────────────────────── */

function TaxonomySidebar({ taxonomy, filters, totalAll, onPick, onCreate }: {
  taxonomy: Taxonomy
  filters: Filters
  totalAll: number
  onPick: (k: keyof Filters, v: string) => void
  onCreate: (name: string) => Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const kw = search.trim().toLowerCase()
  const cats = taxonomy.categories.filter((c) => !kw || c.name.toLowerCase().includes(kw))
  const topics = taxonomy.topics.filter((t) => !kw || t.name.toLowerCase().includes(kw))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    setBusy(true); setErr('')
    try { await onCreate(n); setName(''); setAdding(false) } catch (er) { setErr((er as LmsApiError).message || 'Không tạo được chủ đề.') } finally { setBusy(false) }
  }

  const item = (active: boolean) =>
    `flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${active ? 'bg-[#EAF2FF] font-bold text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' : 'text-[#4D595E] dark:text-slate-300 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06]'}`
  const count = (n: number | null | undefined) => (n === null || n === undefined ? null : <span className="shrink-0 tabular-nums text-[11px] text-[#5f6b7e] dark:text-slate-400">{n}</span>)
  const heading = 'px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-[#17325C] dark:text-slate-200'

  return (
    <div className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] p-3 space-y-4 min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
      <div className="flex gap-2">
        <input className={`${inputCls} !py-1.5`} placeholder="Tìm chủ đề..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Tìm chủ đề" />
        <button type="button" className={`${btnGhost} !px-2.5 !py-1.5 whitespace-nowrap`} onClick={() => setAdding((v) => !v)} aria-expanded={adding}>+ Chủ đề</button>
      </div>
      {adding && (
        <form onSubmit={submit} className="space-y-1.5">
          <input className={`${inputCls} !py-1.5`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên chủ đề mới" aria-label="Tên chủ đề mới" autoFocus />
          {err && <p role="alert" className={noticeErr}>{err}</p>}
          <button type="submit" disabled={busy || !name.trim()} className={`${btnPrimary} w-full inline-flex items-center justify-center gap-2`}>{busy && <Spinner size={12} />}Tạo chủ đề</button>
        </form>
      )}

      <nav className="space-y-0.5" aria-label="Chủ đề">
        <p className={heading}>Chủ đề</p>
        <button type="button" className={item(!filters.categoryId && !filters.topic)} onClick={() => { onPick('categoryId', ''); }}>
          <span>Tất cả câu hỏi</span>{count(totalAll || null)}
        </button>
        {cats.map((c) => (
          <button key={c.id} type="button" className={item(filters.categoryId === c.id)} onClick={() => onPick('categoryId', c.id)}>
            <span className="min-w-0 truncate">{c.name}</span>{count(c.questionCount)}
          </button>
        ))}
        {cats.length === 0 && <p className="px-2.5 text-[11px] text-[#5f6b7e] dark:text-slate-400">Chưa có chủ đề nào.</p>}
        {topics.length > 0 && (
          <div className="pt-2 space-y-0.5">
            <p className={heading}>Chủ đề chi tiết</p>
            {topics.slice(0, 20).map((t) => (
              <button key={t.name} type="button" className={item(filters.topic === t.name)} onClick={() => onPick('topic', filters.topic === t.name ? '' : t.name)}>
                <span className="min-w-0 truncate">{t.name}</span>{count(t.count)}
              </button>
            ))}
          </div>
        )}
      </nav>

      <div className="space-y-0.5">
        <p className={heading}>Mức độ Bloom</p>
        {BLOOM_ORDER.map((k) => (
          <button key={k} type="button" className={item(filters.bloomLevel === k)} onClick={() => onPick('bloomLevel', filters.bloomLevel === k ? '' : k)}>
            <span>{BLOOM_LABEL[k]}</span>{count(taxonomy.bloomCounts ? countOf(taxonomy.bloomCounts, k) : null)}
          </button>
        ))}
      </div>

      <div className="space-y-0.5">
        <p className={heading}>Trạng thái duyệt</p>
        {STATUS_ORDER.map((k) => (
          <button key={k} type="button" className={item(filters.status === k)} onClick={() => onPick('status', filters.status === k ? '' : k)}>
            <span>{STATUS_LABEL[k]}</span>{count(taxonomy.statusCounts ? countOf(taxonomy.statusCounts, k) : null)}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ───────────────────────── Row + detail ───────────────────────── */

function QuestionRow({ qn, index, expanded, onToggle, onEdit, onHistory, onArchive, onWorkflow }: {
  qn: BankQuestion
  index: number
  expanded: boolean
  onToggle: () => void
  onEdit: () => void
  onHistory: () => void
  onArchive: () => void
  onWorkflow: (action: string, note?: string) => Promise<void>
}) {
  const st = normalizeStats(qn.stats)
  const tags = questionTags(qn)
  const chapter = chapterName(qn)
  const panelId = `qb-detail-${qn.id}`
  return (
    <li className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] min-w-0 overflow-hidden">
      <div className="grid grid-cols-1 xl:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_5.5rem_6.5rem_8rem] gap-x-3 gap-y-2 p-3.5 items-start">
        <span className="hidden xl:block text-xs tabular-nums text-[#5f6b7e] dark:text-slate-400">{index}</span>
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm font-semibold text-[#1B2124] dark:text-white break-words line-clamp-2">
            <span className="xl:hidden tabular-nums text-[#5f6b7e] dark:text-slate-400">#{index} · </span>{qn.prompt}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <BloomBadge level={qn.bloomLevel as string} />
            {(qn.category?.name || chapter) && <Badge className="bg-[#F4F8FB] text-[#4D595E] dark:bg-white/[0.06] dark:text-slate-300">{[qn.category?.name, chapter].filter(Boolean).join(' · ')}</Badge>}
            {qn.learningObjective && <Badge className="bg-[#F4F8FB] text-[#4D595E] dark:bg-white/[0.06] dark:text-slate-300" title={qn.learningObjective}>MT: {qn.learningObjective}</Badge>}
            {tags.slice(0, 3).map((t) => <Badge key={t} className="bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">#{t}</Badge>)}
          </div>
        </div>
        <span className="text-xs text-[#4D595E] dark:text-slate-300 xl:block"><span className="xl:hidden font-semibold">Dạng: </span>{QUESTION_TYPE_LABEL[qn.questionType] || qn.questionType}</span>
        <span className="text-xs text-[#4D595E] dark:text-slate-300"><span className="xl:hidden font-semibold">Độ khó: </span>{DIFFICULTY_LABEL[qn.difficulty] || qn.difficulty}</span>
        <div><StatusBadge status={qn.status} /></div>
        <div className="text-xs tabular-nums text-[#4D595E] dark:text-slate-300">
          {st.attemptCount === 0 ? <span className="text-[#5f6b7e] dark:text-slate-400">Chưa có lượt thi</span> : <>{st.attemptCount} lượt · <b className={st.correctPercent !== null && st.correctPercent < 50 ? 'text-[#BE123C] dark:text-rose-300' : 'text-[#0E7A5F] dark:text-emerald-300'}>{st.correctPercent}%</b> đúng</>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-[#EBF2F5] dark:border-white/10 px-3.5 py-2">
        <button type="button" className={`${btnGhost} !py-1`} aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>{expanded ? 'Thu gọn' : 'Xem chi tiết'}</button>
        <button type="button" className={`${btnGhost} !py-1`} onClick={onEdit}>Sửa</button>
        <button type="button" className={`${btnGhost} !py-1`} onClick={onHistory}>Lịch sử</button>
      </div>
      {expanded && (
        <div id={panelId} className="border-t border-[#EBF2F5] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0E151F] p-3.5 grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
          <QuestionDetail qn={qn} onEdit={onEdit} onHistory={onHistory} onArchive={onArchive} onWorkflow={onWorkflow} />
          <QuestionBankAnalysisPanel question={qn} />
        </div>
      )}
    </li>
  )
}

function QuestionDetail({ qn, onEdit, onHistory, onArchive, onWorkflow }: {
  qn: BankQuestion
  onEdit: () => void
  onHistory: () => void
  onArchive: () => void
  onWorkflow: (action: string, note?: string) => Promise<void>
}) {
  const [busy, setBusy] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const chapter = chapterName(qn)

  const run = async (action: string, note?: string) => {
    setBusy(action)
    try { await onWorkflow(action, note); setRejecting(false); setReason('') } finally { setBusy('') }
  }
  const wf = (action: string, label: string, cls: string) => (
    <button type="button" className={`${cls} !py-1.5 inline-flex items-center gap-1.5`} disabled={!!busy} onClick={() => void run(action)}>
      {busy === action && <Spinner size={12} />}{label}
    </button>
  )

  const meta: [string, string | null | undefined][] = [
    ['Chương', chapter], ['Chủ đề', [qn.category?.name, qn.topic].filter(Boolean).join(' · ')],
    ['Mục tiêu kiến thức', qn.learningObjective],
    ['Mức Bloom', qn.bloomLevel ? BLOOM_LABEL[qn.bloomLevel as keyof typeof BLOOM_LABEL] || String(qn.bloomLevel) : ''],
    ['Tác giả', qn.authorName], ['Phiên bản', qn.version ? `v${qn.version}` : ''],
  ]

  return (
    <div className="space-y-3 min-w-0">
      <h4 className="text-xs font-bold uppercase tracking-wide text-[#17325C] dark:text-slate-200">Chi tiết câu hỏi</h4>
      <p className="text-sm text-[#1B2124] dark:text-white break-words whitespace-pre-wrap">{qn.prompt}</p>

      {qn.options && qn.options.length > 0 && (
        <ul className="space-y-1.5">
          {qn.options.map((o, i) => (
            <li
              key={i}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs break-words min-w-0 ${o.isCorrect ? 'border-[#0E7A5F] bg-emerald-50 dark:bg-emerald-500/10 font-semibold text-[#0E7A5F] dark:text-emerald-300' : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] text-[#1B2124] dark:text-slate-200'}`}
            >
              <span className="font-bold shrink-0">{String.fromCharCode(65 + i)}.</span>
              <span className="min-w-0">{o.content}{o.isCorrect && <span className="ml-1.5 text-[11px]">(Đáp án đúng)</span>}</span>
            </li>
          ))}
        </ul>
      )}
      {qn.answerKey && (
        <p className="rounded-lg border border-[#0E7A5F] bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-1.5 text-xs text-[#0E7A5F] dark:text-emerald-300 break-words"><b>Đáp án chuẩn:</b> {qn.answerKey}</p>
      )}
      {qn.rubricGuide && (
        <p className="rounded-lg border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] px-2.5 py-1.5 text-xs text-[#1B2124] dark:text-slate-200 break-words whitespace-pre-wrap"><b>Hướng dẫn chấm / Rubric:</b> {qn.rubricGuide}</p>
      )}
      {qn.explanation && (
        <p className="text-xs text-[#4D595E] dark:text-slate-300 break-words whitespace-pre-wrap"><b>Giải thích:</b> {qn.explanation}</p>
      )}
      {qn.reviewNote && (
        <p className="text-xs text-[#B45309] dark:text-amber-300 break-words"><b>Ghi chú duyệt:</b> {qn.reviewNote}</p>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {meta.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex gap-1.5 min-w-0"><dt className="shrink-0 text-[#5f6b7e] dark:text-slate-400">{k}:</dt><dd className="min-w-0 break-words font-semibold text-[#1B2124] dark:text-white">{v}</dd></div>
        ))}
      </dl>

      <div className="space-y-2 pt-1 border-t border-[#E4EAF2] dark:border-white/10">
        <div className="flex flex-wrap gap-2 pt-2">
          {qn.status === 'DRAFT' && <>
            {wf('SUBMIT_REVIEW', 'Gửi duyệt', btnPrimary)}
            {wf('PUBLISH', 'Công bố', btnSuccess)}
            <button type="button" className={`${btnGhost} !py-1.5`} onClick={onEdit}>Sửa</button>
            <button type="button" className={`${btnDanger} !py-1.5`} onClick={onArchive}>Lưu trữ</button>
          </>}
          {qn.status === 'IN_REVIEW' && <>
            {wf('APPROVE', 'Duyệt', btnPrimary)}
            <button type="button" className={`${btnDanger} !py-1.5`} onClick={() => setRejecting((v) => !v)} aria-expanded={rejecting}>Trả về nháp</button>
            {wf('PUBLISH', 'Công bố', btnSuccess)}
          </>}
          {qn.status === 'APPROVED' && <>
            {wf('PUBLISH', 'Công bố', btnSuccess)}
            <button type="button" className={`${btnGhost} !py-1.5`} onClick={onEdit}>Sửa</button>
            <button type="button" className={`${btnDanger} !py-1.5`} onClick={onArchive}>Lưu trữ</button>
          </>}
          {qn.status === 'PUBLISHED' && <>
            <button type="button" className={`${btnGhost} !py-1.5`} onClick={onEdit}>Sửa (tạo phiên bản mới)</button>
            <button type="button" className={`${btnGhost} !py-1.5`} onClick={onHistory}>Lịch sử phiên bản</button>
            <button type="button" className={`${btnDanger} !py-1.5`} onClick={onArchive}>Lưu trữ</button>
          </>}
          {qn.status === 'ARCHIVED' && wf('RESTORE', 'Khôi phục', btnSuccess)}
        </div>
        {rejecting && (
          <div className="space-y-2">
            <textarea rows={2} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do trả về nháp (bắt buộc)…" aria-label="Lý do trả về nháp" />
            <button type="button" className={`${btnDanger} !py-1.5 inline-flex items-center gap-1.5`} disabled={!reason.trim() || !!busy} onClick={() => void run('REJECT', reason.trim())}>
              {busy === 'REJECT' && <Spinner size={12} />}Xác nhận trả về nháp
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
