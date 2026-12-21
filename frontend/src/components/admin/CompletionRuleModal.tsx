'use client'

import { useCallback, useEffect, useState } from 'react'
import { LmsApiError, asList, lmsFetch } from '@/lib/lmsFetch'
import { ApiErrorBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'

interface ExamOption { id: string; title: string; status?: string }

interface Props {
  courseId: string
  courseTitle: string
  onClose: () => void
}

const optionalNum = (raw: string, max: number): number | null => {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(max, n)
}

export default function CompletionRuleModal({ courseId, courseTitle, onClose }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [saved, setSaved] = useState(false)
  const [exams, setExams] = useState<ExamOption[]>([])
  const [lesson, setLesson] = useState('100')
  const [attendance, setAttendance] = useState('0')
  const [score, setScore] = useState('0')
  const [requiredExamIds, setRequiredExamIds] = useState<string[]>([])
  const [configured, setConfigured] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [ruleRes, examRes] = await Promise.all([
        lmsFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/completion-rule`),
        lmsFetch(`/api/admin/exams?courseId=${encodeURIComponent(courseId)}`).catch(() => []),
      ])
      const rule = ruleRes?.rule ?? ruleRes ?? {}
      const isConf = ruleRes?.configured === true
      setConfigured(isConf)
      setLesson(rule.minLessonPercent != null ? String(rule.minLessonPercent) : '')
      setAttendance(rule.minAttendancePercent != null ? String(rule.minAttendancePercent) : '')
      setScore(rule.minAverageScore != null ? String(rule.minAverageScore) : '')
      setRequiredExamIds(Array.isArray(rule.requiredExamIds) ? rule.requiredExamIds : [])
      setExams(asList<ExamOption>(examRes))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được điều kiện hoàn thành.' })
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => { void load() }, [load])

  const toggleExam = (id: string) =>
    setRequiredExamIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const save = async () => {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const res = await lmsFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/completion-rule`, {
        method: 'PUT',
        json: {
          minLessonPercent: optionalNum(lesson, 100),
          minAttendancePercent: optionalNum(attendance, 100),
          minAverageScore: optionalNum(score, 10),
          requiredExamIds,
        },
      })
      setConfigured(Boolean(res?.configured))
      setSaved(true)
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không lưu được điều kiện hoàn thành.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Điều kiện hoàn thành khóa học">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] bg-white shadow-2xl dark:border-white/10 dark:bg-[#131C2B]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E4EAF2] p-5 dark:border-white/10">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#182033] dark:text-white">Điều kiện hoàn thành</h2>
            <p className="mt-0.5 truncate text-xs text-[#5F6B7E] dark:text-slate-400">{courseTitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1 text-[#5F6B7E] hover:bg-[#F7F9FC] dark:hover:bg-white/5">
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {loading ? (
            <SkeletonBlock rows={3} className="h-14" />
          ) : (
            <>
              {error && <ApiErrorBlock error={error} onRetry={error.status === 403 ? undefined : load} />}
              {!configured && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                  Khóa học chưa cấu hình: hệ thống đang áp dụng quy tắc mặc định — hoàn thành 100% bài học.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#182033] dark:text-white">Bài học tối thiểu (%)</span>
                  <input type="number" min={0} max={100} inputMode="decimal" value={lesson} onChange={(e) => { setLesson(e.target.value); setSaved(false) }} className={`${inputCls} tabular-nums`} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#182033] dark:text-white">Chuyên cần tối thiểu (%)</span>
                  <input type="number" min={0} max={100} inputMode="decimal" value={attendance} onChange={(e) => { setAttendance(e.target.value); setSaved(false) }} className={`${inputCls} tabular-nums`} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#182033] dark:text-white">Điểm TB tối thiểu (/10)</span>
                  <input type="number" min={0} max={10} step={0.1} inputMode="decimal" value={score} onChange={(e) => { setScore(e.target.value); setSaved(false) }} className={`${inputCls} tabular-nums`} />
                </label>
              </div>
              <p className="text-[11px] text-[#5F6B7E] dark:text-slate-400">Để trống hoặc nhập 0 nếu không áp dụng tiêu chí đó.</p>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-[#182033] dark:text-white">Đề thi bắt buộc phải đạt</legend>
                {exams.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E4EAF2] p-3 text-xs text-[#5F6B7E] dark:border-white/15 dark:text-slate-400">
                    Khóa học chưa có đề thi nào. Tạo đề tại mục Đề thi &amp; Câu hỏi để đặt làm điều kiện.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {exams.map((exam) => (
                      <li key={exam.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E4EAF2] px-3 py-2 text-sm dark:border-white/10">
                          <input type="checkbox" checked={requiredExamIds.includes(exam.id)} onChange={() => { toggleExam(exam.id); setSaved(false) }} className="h-4 w-4 accent-[#0A54C2]" />
                          <span className="min-w-0 flex-1 truncate text-[#182033] dark:text-white">{exam.title}</span>
                          {exam.status && <span className="text-[11px] text-[#5F6B7E] dark:text-slate-400">{exam.status}</span>}
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              {saved && <p role="status" className="text-xs font-semibold text-[#146B34] dark:text-emerald-300">✓ Đã lưu điều kiện hoàn thành.</p>}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E4EAF2] p-4 dark:border-white/10">
          <button type="button" onClick={onClose} className={btnGhost}>Đóng</button>
          <button type="button" onClick={() => void save()} disabled={loading || saving || error?.status === 403} className={btnPrimary}>
            {saving ? 'Đang lưu...' : 'Lưu điều kiện'}
          </button>
        </div>
      </div>
    </div>
  )
}
