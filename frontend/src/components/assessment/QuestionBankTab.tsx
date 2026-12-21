'use client'

import TeacherAiDraftButton, { type AiQuestionDraft } from '@/components/ai/TeacherAiDraftButton'
import { useCallback, useEffect, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'

export type QuestionType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY' | 'PRACTICAL'

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'Một đáp án',
  MULTI_CHOICE: 'Nhiều đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  SHORT_ANSWER: 'Điền khuyết',
  ESSAY: 'Tự luận',
  PRACTICAL: 'Thực hành',
}
const DIFFICULTY_LABEL: Record<string, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Khó' }

interface BankOption { content: string; isCorrect: boolean }
interface BankQuestion {
  id: string
  courseId: string
  categoryId?: string | null
  category?: { id: string; name: string } | null
  questionType: QuestionType
  difficulty: string
  prompt: string
  points: number
  options?: BankOption[]
  answerKey?: string | null
  rubricGuide?: string | null
  explanation?: string | null
  status: string
}
interface Category { id: string; name: string; courseId?: string | null }
interface CourseLite { id: string; title: string }
interface ImportErrorRow { row?: number; index?: number; message?: string; error?: string }

interface Props { courses: CourseLite[] }

const defaultTrueFalse = (): BankOption[] => [
  { content: 'Đúng', isCorrect: true },
  { content: 'Sai', isCorrect: false },
]

export default function QuestionBankTab({ courses }: Props) {
  const [filters, setFilters] = useState({ courseId: '', categoryId: '', difficulty: '', questionType: '', status: '', q: '' })
  const [items, setItems] = useState<BankQuestion[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [notice, setNotice] = useState('')

  const [editing, setEditing] = useState<BankQuestion | 'new' | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v) })
      const payload = await lmsFetch(`/api/admin/question-bank?${params.toString()}`)
      setItems(asList<BankQuestion>(payload))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được ngân hàng câu hỏi.' })
    } finally {
      setLoading(false)
    }
  }, [filters])

  const loadCategories = useCallback(async () => {
    try {
      setCategories(asList<Category>(await lmsFetch('/api/admin/question-categories')))
    } catch { setCategories([]) }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => void load(), filters.q ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, filters.q])
  useEffect(() => { void loadCategories() }, [loadCategories])

  const setFilter = (k: keyof typeof filters, v: string) => setFilters((f) => ({ ...f, [k]: v }))

  const archive = async (qn: BankQuestion) => {
    if (!window.confirm('Lưu trữ câu hỏi này? Đề đã công bố vẫn giữ nguyên bản chụp cũ.')) return
    try {
      await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(qn.id)}/archive`, { method: 'PATCH', json: {} })
      setNotice('Đã lưu trữ câu hỏi.')
      await load()
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không lưu trữ được câu hỏi.' })
    }
  }

  const filterBase = 'rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-[#1B2124] dark:text-white min-w-0'

  return (
    <section className="space-y-4 min-w-0" aria-label="Ngân hàng câu hỏi">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1B2124] dark:text-white">Ngân hàng câu hỏi</h2>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400">Soạn một lần, dùng cho nhiều đề; rút ngẫu nhiên khi tạo đề.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={() => setImportOpen(true)}>Nhập hàng loạt JSON</button>
          <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>+ Thêm câu hỏi</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2" role="search" aria-label="Bộ lọc câu hỏi">
        <input className={`${filterBase} col-span-2 md:col-span-1`} placeholder="Tìm nội dung…" value={filters.q} onChange={(e) => setFilter('q', e.target.value)} aria-label="Tìm kiếm" />
        <select className={filterBase} value={filters.courseId} onChange={(e) => setFilter('courseId', e.target.value)} aria-label="Khóa học">
          <option value="">Mọi khóa học</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select className={filterBase} value={filters.categoryId} onChange={(e) => setFilter('categoryId', e.target.value)} aria-label="Chủ đề">
          <option value="">Mọi chủ đề</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className={filterBase} value={filters.difficulty} onChange={(e) => setFilter('difficulty', e.target.value)} aria-label="Độ khó">
          <option value="">Mọi độ khó</option>
          {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={filterBase} value={filters.questionType} onChange={(e) => setFilter('questionType', e.target.value)} aria-label="Loại câu hỏi">
          <option value="">Mọi loại</option>
          {Object.entries(QUESTION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={filterBase} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Trạng thái">
          <option value="">Đang dùng (mặc định)</option>
          <option value="PUBLISHED">Đã công bố</option>
          <option value="DRAFT">Bản nháp</option>
          <option value="ARCHIVED">Đã lưu trữ</option>
          <option value="ALL">Tất cả trạng thái</option>
        </select>
      </div>

      {notice && <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-[#146B34] dark:text-emerald-200">{notice}</div>}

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
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400 tabular-nums">{items.length} câu hỏi</p>
          <ul className="space-y-2">
            {items.map((qn) => (
              <li key={qn.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-3.5 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm font-semibold text-[#1B2124] dark:text-white break-words line-clamp-2">{qn.prompt}</p>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-md bg-[#EEF2FF] dark:bg-indigo-950/50 px-2 py-0.5 text-[#4338CA] dark:text-indigo-300">{QUESTION_TYPE_LABEL[qn.questionType] || qn.questionType}</span>
                    <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5 text-[#4D595E] dark:text-slate-300">{DIFFICULTY_LABEL[qn.difficulty] || qn.difficulty}</span>
                    {qn.category?.name && <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5 text-[#4D595E] dark:text-slate-300">{qn.category.name}</span>}
                    <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5 tabular-nums text-[#4D595E] dark:text-slate-300">{qn.points} điểm</span>
                    {qn.status === 'ARCHIVED' && <span className="rounded-md bg-slate-200 dark:bg-white/10 px-2 py-0.5 text-slate-700 dark:text-slate-300">Đã lưu trữ</span>}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" className={btnGhost} onClick={() => setEditing(qn)}>Sửa</button>
                  {qn.status !== 'ARCHIVED' && (
                    <button type="button" className="rounded-xl border border-rose-300 dark:border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300" onClick={() => void archive(qn)}>Lưu trữ</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && (
        <QuestionForm
          question={editing === 'new' ? null : editing}
          courses={courses}
          categories={categories}
          defaultCourseId={filters.courseId}
          onCategoryCreated={loadCategories}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); setNotice('Đã lưu câu hỏi.'); await load() }}
        />
      )}
      {importOpen && (
        <ImportDialog
          courses={courses}
          defaultCourseId={filters.courseId}
          onClose={() => setImportOpen(false)}
          onDone={async (n) => { setNotice(`Đã nhập ${n} câu hỏi.`); await load() }}
        />
      )}
    </section>
  )
}

function QuestionForm({
  question, courses, categories, defaultCourseId, onCategoryCreated, onClose, onSaved,
}: {
  question: BankQuestion | null
  courses: CourseLite[]
  categories: Category[]
  defaultCourseId: string
  onCategoryCreated: () => Promise<void>
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [courseId, setCourseId] = useState(question?.courseId || defaultCourseId || courses[0]?.id || '')
  const [categoryId, setCategoryId] = useState(question?.categoryId || '')
  const [questionType, setQuestionType] = useState<QuestionType>(question?.questionType || 'SINGLE_CHOICE')
  const [difficulty, setDifficulty] = useState(question?.difficulty || 'MEDIUM')
  const [prompt, setPrompt] = useState(question?.prompt || '')
  const [points, setPoints] = useState(String(question?.points ?? 1))
  const [explanation, setExplanation] = useState(question?.explanation || '')
  const [answerKey, setAnswerKey] = useState(question?.answerKey || '')
  const [rubricGuide, setRubricGuide] = useState(question?.rubricGuide || '')
  const [options, setOptions] = useState<BankOption[]>(
    question?.options?.length
      ? question.options
      : [{ content: '', isCorrect: true }, { content: '', isCorrect: false }, { content: '', isCorrect: false }, { content: '', isCorrect: false }],
  )
  const [newCategory, setNewCategory] = useState('')
  const [aiDrafted, setAiDrafted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const changeType = (t: QuestionType) => {
    setQuestionType(t)
    if (t === 'TRUE_FALSE') setOptions(defaultTrueFalse())
    else if ((t === 'SINGLE_CHOICE' || t === 'MULTI_CHOICE') && options.length < 2) {
      setOptions([{ content: '', isCorrect: true }, { content: '', isCorrect: false }])
    } else if (t === 'SINGLE_CHOICE') {
      setOptions((o) => { let found = false; return o.map((x) => { const keep = x.isCorrect && !found; if (keep) found = true; return { ...x, isCorrect: keep } }) })
    }
  }

  const setCorrect = (idx: number) => {
    if (questionType === 'MULTI_CHOICE') setOptions((o) => o.map((x, i) => (i === idx ? { ...x, isCorrect: !x.isCorrect } : x)))
    else setOptions((o) => o.map((x, i) => ({ ...x, isCorrect: i === idx })))
  }

  const addCategory = async () => {
    const name = newCategory.trim()
    if (!name) return
    try {
      const created = await lmsFetch<{ category?: Category; id?: string }>('/api/admin/question-categories', { method: 'POST', json: { name, courseId: courseId || null } })
      await onCategoryCreated()
      const newId = created?.category?.id ?? created?.id
      if (newId) setCategoryId(newId)
      setNewCategory('')
    } catch (err) {
      setError((err as LmsApiError).message || 'Không tạo được chủ đề.')
    }
  }

  const applyAiDraft = (d: AiQuestionDraft) => {
    const t = (d.questionType as QuestionType) || 'SINGLE_CHOICE'
    setQuestionType(t)
    if (d.difficulty) setDifficulty(d.difficulty as typeof difficulty)
    setPrompt(d.prompt || '')
    if (d.points) setPoints(String(d.points))
    setExplanation(d.explanation || '')
    setAnswerKey(d.answerKey || '')
    setRubricGuide(d.rubricGuide || '')
    if (d.options && d.options.length > 0) setOptions(d.options.map((o) => ({ content: o.content, isCorrect: !!o.isCorrect })))
    else if (t === 'TRUE_FALSE') setOptions(defaultTrueFalse())
    setAiDrafted(true)
  }

  const choiceType = questionType === 'SINGLE_CHOICE' || questionType === 'MULTI_CHOICE' || questionType === 'TRUE_FALSE'
  const manualType = questionType === 'ESSAY' || questionType === 'PRACTICAL'

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setError('')
    if (!courseId) return setError('Hãy chọn khóa học.')
    if (!prompt.trim()) return setError('Hãy nhập nội dung câu hỏi.')
    const cleaned = options.filter((o) => o.content.trim())
    if (choiceType) {
      if (cleaned.length < 2) return setError('Cần ít nhất 2 lựa chọn.')
      if (!cleaned.some((o) => o.isCorrect)) return setError('Hãy đánh dấu ít nhất một đáp án đúng.')
    }
    if (questionType === 'SHORT_ANSWER' && !answerKey.trim()) return setError('Điền khuyết cần có đáp án chuẩn (answerKey).')
    setSaving(true)
    try {
      const body = {
        courseId,
        categoryId: categoryId || null,
        questionType,
        difficulty,
        prompt: prompt.trim(),
        points: Number(points) || 1,
        explanation: explanation.trim() || null,
        ...(aiDrafted ? { source: 'AI_DRAFT' } : {}),
        ...(choiceType ? { options: cleaned.map((o) => ({ content: o.content.trim(), isCorrect: o.isCorrect })) } : {}),
        ...(questionType === 'SHORT_ANSWER' ? { answerKey: answerKey.trim() } : {}),
        ...(manualType ? { rubricGuide: rubricGuide.trim() || null } : {}),
      }
      if (question) await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(question.id)}`, { method: 'PUT', json: body })
      else await lmsFetch('/api/admin/question-bank', { method: 'POST', json: body })
      await onSaved()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được câu hỏi.')
    } finally {
      setSaving(false)
    }
  }

  const lbl = 'block text-xs font-semibold text-[#1B2124] dark:text-slate-200'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Soạn câu hỏi">
      <div className="fixed inset-0" onClick={() => !saving && onClose()} aria-hidden="true" />
      <form onSubmit={save} className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
        <h3 className="text-base font-bold text-[#1B2124] dark:text-white">{question ? 'Sửa câu hỏi' : 'Thêm câu hỏi mới'}</h3>
        {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lbl}>Khóa học *
            <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className={lbl}>Loại câu hỏi
            <select className={`${inputCls} mt-1`} value={questionType} onChange={(e) => changeType(e.target.value as QuestionType)}>
              {Object.entries(QUESTION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={lbl}>Chủ đề
            <select className={`${inputCls} mt-1`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Chưa phân loại</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={lbl}>Độ khó
              <select className={`${inputCls} mt-1`} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className={lbl}>Điểm
              <input type="number" min="0.25" step="0.25" className={`${inputCls} mt-1 tabular-nums`} value={points} onChange={(e) => setPoints(e.target.value)} />
            </label>
          </div>
        </div>
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Tạo chủ đề mới…" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="Tên chủ đề mới" />
          <button type="button" className={btnGhost} onClick={() => void addCategory()}>Thêm</button>
        </div>

        {courseId && (
          <div className="flex flex-wrap items-center gap-2">
            <TeacherAiDraftButton mode="QUESTIONS" courseId={courseId} onApply={applyAiDraft} />
            {aiDrafted && <span className="text-[11px] font-semibold text-[#4338CA] dark:text-indigo-300">Nội dung từ bản nháp AI — hãy kiểm tra trước khi lưu</span>}
          </div>
        )}

        <label className={lbl}>Nội dung câu hỏi *
          <textarea rows={3} className={`${inputCls} mt-1`} value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
        </label>

        {choiceType && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
              Lựa chọn ({questionType === 'MULTI_CHOICE' ? 'chọn nhiều đáp án đúng' : 'chọn 1 đáp án đúng'})
            </legend>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type={questionType === 'MULTI_CHOICE' ? 'checkbox' : 'radio'}
                  name="bank-correct"
                  checked={opt.isCorrect}
                  onChange={() => setCorrect(idx)}
                  aria-label={`Đáp án ${String.fromCharCode(65 + idx)} đúng`}
                />
                <input
                  className={inputCls}
                  value={opt.content}
                  readOnly={questionType === 'TRUE_FALSE'}
                  onChange={(e) => setOptions((o) => o.map((x, i) => (i === idx ? { ...x, content: e.target.value } : x)))}
                  placeholder={`Đáp án ${String.fromCharCode(65 + idx)}`}
                />
                {questionType !== 'TRUE_FALSE' && options.length > 2 && (
                  <button type="button" aria-label="Xóa lựa chọn" className="h-8 w-8 shrink-0 rounded-lg border border-[#DBE6EB] dark:border-white/15" onClick={() => setOptions((o) => o.filter((_, i) => i !== idx))}>
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>
            ))}
            {questionType !== 'TRUE_FALSE' && options.length < 8 && (
              <button type="button" className="text-xs font-bold text-[#0A54C2] dark:text-sky-300" onClick={() => setOptions((o) => [...o, { content: '', isCorrect: false }])}>+ Thêm lựa chọn</button>
            )}
          </fieldset>
        )}

        {questionType === 'SHORT_ANSWER' && (
          <label className={lbl}>Đáp án chuẩn (answerKey) *
            <input className={`${inputCls} mt-1`} value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} />
            <span className="mt-1 block text-[11px] font-normal text-[#5f6b7e] dark:text-slate-400">So khớp không phân biệt hoa thường và khoảng trắng.</span>
          </label>
        )}

        {manualType && (
          <label className={lbl}>Hướng dẫn chấm / Rubric (rubricGuide)
            <textarea rows={3} className={`${inputCls} mt-1`} value={rubricGuide} onChange={(e) => setRubricGuide(e.target.value)} placeholder="Ý chính cần có, thang điểm gợi ý…" />
            <span className="mt-1 block text-[11px] font-normal text-[#B45309] dark:text-amber-300">Câu này cần giảng viên chấm thủ công sau khi học viên nộp.</span>
          </label>
        )}

        <label className={lbl}>Lời giải thích (hiện sau khi công bố)
          <textarea rows={2} className={`${inputCls} mt-1`} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Hủy</button>
          <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu...' : 'Lưu câu hỏi'}</button>
        </div>
      </form>
    </div>
  )
}

function ImportDialog({
  courses, defaultCourseId, onClose, onDone,
}: { courses: CourseLite[]; defaultCourseId: string; onClose: () => void; onDone: (created: number) => Promise<void> }) {
  const [courseId, setCourseId] = useState(defaultCourseId || courses[0]?.id || '')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rowErrors, setRowErrors] = useState<ImportErrorRow[]>([])
  const [created, setCreated] = useState<number | null>(null)

  const sample = JSON.stringify([
    { questionType: 'SINGLE_CHOICE', prompt: 'HTTP là viết tắt của?', difficulty: 'EASY', points: 1, options: [{ content: 'HyperText Transfer Protocol', isCorrect: true }, { content: 'High Transfer Text Protocol', isCorrect: false }] },
    { questionType: 'SHORT_ANSWER', prompt: 'Cổng mặc định của HTTPS?', answerKey: '443' },
  ], null, 2)

  const run = async () => {
    setError('')
    setRowErrors([])
    setCreated(null)
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { return setError('JSON không hợp lệ. Hãy kiểm tra dấu ngoặc và dấu phẩy.') }
    const questions = Array.isArray(parsed) ? parsed : (parsed as any)?.questions
    if (!Array.isArray(questions) || questions.length === 0) return setError('Cần một mảng câu hỏi (không rỗng).')
    if (!courseId) return setError('Hãy chọn khóa học.')
    setBusy(true)
    try {
      const res = await lmsFetch<any>('/api/admin/question-bank/import', { method: 'POST', json: { courseId, questions } })
      const errs: ImportErrorRow[] = res?.errors ?? []
      setRowErrors(errs)
      const n = Number(res?.importedCount ?? res?.created ?? res?.imported ?? (errs.length ? 0 : questions.length))
      setCreated(n)
      if (n > 0) await onDone(n)
    } catch (err) {
      const e = err as LmsApiError
      const errs = (e.details as any)?.errors
      if (Array.isArray(errs)) setRowErrors(errs)
      setError(e.message || 'Không nhập được câu hỏi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Nhập hàng loạt JSON">
      <div className="fixed inset-0" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
        <h3 className="text-base font-bold text-[#1B2124] dark:text-white">Nhập hàng loạt JSON</h3>
        <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200">Khóa học nhận câu hỏi
          <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <textarea rows={10} className={`${inputCls} font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder={sample} aria-label="Nội dung JSON" spellCheck={false} />
        <button type="button" className="text-xs font-bold text-[#0A54C2] dark:text-sky-300" onClick={() => setText(sample)}>Dùng JSON mẫu</button>

        {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
        {created !== null && !error && <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-[#146B34] dark:text-emerald-200 tabular-nums">Đã nhập {created} câu hỏi.</div>}
        {rowErrors.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200 tabular-nums">{rowErrors.length} dòng lỗi:</p>
            <ul className="max-h-48 overflow-y-auto space-y-1 text-xs text-amber-900 dark:text-amber-200">
              {rowErrors.map((r, i) => (
                <li key={i} className="tabular-nums">
                  <span className="font-bold">Dòng {r.row ?? (r.index !== undefined ? r.index + 1 : i + 1)}:</span> {r.message || r.error}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Đóng</button>
          <button type="button" disabled={busy || !text.trim()} className={btnPrimary} onClick={() => void run()}>{busy ? 'Đang nhập...' : 'Nhập câu hỏi'}</button>
        </div>
      </div>
    </div>
  )
}
