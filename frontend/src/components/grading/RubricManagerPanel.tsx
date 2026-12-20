'use client'

import { useCallback, useEffect, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'

export interface RubricLevel { label: string; points: number; description?: string }
export interface RubricCriterion {
  id?: string
  title: string
  description: string
  maxPoints: number
  weight: number
  orderNo?: number
  levels: RubricLevel[]
}
export interface RubricItem {
  id: string
  title: string
  description?: string | null
  courseId?: string | null
  isArchived?: boolean
  criteria: RubricCriterion[]
  _count?: { assignments: number }
}

interface Props {
  courseId?: string
  courseTitle?: string
}

const normalizeLevels = (raw: unknown): RubricLevel[] => {
  if (Array.isArray(raw)) return raw as RubricLevel[]
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  }
  return []
}

const emptyCriterion = (): RubricCriterion => ({
  title: '', description: '', maxPoints: 10, weight: 1, levels: [],
})

export default function RubricManagerPanel({ courseId, courseTitle }: Props) {
  const [items, setItems] = useState<RubricItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)

  const [editing, setEditing] = useState<RubricItem | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [criteria, setCriteria] = useState<RubricCriterion[]>([emptyCriterion()])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [inUse, setInUse] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''
      const payload = await lmsFetch(`/api/admin/rubrics${qs}`)
      setItems(asList<RubricItem>(payload))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được thư viện Rubric.' })
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => { void load() }, [load])

  const openForm = (rubric: RubricItem | 'new', clone = false) => {
    setFormError('')
    setInUse(false)
    if (rubric === 'new') {
      setTitle(''); setDescription(''); setCriteria([emptyCriterion()]); setEditing('new')
      return
    }
    setTitle(clone ? `${rubric.title} (bản sao)` : rubric.title)
    setDescription(rubric.description || '')
    setCriteria(
      rubric.criteria.length
        ? rubric.criteria.map((c) => ({ ...c, id: clone ? undefined : c.id, levels: normalizeLevels(c.levels) }))
        : [emptyCriterion()],
    )
    setEditing(clone ? 'new' : rubric)
  }

  const totalMax = criteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0)

  const updateCriterion = (idx: number, patch: Partial<RubricCriterion>) =>
    setCriteria((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))

  const moveCriterion = (idx: number, dir: -1 | 1) =>
    setCriteria((prev) => {
      const next = [...prev]
      const target = idx + dir
      if (target < 0 || target >= next.length) return prev
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setFormError('')
    setInUse(false)
    if (!title.trim()) return setFormError('Vui lòng nhập tên Rubric.')
    if (criteria.some((c) => !c.title.trim())) return setFormError('Mỗi tiêu chí cần có tên.')
    if (totalMax <= 0) return setFormError('Tổng điểm tối đa của các tiêu chí phải lớn hơn 0.')
    setSaving(true)
    try {
      const body = {
        title: title.trim(),
        description: description.trim(),
        courseId: courseId || null,
        criteria: criteria.map((c, i) => ({
          ...(c.id ? { id: c.id } : {}),
          title: c.title.trim(),
          description: c.description.trim(),
          maxPoints: Number(c.maxPoints) || 0,
          weight: Number(c.weight) || 1,
          orderNo: i + 1,
          levels: c.levels,
        })),
      }
      if (editing && editing !== 'new') {
        await lmsFetch(`/api/admin/rubrics/${encodeURIComponent(editing.id)}`, { method: 'PUT', json: body })
      } else {
        await lmsFetch('/api/admin/rubrics', { method: 'POST', json: body })
      }
      setEditing(null)
      setNotice('Đã lưu Rubric.')
      await load()
    } catch (err) {
      const e2 = err as LmsApiError
      if (e2.status === 409 || e2.code === 'RUBRIC_IN_USE') setInUse(true)
      else setFormError(e2.message || 'Không lưu được Rubric.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (rubric: RubricItem) => {
    const used = rubric._count?.assignments ?? 0
    const ok = window.confirm(
      used > 0
        ? `Rubric "${rubric.title}" đang gắn với ${used} bài tập. Hệ thống sẽ lưu trữ thay vì xóa. Tiếp tục?`
        : `Xóa Rubric "${rubric.title}"?`,
    )
    if (!ok) return
    setNotice('')
    try {
      await lmsFetch(`/api/admin/rubrics/${encodeURIComponent(rubric.id)}`, { method: 'DELETE' })
      setNotice(used > 0 ? 'Rubric đã được lưu trữ.' : 'Đã xóa Rubric.')
      await load()
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không xóa được Rubric.' })
    }
  }

  return (
    <section className="space-y-4 min-w-0" aria-label="Thư viện Rubric">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#1B2124] dark:text-white">Thư viện Rubric</h2>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400">
            {courseTitle ? `Khóa: ${courseTitle}. ` : ''}Rubric dùng chung để chấm bài theo từng tiêu chí.
          </p>
        </div>
        <button type="button" onClick={() => openForm('new')} className={btnPrimary}>
          <span className="material-symbols-outlined text-[16px] align-middle mr-1" aria-hidden="true">add</span>
          Tạo Rubric
        </button>
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-[#146B34] dark:text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <SkeletonBlock rows={3} />
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyBlock
          icon="rule"
          title="Chưa có Rubric nào"
          hint="Tạo Rubric đầu tiên để chấm bài tập theo tiêu chí rõ ràng."
          action={<button type="button" onClick={() => openForm('new')} className={btnPrimary}>Tạo Rubric</button>}
        />
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {items.map((r) => {
            const total = r.criteria.reduce((s, c) => s + (Number(c.maxPoints) || 0), 0)
            const used = r._count?.assignments ?? 0
            return (
              <li key={r.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#1B2124] dark:text-white break-words">{r.title}</h3>
                    {r.description && <p className="text-xs text-[#5f6b7e] dark:text-slate-400 break-words">{r.description}</p>}
                  </div>
                  {r.isArchived && (
                    <span className="shrink-0 rounded-full bg-slate-200 dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Đã lưu trữ
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#4D595E] dark:text-slate-300 tabular-nums">
                  <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5">{r.criteria.length} tiêu chí</span>
                  <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5">Tổng {total} điểm</span>
                  <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5">{used} bài tập đang dùng</span>
                </div>
                <ol className="space-y-1 text-xs text-[#4D595E] dark:text-slate-300">
                  {r.criteria.slice(0, 4).map((c, i) => (
                    <li key={c.id || i} className="flex justify-between gap-2">
                      <span className="truncate">{i + 1}. {c.title}</span>
                      <span className="shrink-0 tabular-nums font-semibold">{c.maxPoints} đ</span>
                    </li>
                  ))}
                  {r.criteria.length > 4 && <li className="text-[#77878F]">+{r.criteria.length - 4} tiêu chí khác</li>}
                </ol>
                <div className="flex flex-wrap gap-2 pt-1 border-t border-[#EBF2F5] dark:border-white/10">
                  <button type="button" onClick={() => openForm(r)} className={btnGhost}>Sửa</button>
                  <button type="button" onClick={() => openForm(r, true)} className={btnGhost}>Nhân bản</button>
                  <button type="button" onClick={() => void remove(r)} className="rounded-xl border border-rose-300 dark:border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {used > 0 ? 'Lưu trữ' : 'Xóa'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Soạn Rubric">
          <div className="fixed inset-0" onClick={() => !saving && setEditing(null)} aria-hidden="true" />
          <form onSubmit={save} className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#DBE6EB] dark:border-white/10 pb-3">
              <h3 className="text-base font-bold text-[#1B2124] dark:text-white">
                {editing === 'new' ? 'Tạo Rubric mới' : 'Sửa Rubric'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBE6EB] dark:border-white/15">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {inUse && (
              <div role="alert" className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Rubric đang được dùng (RUBRIC_IN_USE)</p>
                <p>
                  Có tiêu chí đã được chấm điểm nên không thể xóa hoặc đổi cấu trúc. Hãy bấm &quot;Nhân bản&quot; ở danh sách để tạo
                  phiên bản mới, rồi gắn phiên bản đó vào bài tập cần dùng.
                </p>
              </div>
            )}
            {formError && (
              <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#1B2124] dark:text-slate-200" htmlFor="rb-title">Tên Rubric *</label>
                <input id="rb-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#1B2124] dark:text-slate-200" htmlFor="rb-desc">Mô tả</label>
                <input id="rb-desc" className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#1B2124] dark:text-white">Tiêu chí chấm</h4>
                <span className="text-xs font-semibold tabular-nums text-[#4D595E] dark:text-slate-300">Tổng: {totalMax} điểm</span>
              </div>
              {criteria.map((c, idx) => (
                <div key={c.id || idx} className="rounded-xl border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#4D595E] dark:text-slate-300 tabular-nums">#{idx + 1}</span>
                    <input
                      className={inputCls}
                      value={c.title}
                      onChange={(e) => updateCriterion(idx, { title: e.target.value })}
                      placeholder="Tên tiêu chí (VD: Nội dung, Trình bày)"
                      aria-label={`Tên tiêu chí ${idx + 1}`}
                    />
                    <button type="button" onClick={() => moveCriterion(idx, -1)} disabled={idx === 0} aria-label="Đưa lên" className="h-8 w-8 shrink-0 rounded-lg border border-[#DBE6EB] dark:border-white/15 disabled:opacity-40">
                      <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                    </button>
                    <button type="button" onClick={() => moveCriterion(idx, 1)} disabled={idx === criteria.length - 1} aria-label="Đưa xuống" className="h-8 w-8 shrink-0 rounded-lg border border-[#DBE6EB] dark:border-white/15 disabled:opacity-40">
                      <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCriteria((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                      disabled={criteria.length <= 1}
                      aria-label="Xóa tiêu chí"
                      className="h-8 w-8 shrink-0 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={c.description}
                    onChange={(e) => updateCriterion(idx, { description: e.target.value })}
                    placeholder="Mô tả tiêu chí"
                    aria-label={`Mô tả tiêu chí ${idx + 1}`}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">
                      Điểm tối đa
                      <input type="number" min="0" step="0.5" className={`${inputCls} tabular-nums mt-1`} value={c.maxPoints} onChange={(e) => updateCriterion(idx, { maxPoints: Number(e.target.value) })} />
                    </label>
                    <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">
                      Trọng số
                      <input type="number" min="0" step="0.1" className={`${inputCls} tabular-nums mt-1`} value={c.weight} onChange={(e) => updateCriterion(idx, { weight: Number(e.target.value) })} />
                    </label>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">Mức đánh giá (tùy chọn)</span>
                      <button type="button" onClick={() => updateCriterion(idx, { levels: [...c.levels, { label: '', points: 0 }] })} className="text-[11px] font-bold text-[#0A54C2] dark:text-sky-300">
                        + Thêm mức
                      </button>
                    </div>
                    {c.levels.map((lv, li) => (
                      <div key={li} className="flex items-center gap-2">
                        <input
                          className={inputCls}
                          value={lv.label}
                          placeholder="Tên mức (VD: Tốt)"
                          aria-label="Tên mức"
                          onChange={(e) => updateCriterion(idx, { levels: c.levels.map((x, i) => (i === li ? { ...x, label: e.target.value } : x)) })}
                        />
                        <input
                          type="number"
                          className={`${inputCls} w-24 tabular-nums`}
                          value={lv.points}
                          aria-label="Điểm của mức"
                          onChange={(e) => updateCriterion(idx, { levels: c.levels.map((x, i) => (i === li ? { ...x, points: Number(e.target.value) } : x)) })}
                        />
                        <button type="button" aria-label="Xóa mức" onClick={() => updateCriterion(idx, { levels: c.levels.filter((_, i) => i !== li) })} className="h-8 w-8 shrink-0 rounded-lg border border-[#DBE6EB] dark:border-white/15">
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setCriteria((prev) => [...prev, emptyCriterion()])} className={btnGhost}>
                + Thêm tiêu chí
              </button>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
              <button type="button" onClick={() => setEditing(null)} className={btnGhost}>Hủy</button>
              <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu...' : 'Lưu Rubric'}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
