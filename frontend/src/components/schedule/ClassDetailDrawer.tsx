'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AdminScheduleItem,
  AssignStudentsResponse,
  AvailableStudent,
  SCHEDULE_STATUS_META,
  ScheduleStudent,
  ScheduleStudentsResponse,
  apiFetch,
  formatDateVi,
  formatEmailSummaryText,
  invalidateAllScheduleCaches,
} from './types'

interface ClassDetailDrawerProps {
  schedule: AdminScheduleItem | null
  onClose: () => void
  onEdit: (schedule: AdminScheduleItem) => void
  onPublishSingle: (schedule: AdminScheduleItem) => void
  onMutated: () => void
}

export default function ClassDetailDrawer({
  schedule,
  onClose,
  onEdit,
  onPublishSingle,
  onMutated,
}: ClassDetailDrawerProps) {
  const [detailSchedule, setDetailSchedule] = useState<AdminScheduleItem | null>(schedule)
  const [students, setStudents] = useState<ScheduleStudent[]>([])
  const [availableStudents, setAvailableStudents] = useState<AvailableStudent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'enrolled' | 'add'>('enrolled')

  const [searchAdd, setSearchAdd] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [assigning, setAssigning] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [assignResult, setAssignResult] = useState<AssignStudentsResponse | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const loadStudents = useCallback(async (scheduleId: string) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetch<ScheduleStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/students`
      )
      if (data.schedule) setDetailSchedule(data.schedule)
      setStudents(Array.isArray(data.students) ? data.students : [])
      setAvailableStudents(Array.isArray(data.availableStudents) ? data.availableStudents : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách học viên của lớp.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!schedule) return
    setDetailSchedule(schedule)
    setActiveTab('enrolled')
    setSelectedIds(new Set())
    setSearchAdd('')
    setAssignResult(null)
    setActionError(null)
    void loadStudents(schedule.id)
  }, [schedule, loadStudents])

  const filteredAvailable = useMemo(() => {
    const q = searchAdd.trim().toLowerCase()
    if (!q) return availableStudents
    return availableStudents.filter(
      (st) =>
        st.name?.toLowerCase().includes(q) ||
        st.email?.toLowerCase().includes(q) ||
        (st.phone && st.phone.toLowerCase().includes(q))
    )
  }, [availableStudents, searchAdd])

  if (!schedule) return null

  const current = detailSchedule || schedule
  const statusMeta = SCHEDULE_STATUS_META[current.status] || SCHEDULE_STATUS_META.OPEN

  const toggleSelect = (userId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })
  }

  const handleAssignStudents = async () => {
    if (selectedIds.size === 0) return
    setAssigning(true)
    setActionError(null)
    setAssignResult(null)
    try {
      const res = await apiFetch<AssignStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(current.id)}/assign-students`,
        {
          method: 'POST',
          body: {
            userIds: Array.from(selectedIds),
            notifyEmail,
          },
        }
      )
      setAssignResult(res)
      setSelectedIds(new Set())
      invalidateAllScheduleCaches()
      await loadStudents(current.id)
      onMutated()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xếp học viên vào lớp.')
    } finally {
      setAssigning(false)
    }
  }

  const handleRemoveStudent = async (userId: string, studentName: string) => {
    setRemovingId(userId)
    setActionError(null)
    try {
      await apiFetch(
        `/api/admin/schedules/${encodeURIComponent(current.id)}/students/${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
      )
      invalidateAllScheduleCaches()
      await loadStudents(current.id)
      onMutated()
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : `Không thể gỡ học viên ${studentName} khỏi lớp.`
      )
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết lớp ${current.code || current.name}`}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-outline-variant bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                {current.code || 'LHP'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  current.isPublished
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {current.isPublished ? 'Đã công bố' : 'Bản nháp'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-on-surface truncate">
              {current.name}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {current.course?.title || 'Khóa học'} · Đợt {current.semester || '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Class info summary */}
        <div className="border-b border-outline-variant bg-surface-container/35 px-5 py-3.5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-on-surface-variant">Giảng viên</div>
              <div className="font-semibold text-on-surface mt-0.5 truncate">
                {current.effectiveInstructor || current.instructorName || current.course?.instructor || '—'}
              </div>
            </div>
            <div>
              <div className="text-on-surface-variant">Lịch học</div>
              <div className="font-semibold text-on-surface mt-0.5">
                {current.days || '—'} · <span className="tabular-nums">{current.time || '—'}</span>
              </div>
            </div>
            <div>
              <div className="text-on-surface-variant">Thời gian</div>
              <div className="font-semibold text-on-surface mt-0.5 tabular-nums">
                {current.startDate || current.endDate
                  ? `${formatDateVi(current.startDate)} – ${formatDateVi(current.endDate)}`
                  : 'Chưa giới hạn'}
              </div>
            </div>
            <div>
              <div className="text-on-surface-variant">Sĩ số</div>
              <div className="font-semibold text-on-surface mt-0.5 tabular-nums">
                {current.enrolledCount}/{current.maxStudents}{' '}
                <span className="text-on-surface-variant font-normal">
                  (còn {Math.max(0, current.availableSlots ?? current.maxStudents - current.enrolledCount)})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px]">meeting_room</span>
                {current.room || 'Online'}
              </span>
              {current.meetLink && (
                <a
                  href={current.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">videocam</span>
                  Mở phòng Meet
                </a>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(current)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[15px]">edit</span>
                Sửa lịch
              </button>
              {!current.isPublished && (
                <button
                  type="button"
                  onClick={() => onPublishSingle(current)}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <span className="material-symbols-outlined text-[15px]">publish</span>
                  Công bố lớp
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1 border-b border-outline-variant px-5 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('enrolled')}
            className={`border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
              activeTab === 'enrolled'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Học viên trong lớp ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
              activeTab === 'add'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Thêm học viên ({availableStudents.length})
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {actionError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-800 dark:text-rose-200">
              {actionError}
            </div>
          )}

          {assignResult && (
            <div className="rounded-xl border border-outline-variant bg-surface-container/50 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  Đã xếp thành công {assignResult.assignedCount} học viên
                </span>
                <button
                  type="button"
                  onClick={() => setAssignResult(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  Đóng
                </button>
              </div>
              {assignResult.emailSummary && (
                <p className="text-on-surface-variant">
                  Email thông báo: {formatEmailSummaryText(assignResult.emailSummary)}
                </p>
              )}
              {assignResult.skipped?.length > 0 && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 p-2.5 space-y-1">
                  <p className="font-bold text-amber-900 dark:text-amber-200">
                    Bỏ qua {assignResult.skipped.length} học viên:
                  </p>
                  <ul className="space-y-1 text-amber-800 dark:text-amber-300">
                    {assignResult.skipped.map((sk) => (
                      <li key={sk.userId}>
                        <strong>{sk.name}</strong> ({sk.email}) — {sk.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={() => loadStudents(current.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
                Thử lại
              </button>
            </div>
          ) : activeTab === 'enrolled' ? (
            students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center space-y-2">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant">
                  group_add
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  Lớp học phần chưa có học viên
                </p>
                <p className="text-xs text-on-surface-variant">
                  Chuyển sang mục &ldquo;Thêm học viên&rdquo; để xếp học viên đã ghi danh vào lớp này.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('add')}
                  className="btn-primary mt-2 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px]">person_add</span>
                  Thêm học viên vào lớp
                </button>
              </div>
            ) : (
              <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface">
                {students.map((st) => {
                  const uid = st.userId || st.id || ''
                  return (
                    <div
                      key={uid || st.email}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-on-surface truncate">
                          {st.name}
                        </div>
                        <div className="text-xs text-on-surface-variant truncate">
                          {st.email}
                          {st.phone ? ` · ${st.phone}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={removingId === uid}
                        onClick={() => handleRemoveStudent(uid, st.name)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]">person_remove</span>
                        {removingId === uid ? 'Đang gỡ...' : 'Gỡ khỏi lớp'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="search"
                    value={searchAdd}
                    onChange={(e) => setSearchAdd(e.target.value)}
                    placeholder="Tìm học viên theo tên, email..."
                    className="w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>
                {filteredAvailable.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = filteredAvailable
                        .map((s) => s.userId || s.id || '')
                        .filter(Boolean)
                      const allSelected = allIds.every((id) => selectedIds.has(id))
                      setSelectedIds(allSelected ? new Set() : new Set(allIds))
                    }}
                    className="rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap"
                  >
                    Chọn / Bỏ chọn tất cả
                  </button>
                )}
              </div>

              {filteredAvailable.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-xs text-on-surface-variant">
                  Không còn học viên nào đủ điều kiện thêm vào lớp này.
                </div>
              ) : (
                <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface max-h-[360px] overflow-y-auto">
                  {filteredAvailable.map((st) => {
                    const uid = st.userId || st.id || ''
                    const checked = selectedIds.has(uid)
                    return (
                      <label
                        key={uid || st.email}
                        className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                          checked ? 'bg-primary-container/40' : 'hover:bg-surface-container/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(uid)}
                          className="rounded border-outline-variant text-primary focus:ring-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-on-surface truncate">
                            {st.name}
                          </div>
                          <div className="text-xs text-on-surface-variant truncate">
                            {st.email}
                            {st.phone ? ` · ${st.phone}` : ''}
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container/40 p-3.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.checked)}
                    className="rounded border-outline-variant text-primary focus:ring-primary"
                  />
                  Gửi email thông báo lịch học cho học viên mới xếp
                </label>
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || assigning}
                  onClick={handleAssignStudents}
                  className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                >
                  {assigning ? 'Đang xếp...' : `Xếp vào lớp (${selectedIds.size})`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
