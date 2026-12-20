'use client'

import { useCallback, useEffect, useState } from 'react'
import { readQuery, writeQuery } from '@/lib/urlQuery'

interface ScheduleOption {
  id: string
  code?: string
  name: string
  course?: { id: string; title: string }
  courseTitle?: string
}

interface GradebookCell {
  assignmentId: string
  submissionId: string | null
  status: string
  score: number | null
  maxScore: number | null
  grade: string
  feedback: string
  submittedAt: string | null
  gradedAt: string | null
  contentText: string
  submissionUrl: string
}

interface GradebookStudent {
  id: string
  name: string
  email: string
  studentCode: string | null
  gradedCount: number
  averageScore10: number | null
  items: GradebookCell[]
}

interface GradebookData {
  schedule: { id: string; code: string; name: string; courseId: string; courseTitle: string }
  assignments: { id: string; title: string; dueAt: string; isPublished: boolean }[]
  students: GradebookStudent[]
}

interface GradingTarget {
  studentName: string
  studentCode: string | null
  assignmentTitle: string
  cell: GradebookCell
}

export default function InstructorGradingPage() {
  const [schedules, setSchedules] = useState<ScheduleOption[]>([])
  const [selectedScheduleId, setSelectedScheduleId] = useState('')
  const [gradebook, setGradebook] = useState<GradebookData | null>(null)
  const [loadingSchedules, setLoadingSchedules] = useState(true)
  const [loadingBook, setLoadingBook] = useState(false)
  const [error, setError] = useState('')

  const [target, setTarget] = useState<GradingTarget | null>(null)
  const [score, setScore] = useState('')
  const [maxScore, setMaxScore] = useState('10')
  const [feedback, setFeedback] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const res = await fetch('/api/admin/schedules', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => [])
      if (!res.ok) throw new Error(payload?.error || 'Không tải được danh sách lớp.')
      const list: ScheduleOption[] = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : []
      setSchedules(list)
      if (list.length > 0) {
        const fromUrl = readQuery('scheduleId')
        setSelectedScheduleId((prev) => {
          const wanted = prev || fromUrl
          return wanted && list.some((s) => s.id === wanted) ? wanted : list[0].id
        })
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách lớp.')
    } finally {
      setLoadingSchedules(false)
    }
  }, [])

  const loadGradebook = useCallback(async (scheduleId: string) => {
    if (!scheduleId) {
      setGradebook(null)
      return
    }
    setLoadingBook(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/gradebook`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không tải được sổ điểm lớp.')
      setGradebook(payload)
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải sổ điểm.')
    } finally {
      setLoadingBook(false)
    }
  }, [])

  useEffect(() => {
    void loadSchedules()
  }, [loadSchedules])

  useEffect(() => {
    if (!selectedScheduleId) return
    writeQuery({ scheduleId: selectedScheduleId })
    void loadGradebook(selectedScheduleId)
  }, [selectedScheduleId, loadGradebook])

  const openGrading = (student: GradebookStudent, assignmentTitle: string, cell: GradebookCell) => {
    if (!cell.submissionId) return
    setTarget({ studentName: student.name, studentCode: student.studentCode, assignmentTitle, cell })
    setScore(cell.score !== null && cell.score !== undefined ? String(cell.score) : '')
    setMaxScore(cell.maxScore !== null && cell.maxScore !== undefined ? String(cell.maxScore) : '10')
    setFeedback(cell.feedback || '')
    setModalError('')
  }

  const handleSaveGrade = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const publish = submitter?.value !== 'draft'
    if (!target?.cell.submissionId || saving) return
    setSaving(true)
    setModalError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/submissions/${encodeURIComponent(target.cell.submissionId)}/grade`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          score: Number(score),
          maxScore: Number(maxScore || 10),
          feedback: feedback.trim(),
          publish,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không lưu được điểm.')
      setTarget(null)
      await loadGradebook(selectedScheduleId)
    } catch (err: any) {
      setModalError(err?.message || 'Không lưu được điểm.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            Chấm bài &amp; Sổ điểm lớp
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400">
            Chọn lớp phụ trách để xem bài nộp của học viên, nhập điểm và gửi nhận xét trực tiếp.
          </p>
        </div>

        <div className="w-full sm:w-auto min-w-0">
          <select
            value={selectedScheduleId}
            onChange={(e) => setSelectedScheduleId(e.target.value)}
            disabled={loadingSchedules || schedules.length === 0}
            aria-label="Chọn lớp học phần"
            className="w-full sm:w-72 max-w-full min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#1B2124] dark:text-white"
          >
            {schedules.length === 0 ? (
              <option value="">Chưa có lớp học phần nào</option>
            ) : (
              schedules.map((s) => (
                <option key={s.id} value={s.id}>
                  {(s.code ? `[${s.code}] ` : '') + s.name + (s.course?.title ? ` · ${s.course.title}` : '')}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loadingSchedules || loadingBook ? (
        <div className="h-48 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : !gradebook ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center text-sm text-[#77878F]">
          Chọn một lớp học để mở sổ điểm.
        </div>
      ) : gradebook.assignments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center space-y-1">
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">Lớp này chưa có bài tập nào</p>
          <p className="text-xs text-[#77878F] dark:text-slate-400">
            Hãy tạo bài tập trong mục Quản lý Ca học để học viên nộp bài và chấm điểm tại đây.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DBE6EB] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#1B2124] dark:text-white">
              {gradebook.schedule.code ? `${gradebook.schedule.code} · ` : ''}{gradebook.schedule.name} ({gradebook.schedule.courseTitle})
            </span>
            <span className="text-[#77878F] dark:text-slate-400">
              {gradebook.students.length} học viên · {gradebook.assignments.length} bài tập
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead className="bg-[#F4F8FB] dark:bg-white/[0.04] text-[#4D595E] dark:text-slate-300 border-b border-[#DBE6EB] dark:border-white/10">
                <tr>
                  <th className="px-4 py-3 font-bold">Học viên</th>
                  {gradebook.assignments.map((asg) => (
                    <th key={asg.id} className="px-3 py-3 font-bold max-w-[180px] truncate" title={asg.title}>
                      {asg.title}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-bold text-right">TB (thang 10)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF2F5] dark:divide-white/10">
                {gradebook.students.length === 0 ? (
                  <tr>
                    <td colSpan={gradebook.assignments.length + 2} className="px-4 py-8 text-center text-xs text-[#77878F]">
                      Lớp chưa có học viên được xếp.
                    </td>
                  </tr>
                ) : (
                  gradebook.students.map((student) => (
                    <tr key={student.id} className="hover:bg-[#FAFCFE] dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1B2124] dark:text-white">{student.name}</div>
                        <div className="text-[11px] text-[#77878F] dark:text-slate-400">
                          {student.studentCode ? `${student.studentCode} · ` : ''}{student.email}
                        </div>
                      </td>
                      {student.items.map((cell, idx) => {
                        const asgTitle = gradebook.assignments[idx]?.title || 'Bài tập'
                        const isGraded = cell.status === 'GRADED'
                        const isDraft = !isGraded && cell.score !== null
                        return (
                          <td key={cell.assignmentId} className="px-3 py-3">
                            {cell.submissionId ? (
                              <button
                                type="button"
                                onClick={() => openGrading(student, asgTitle, cell)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                                  isGraded
                                    ? 'border-emerald-300 dark:border-emerald-700/50 bg-emerald-50 dark:bg-emerald-950/50 text-[#146B34] dark:text-emerald-300 hover:brightness-95'
                                    : isDraft
                                      ? 'border-dashed border-[#086fb5] bg-[#eaf2ff] text-[#086fb5] dark:bg-sky-950/40 dark:text-sky-300 hover:brightness-95'
                                      : 'border-amber-300 dark:border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:brightness-95'
                                }`}
                                title={isGraded ? 'Đã công bố điểm' : isDraft ? 'Đã chấm nháp (chưa công bố)' : undefined}
                              >
                                {isGraded ? (
                                  <span>{cell.grade || 'Đã chấm'} · Đã công bố điểm</span>
                                ) : isDraft ? (
                                  <span>{cell.grade || cell.score} · Đã chấm nháp (chưa công bố)</span>
                                ) : (
                                  'Chấm bài'
                                )}
                              </button>
                            ) : (
                              <span className="text-xs text-[#77878F] dark:text-slate-500">
                                {cell.status === 'OVERDUE' ? 'Quá hạn' : 'Chưa nộp'}
                              </span>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[#1B2124] dark:text-white">
                        {student.averageScore10 !== null ? student.averageScore10.toFixed(2) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Grading Modal */}
      {target && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Chấm điểm bài tập"
        >
          <div className="fixed inset-0" onClick={() => setTarget(null)} aria-hidden="true" />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#DBE6EB] dark:border-white/10 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#146B34] dark:text-emerald-300">
                  Chấm bài tập
                </p>
                <h2 className="text-base font-bold text-[#1B2124] dark:text-white break-words">
                  {target.assignmentTitle}
                </h2>
                <p className="text-xs text-[#77878F] dark:text-slate-400">
                  Học viên: {target.studentName}{target.studentCode ? ` (${target.studentCode})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTarget(null)}
                aria-label="Đóng"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBE6EB] dark:border-white/15 text-[#4D595E] dark:text-slate-300"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#1B2124] dark:text-white">Nội dung học viên đã nộp</div>
              {target.cell.contentText ? (
                <p className="whitespace-pre-wrap text-[#4D595E] dark:text-slate-300">{target.cell.contentText}</p>
              ) : (
                <p className="italic text-[#77878F]">Không có văn bản đính kèm.</p>
              )}
              {target.cell.submissionUrl && (
                <a
                  href={target.cell.submissionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#3385F0] hover:underline break-all"
                >
                  <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                  {target.cell.submissionUrl}
                </a>
              )}
            </div>

            {modalError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-200">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveGrade} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200 mb-1">
                    Điểm số *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                    placeholder="8.5"
                    className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-sm text-[#1B2124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200 mb-1">
                    Thang điểm tối đa
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={maxScore}
                    onChange={(e) => setMaxScore(e.target.value)}
                    className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-sm text-[#1B2124] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200 mb-1">
                  Nhận xét gửi học viên
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Ghi nhận điểm mạnh và góp ý cần cải thiện..."
                  className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
                />
              </div>

              <p className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-400">
                Trạng thái:{' '}
                {target.cell.status === 'GRADED'
                  ? 'Đã công bố điểm'
                  : target.cell.score !== null
                    ? 'Đã chấm nháp (chưa công bố)'
                    : 'Chưa chấm'}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2 text-xs font-semibold text-[#4D595E] dark:text-slate-300"
                >
                  Hủy
                </button>
                {/* Điểm đã công bố thì không quay về nháp được. */}
                {target.cell.status !== 'GRADED' && (
                  <button
                    type="submit"
                    value="draft"
                    disabled={saving}
                    className="rounded-xl border border-[#086fb5] px-4 py-2 text-xs font-bold text-[#086fb5] dark:text-sky-300 disabled:opacity-50"
                  >
                    Lưu nháp
                  </button>
                )}
                <button
                  type="submit"
                  value="publish"
                  disabled={saving}
                  className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Công bố điểm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
