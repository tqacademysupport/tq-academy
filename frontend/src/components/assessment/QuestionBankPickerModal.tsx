'use client'

import { useEffect, useMemo, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'

interface BankQuestionLite {
  id: string
  prompt: string
  questionType?: string
  type?: string
  difficulty?: string
  points?: number
  category?: { name: string } | null
}

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Một đáp án',
  MULTI_CHOICE: 'Nhiều đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  SHORT_ANSWER: 'Điền khuyết',
  ESSAY: 'Tự luận',
  PRACTICAL: 'Thực hành',
}
const DIFFICULTY_LABEL: Record<string, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Khó' }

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
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [picked, setPicked] = useState<Record<string, string>>({}) // questionId -> points
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saving, onClose])

  const shown = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return items.filter((it) => {
      const t = it.questionType || it.type || ''
      if (type && t !== type) return false
      if (difficulty && it.difficulty !== difficulty) return false
      if (kw && !it.prompt.toLowerCase().includes(kw)) return false
      return true
    })
  }, [items, q, type, difficulty])

  const pickedIds = Object.keys(picked)
  const totalPoints = pickedIds.reduce((s, id) => s + (Number(picked[id]) || 0), 0)

  const toggleOne = (it: BankQuestionLite) =>
    setPicked((p) => {
      const next = { ...p }
      if (it.id in next) delete next[it.id]
      else next[it.id] = String(it.points ?? 1)
      return next
    })

  const save = async () => {
    if (saving || pickedIds.length === 0) return
    for (const id of pickedIds) {
      const v = Number(picked[id])
      if (!Number.isFinite(v) || v <= 0) return setSaveError('Điểm mỗi câu phải lớn hơn 0.')
    }
    setSaving(true)
    setSaveError('')
    try {
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}/bank-questions`, {
        method: 'PUT',
        json: { questions: pickedIds.map((questionId) => ({ questionId, points: Number(picked[questionId]) })) },
      })
      await onSaved()
      onClose()
    } catch (err) {
      setSaveError((err as LmsApiError).message || 'Không lưu được câu hỏi vào đề.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Chọn câu hỏi từ ngân hàng">
      <div className="fixed inset-0" onClick={() => !saving && onClose()} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] bg-white shadow-2xl dark:border-white/15 dark:bg-[#111822]">
        <header className="flex items-start justify-between gap-3 border-b border-[#E4EAF2] px-5 py-4 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A54C2] dark:text-[#8EC5FF]">Chọn từ ngân hàng câu hỏi</p>
            <h2 className="break-words text-base font-bold text-[#182033] dark:text-white">{exam.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4EAF2] text-[#5f6b7e] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] dark:border-white/15 dark:text-slate-300">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </header>

        <div className="grid grid-cols-1 gap-2 border-b border-[#E4EAF2] px-5 py-3 dark:border-white/10 sm:grid-cols-[1fr_150px_150px]">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo từ khóa…" aria-label="Tìm câu hỏi" className={inputCls} />
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Lọc theo dạng câu hỏi" className={inputCls}>
            <option value="">Mọi dạng</option>
            {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Lọc theo độ khó" className={inputCls}>
            <option value="">Mọi độ khó</option>
            {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        <div className="min-h-[200px] flex-1 overflow-y-auto px-5 py-3">
          {loading ? (
            <SkeletonBlock rows={4} className="h-14" />
          ) : error ? (
            <ApiErrorBlock error={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : items.length === 0 ? (
            <EmptyBlock icon="quiz" title="Ngân hàng chưa có câu hỏi đã công bố (0)" hint="Soạn và công bố câu hỏi ở tab Ngân hàng câu hỏi trước." />
          ) : shown.length === 0 ? (
            <EmptyBlock icon="search" title="Không có câu nào khớp bộ lọc (0)" hint="Thử bỏ bớt từ khóa hoặc bộ lọc." />
          ) : (
            <ul className="space-y-2">
              {shown.map((it) => {
                const checked = it.id in picked
                const t = it.questionType || it.type || ''
                return (
                  <li
                    key={it.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 transition-colors duration-200 ${
                      checked ? 'border-[#0A54C2]/50 bg-[#EAF3FD] dark:bg-[#143560]/40' : 'border-[#E4EAF2] dark:border-white/10'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(it)}
                      aria-label={`Chọn câu: ${it.prompt.slice(0, 60)}`}
                      className="mt-1 size-4 shrink-0 accent-[#0A54C2]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-xs font-semibold text-[#182033] dark:text-white">{it.prompt}</p>
                      <p className="mt-0.5 text-[11px] text-[#5f6b7e] dark:text-slate-400">
                        {TYPE_LABEL[t] || t || 'Câu hỏi'}
                        {it.difficulty ? ` · ${DIFFICULTY_LABEL[it.difficulty] || it.difficulty}` : ''}
                        {it.category?.name ? ` · ${it.category.name}` : ''}
                      </p>
                    </div>
                    {checked && (
                      <label className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-300">
                        <input
                          type="number"
                          min="0.25"
                          step="0.25"
                          value={picked[it.id]}
                          onChange={(e) => setPicked((p) => ({ ...p, [it.id]: e.target.value }))}
                          aria-label="Điểm câu hỏi"
                          className={`${inputCls} w-20 tabular-nums`}
                        />
                        đ
                      </label>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <footer className="space-y-2 border-t border-[#E4EAF2] px-5 py-3 dark:border-white/10">
          {saveError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">{saveError}</div>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tabular-nums text-[#5f6b7e] dark:text-slate-300">
              Đã chọn {pickedIds.length} câu · tổng {Math.round(totalPoints * 100) / 100} điểm
            </span>
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={onClose} disabled={saving}>Hủy</button>
              <button type="button" className={btnPrimary} disabled={saving || pickedIds.length === 0} onClick={() => void save()}>
                {saving ? 'Đang lưu...' : 'Lưu vào đề'}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
