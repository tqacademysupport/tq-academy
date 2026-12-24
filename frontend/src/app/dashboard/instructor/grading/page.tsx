'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { readQuery, writeQuery } from '@/lib/urlQuery'
import { asList, authHeaders, formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import RubricManagerPanel, { type RubricItem } from '@/components/grading/RubricManagerPanel'
import GradingWorkspace from '@/components/grading/GradingWorkspace'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'
import type {
  GradebookAssignment, GradebookCell, GradebookData, GradebookStudent, GradingTarget,
} from '@/components/grading/types'

interface ScheduleOption {
  id: string
  code?: string
  name: string
  course?: { id: string; title: string }
  courseTitle?: string
}

type TabKey = 'queue' | 'gradebook' | 'rubrics'
const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'queue', label: 'Bài nộp cần chấm', icon: 'pending_actions' },
  { key: 'gradebook', label: 'Sổ điểm lớp', icon: 'table_chart' },
  { key: 'rubrics', label: 'Thư viện Rubric', icon: 'rule' },
]

const isPublishedCell = (c: GradebookCell) => c.status === 'GRADED' && !c.isDraftGrade
const isDraftCell = (c: GradebookCell) => !isPublishedCell(c) && c.score !== null && c.score !== undefined

export default function InstructorGradingPage() {
  const [tab, setTab] = useState<TabKey>('queue')
  const [schedules, setSchedules] = useState<ScheduleOption[]>([])
  const [selectedScheduleId, setSelectedScheduleId] = useState('')
  const [gradebook, setGradebook] = useState<GradebookData | null>(null)
  const [loadingSchedules, setLoadingSchedules] = useState(true)
  const [loadingBook, setLoadingBook] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)

  const [target, setTarget] = useState<GradingTarget | null>(null)
  const [exporting, setExporting] = useState(false)
  const [assignmentModal, setAssignmentModal] = useState<GradebookAssignment | 'new' | null>(null)

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true)
    setError(null)
    try {
      const payload = await lmsFetch('/api/admin/schedules')
      const list = asList<ScheduleOption>(payload)
      setSchedules(list)
      if (list.length > 0) {
        const fromUrl = readQuery('scheduleId')
        setSelectedScheduleId((prev) => {
          const wanted = prev || fromUrl
          return wanted && list.some((s) => s.id === wanted) ? wanted : list[0].id
        })
      }
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không thể tải danh sách lớp.' })
    } finally {
      setLoadingSchedules(false)
    }
  }, [])

  const loadGradebook = useCallback(async (scheduleId: string, silent = false) => {
    if (!scheduleId) {
      setGradebook(null)
      return
    }
    if (!silent) setLoadingBook(true)
    setError(null)
    try {
      const payload = await lmsFetch<GradebookData>(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/gradebook`)
      setGradebook(payload)
      return payload
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Lỗi tải sổ điểm.' })
    } finally {
      setLoadingBook(false)
    }
  }, [])

  useEffect(() => { void loadSchedules() }, [loadSchedules])

  useEffect(() => {
    if (!selectedScheduleId) return
    writeQuery({ scheduleId: selectedScheduleId })
    void loadGradebook(selectedScheduleId)
  }, [selectedScheduleId, loadGradebook])

  // Hàng chờ chấm: mọi bài đã nộp nhưng chưa công bố điểm.
  const queue = useMemo(() => {
    if (!gradebook) return []
    const rows: GradingTarget[] = []
    for (const student of gradebook.students) {
      student.items.forEach((cell, idx) => {
        const assignment = gradebook.assignments.find((a) => a.id === cell.assignmentId) ?? gradebook.assignments[idx]
        if (cell.submissionId && assignment && !isPublishedCell(cell)) rows.push({ student, assignment, cell })
      })
    }
    return rows
  }, [gradebook])

  const openCell = (student: GradebookStudent, assignment: GradebookAssignment, cell: GradebookCell) => {
    if (!cell.submissionId) return
    setTarget({ student, assignment, cell })
  }

  // Sau khi lưu: tải lại sổ điểm và giữ workspace ở đúng bài.
  const handleSaved = async () => {
    const fresh = await loadGradebook(selectedScheduleId, true)
    if (!fresh || !target) return
    const student = fresh.students.find((s) => s.id === target.student.id)
    const assignment = fresh.assignments.find((a) => a.id === target.assignment.id)
    const cell = student?.items.find((c) => c.assignmentId === target.assignment.id)
    if (student && assignment && cell) setTarget({ student, assignment, cell })
  }

  const goNext = () => {
    if (!target) return
    const pending = queue.filter((q) => q.cell.submissionId !== target.cell.submissionId)
    if (pending.length === 0) return
    const curIdx = queue.findIndex((q) => q.cell.submissionId === target.cell.submissionId)
    const after = curIdx >= 0 ? queue.slice(curIdx + 1).find((q) => q.cell.submissionId !== target.cell.submissionId) : undefined
    setTarget(after ?? pending[0])
  }

  const exportCsv = async () => {
    if (!selectedScheduleId || exporting) return
    setExporting(true)
    try {
      const res = await fetch(`/api/admin/schedules/${encodeURIComponent(selectedScheduleId)}/gradebook/export`, {
        credentials: 'include',
        headers: authHeaders(),
        cache: 'no-store',
      })
      if (!res.ok) {
        const p = await res.json().catch(() => ({}))
        throw new LmsApiError(p?.error || 'Không xuất được sổ điểm.', res.status)
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `so-diem-${gradebook?.schedule.code || selectedScheduleId}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không xuất được sổ điểm.' })
    } finally {
      setExporting(false)
    }
  }

  const selectedSchedule = schedules.find((s) => s.id === selectedScheduleId)
  const courseId = gradebook?.schedule.courseId || selectedSchedule?.course?.id

  return (
    <div className="space-y-5 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1B2124] dark:text-white">Chấm bài, Rubric &amp; Sổ điểm</h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400">
            Chấm theo tiêu chí Rubric, lưu nháp hoặc công bố, theo dõi và xuất sổ điểm lớp.
          </p>
        </div>
        <div className="w-full sm:w-auto min-w-0 flex flex-wrap items-center gap-2">
          <Link
            href={ROUTES.competency}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#0A54C2]/30 bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#0A54C2] transition-colors hover:bg-[#DCEBFE] dark:border-[#8EC5FF]/30 dark:bg-[#132A47] dark:text-[#8EC5FF]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">analytics</span>
            Năng lực &amp; Khảo thí
          </Link>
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

      <div role="tablist" aria-label="Khu vực chấm bài" className="flex gap-1 overflow-x-auto border-b border-[#DBE6EB] dark:border-white/10">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs sm:text-sm font-bold ${
              tab === t.key
                ? 'border-[#0A54C2] text-[#0A54C2] dark:text-sky-300'
                : 'border-transparent text-[#5f6b7e] dark:text-slate-400 hover:text-[#1B2124] dark:hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{t.icon}</span>
            {t.label}
            {t.key === 'queue' && gradebook && (
              <span className="rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/20 px-2 py-0.5 text-[11px] tabular-nums text-[#c9471a] dark:text-[#ff9c78]">{queue.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'rubrics' ? (
        <RubricManagerPanel courseId={courseId} courseTitle={gradebook?.schedule.courseTitle || selectedSchedule?.course?.title} />
      ) : loadingSchedules || loadingBook ? (
        <SkeletonBlock rows={3} className="h-24" />
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => (schedules.length ? void loadGradebook(selectedScheduleId) : void loadSchedules())} />
      ) : !gradebook ? (
        <EmptyBlock icon="school" title="Chưa có lớp để chấm" hint="Chọn một lớp học phần ở góc phải để mở sổ điểm." />
      ) : tab === 'queue' ? (
        <QueueTab queue={queue} onOpen={(q) => setTarget(q)} onConfig={() => setAssignmentModal('new')} />
      ) : (
        <GradebookTab
          gradebook={gradebook}
          exporting={exporting}
          onExport={() => void exportCsv()}
          onOpen={openCell}
          onConfig={(a) => setAssignmentModal(a)}
        />
      )}

      {target && (
        <GradingWorkspace
          target={target}
          courseId={courseId}
          hasNext={queue.some((q) => q.cell.submissionId !== target.cell.submissionId)}
          onClose={() => setTarget(null)}
          onNext={goNext}
          onSaved={handleSaved}
        />
      )}

      {assignmentModal && gradebook && (
        <AssignmentConfigModal
          scheduleId={gradebook.schedule.id}
          courseId={gradebook.schedule.courseId}
          assignment={assignmentModal === 'new' ? null : assignmentModal}
          onClose={() => setAssignmentModal(null)}
          onSaved={async () => { setAssignmentModal(null); await loadGradebook(selectedScheduleId, true) }}
        />
      )}
    </div>
  )
}

function QueueTab({ queue, onOpen, onConfig }: { queue: GradingTarget[]; onOpen: (q: GradingTarget) => void; onConfig: () => void }) {
  if (queue.length === 0) {
    return (
      <EmptyBlock
        icon="task_alt"
        title="Không còn bài nào cần chấm (0)"
        hint="Khi học viên nộp bài mới, bài sẽ xuất hiện tại đây. Bạn cũng có thể tạo bài tập mới cho lớp."
        action={<button type="button" onClick={onConfig} className={btnPrimary}>Tạo bài tập</button>}
      />
    )
  }
  return (
    <ul className="space-y-2" aria-label="Danh sách bài cần chấm">
      {queue.map((q) => (
        <li key={q.cell.submissionId} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1B2124] dark:text-white break-words">{q.assignment.title}</p>
            <p className="text-xs text-[#5f6b7e] dark:text-slate-400">
              {q.student.name}{q.student.studentCode ? ` · ${q.student.studentCode}` : ''} · Nộp <span className="tabular-nums">{formatDateTimeVi(q.cell.submittedAt)}</span>
              {q.cell.version && q.cell.version > 1 ? <> · <span className="font-semibold text-[#B45309] dark:text-amber-300">Nộp lại lần {q.cell.version}</span></> : null}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isDraftCell(q.cell) ? 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-sky-950/50 dark:text-sky-300' : 'bg-amber-100 text-[#B45309] dark:bg-amber-950/40 dark:text-amber-300'}`}>
              {isDraftCell(q.cell) ? 'Đã chấm nháp' : 'Chưa chấm'}
            </span>
            <button type="button" onClick={() => onOpen(q)} className={btnPrimary}>Chấm bài</button>
          </div>
        </li>
      ))}
    </ul>
  )
}

function fmtScore(cell: GradebookCell) {
  const max = cell.maxScore ?? 10
  return `${cell.score}/${max}`
}

function GradebookTab({
  gradebook, exporting, onExport, onOpen, onConfig,
}: {
  gradebook: GradebookData
  exporting: boolean
  onExport: () => void
  onOpen: (s: GradebookStudent, a: GradebookAssignment, c: GradebookCell) => void
  onConfig: (a: GradebookAssignment | 'new') => void
}) {
  if (gradebook.assignments.length === 0) {
    return (
      <EmptyBlock
        icon="assignment_add"
        title="Lớp này chưa có bài tập nào"
        hint="Tạo bài tập để học viên nộp bài và chấm điểm tại đây."
        action={<button type="button" onClick={() => onConfig('new')} className={btnPrimary}>Tạo bài tập</button>}
      />
    )
  }
  return (
    <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#DBE6EB] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <span className="font-bold text-[#1B2124] dark:text-white">
            {gradebook.schedule.code ? `${gradebook.schedule.code} · ` : ''}{gradebook.schedule.name} ({gradebook.schedule.courseTitle})
          </span>
          <span className="ml-2 text-[#77878F] dark:text-slate-400 tabular-nums">
            {gradebook.students.length} học viên · {gradebook.assignments.length} bài tập
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onConfig('new')} className={btnGhost}>+ Bài tập</button>
          <button type="button" onClick={onExport} disabled={exporting} className={btnPrimary}>
            <span className="material-symbols-outlined text-[16px] align-middle mr-1" aria-hidden="true">download</span>
            {exporting ? 'Đang xuất...' : 'Xuất CSV sổ điểm'}
          </button>
        </div>
      </div>
      <p className="px-4 sm:px-5 py-2 text-[11px] text-[#5f6b7e] dark:text-slate-400 border-b border-[#EBF2F5] dark:border-white/10">
        Ô đứt nét là điểm nháp (học viên chưa thấy). &quot;—&quot; nghĩa là chưa chấm, khác với điểm <span className="font-bold tabular-nums">0</span>.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
          <thead className="bg-[#F4F8FB] dark:bg-white/[0.04] text-[#4D595E] dark:text-slate-300 border-b border-[#DBE6EB] dark:border-white/10">
            <tr>
              <th className="px-4 py-3 font-bold">Học viên</th>
              {gradebook.assignments.map((asg) => (
                <th key={asg.id} className="px-3 py-3 font-bold max-w-[190px]">
                  <button type="button" onClick={() => onConfig(asg)} className="text-left hover:underline truncate block max-w-full" title={`${asg.title} — bấm để cấu hình`}>
                    {asg.title}
                  </button>
                  <span className="block text-[10.5px] font-medium text-[#77878F] tabular-nums">
                    {asg.weight != null ? `Trọng số ${asg.weight}` : 'Trọng số —'} · {asg.rubric ? 'Rubric' : 'Không Rubric'}
                  </span>
                </th>
              ))}
              <th className="px-4 py-3 font-bold text-right">TB (thang 10)</th>
              <th className="px-4 py-3 font-bold text-right">Tổng trọng số</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBF2F5] dark:divide-white/10">
            {gradebook.students.length === 0 ? (
              <tr>
                <td colSpan={gradebook.assignments.length + 3} className="px-4 py-8 text-center text-xs text-[#77878F]">Lớp chưa có học viên được xếp.</td>
              </tr>
            ) : (
              gradebook.students.map((student) => (
                <tr key={student.id} className="hover:bg-[#FAFCFE] dark:hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#1B2124] dark:text-white">{student.name}</div>
                    <div className="text-[11px] text-[#77878F] dark:text-slate-400">{student.studentCode ? `${student.studentCode} · ` : ''}{student.email}</div>
                  </td>
                  {gradebook.assignments.map((asg, idx) => {
                    const cell = student.items.find((c) => c.assignmentId === asg.id) ?? student.items[idx]
                    if (!cell) return <td key={asg.id} className="px-3 py-3 text-[#77878F]">—</td>
                    const published = isPublishedCell(cell)
                    const draft = isDraftCell(cell)
                    return (
                      <td key={asg.id} className="px-3 py-3">
                        {cell.submissionId ? (
                          <button
                            type="button"
                            onClick={() => onOpen(student, asg, cell)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums transition-colors ${
                              published
                                ? 'border-emerald-300 dark:border-emerald-700/50 bg-emerald-50 dark:bg-emerald-950/50 text-[#146B34] dark:text-emerald-300'
                                : draft
                                  ? 'border-dashed border-[#0A54C2] bg-[#eaf2ff] text-[#0A54C2] dark:bg-sky-950/40 dark:text-sky-300'
                                  : 'border-amber-300 dark:border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {published ? `${fmtScore(cell)} · Đã công bố` : draft ? `${fmtScore(cell)} · Nháp` : 'Chấm bài'}
                          </button>
                        ) : (
                          <span className="text-xs text-[#77878F] dark:text-slate-500">{cell.status === 'OVERDUE' ? 'Quá hạn' : 'Chưa nộp'}</span>
                        )}
                      </td>
                    )
                  })}
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-[#1B2124] dark:text-white">
                    {student.averageScore10 !== null && student.averageScore10 !== undefined ? student.averageScore10.toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-[#1B2124] dark:text-white">
                    {student.weightedTotal !== null && student.weightedTotal !== undefined ? student.weightedTotal.toFixed(2) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function AssignmentConfigModal({
  scheduleId, courseId, assignment, onClose, onSaved,
}: {
  scheduleId: string
  courseId: string
  assignment: GradebookAssignment | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [title, setTitle] = useState(assignment?.title || '')
  const [dueAt, setDueAt] = useState(assignment?.dueAt ? assignment.dueAt.slice(0, 16) : '')
  const [rubricId, setRubricId] = useState(assignment?.rubricId || assignment?.rubric?.id || '')
  const [maxScore, setMaxScore] = useState(String(assignment?.maxScore ?? 10))
  const [weight, setWeight] = useState(String(assignment?.weight ?? 1))
  const [maxAttempts, setMaxAttempts] = useState(String(assignment?.maxAttempts ?? 1))
  const [rubrics, setRubrics] = useState<RubricItem[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    lmsFetch(`/api/admin/rubrics?courseId=${encodeURIComponent(courseId)}`)
      .then((p) => setRubrics(asList<RubricItem>(p).filter((r) => !r.isArchived)))
      .catch(() => setRubrics([]))
  }, [courseId])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (!title.trim()) return setError('Vui lòng nhập tên bài tập.')
    setSaving(true)
    setError('')
    try {
      const body = {
        title: title.trim(),
        ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
        rubricId: rubricId || null,
        maxScore: Number(maxScore) || 10,
        weight: Number(weight) || 1,
        maxAttempts: Math.max(1, Number(maxAttempts) || 1),
      }
      if (assignment) await lmsFetch(`/api/admin/assignments/${encodeURIComponent(assignment.id)}`, { method: 'PUT', json: body })
      else await lmsFetch(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/assignments`, { method: 'POST', json: body })
      await onSaved()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được bài tập.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Cấu hình bài tập">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <form onSubmit={save} className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
        <h2 className="text-base font-bold text-[#1B2124] dark:text-white">{assignment ? 'Cấu hình bài tập' : 'Tạo bài tập mới'}</h2>
        {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
        <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200">
          Tên bài tập *
          <input className={`${inputCls} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200">
          Hạn nộp
          <input type="datetime-local" className={`${inputCls} mt-1 tabular-nums`} value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200">
          Rubric chấm điểm
          <select className={`${inputCls} mt-1`} value={rubricId} onChange={(e) => setRubricId(e.target.value)}>
            <option value="">Không dùng Rubric (nhập điểm trực tiếp)</option>
            {rubrics.map((r) => <option key={r.id} value={r.id}>{r.title} ({r.criteria.length} tiêu chí)</option>)}
          </select>
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
            Điểm tối đa
            <input type="number" min="1" className={`${inputCls} mt-1 tabular-nums`} value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
            Trọng số
            <input type="number" min="0" step="0.1" className={`${inputCls} mt-1 tabular-nums`} value={weight} onChange={(e) => setWeight(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
            Số lần nộp
            <input type="number" min="1" className={`${inputCls} mt-1 tabular-nums`} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" onClick={onClose} className={btnGhost}>Hủy</button>
          <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu...' : 'Lưu bài tập'}</button>
        </div>
      </form>
    </div>
  )
}
