'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useDebouncedSearch } from '@/hooks/usePaginatedList'
import { invalidateClientCache } from '@/lib/clientCache'
import type {
  OpenScheduleOption,
  UnassignedStudentItem,
  UnassignedStudentsResponse,
} from './types'
import { formatDateVi } from './types'

const MySwal = withReactContent(Swal)

interface UnassignedStudentsTabProps {
  courseFilter: string
  refreshKey: number
  onAssigned: () => Promise<void> | void
  onCreateClassForCourse: (courseId: string) => void
}

function invalidateScheduleCaches() {
  invalidateClientCache('/api/academic/students')
  invalidateClientCache('/api/academic/my-schedule')
  invalidateClientCache('/api/academic/my-timetable')
  invalidateClientCache('/api/courses')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tq_local_sync'))
  }
}

export default function UnassignedStudentsTab({
  courseFilter,
  refreshKey,
  onAssigned,
  onCreateClassForCourse,
}: UnassignedStudentsTabProps) {
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedSearch(searchInput)

  const [students, setStudents] = useState<UnassignedStudentItem[]>([])
  const [openSchedulesByCourse, setOpenSchedulesByCourse] = useState<
    Record<string, OpenScheduleOption[]>
  >({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Per-course selection & target schedule state so teachers can assign multiple students of the same course cleanly
  const [selectedByCourse, setSelectedByCourse] = useState<Record<string, string[]>>({})
  const [targetScheduleByCourse, setTargetScheduleByCourse] = useState<Record<string, string>>({})
  const [notifyEmailByCourse, setNotifyEmailByCourse] = useState<Record<string, boolean>>({})
  const [assigningCourseId, setAssigningCourseId] = useState<string | null>(null)
  const [banner, setBanner] = useState<{
    tone: 'success' | 'warning'
    headline: string
    detail?: string
  } | null>(null)

  const loadUnassigned = useCallback(async () => {
    const token = localStorage.getItem('tq_token')
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (courseFilter && courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

      const res = await fetch(`/api/admin/schedules/unassigned-students?${params.toString()}`, { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        cache: 'no-store',
      })
      const data = (await res.json().catch(() => null)) as UnassignedStudentsResponse | null
      if (!res.ok || !data) {
        throw new Error((data as any)?.error || 'Không thể tải danh sách học viên chưa xếp lớp.')
      }

      const list = Array.isArray(data.students) ? data.students : []
      const openMap = data.openSchedulesByCourse || {}
      setStudents(list)
      setOpenSchedulesByCourse(openMap)

      // Initialize default target schedule per course when missing or no longer valid
      setTargetScheduleByCourse((prev) => {
        const next = { ...prev }
        for (const item of list) {
          const opts = openMap[item.courseId] || item.openSchedules || []
          if (opts.length > 0 && !opts.some((o) => o.id === next[item.courseId])) {
            next[item.courseId] = opts[0].id
          }
        }
        return next
      })
    } catch (err: any) {
      console.error('Load unassigned students error:', err)
      setError(err?.message || 'Không thể tải danh sách học viên chưa xếp lớp.')
    } finally {
      setLoading(false)
    }
  }, [courseFilter, debouncedSearch])

  useEffect(() => {
    void loadUnassigned()
  }, [loadUnassigned, refreshKey])

  const groupedByCourse = useMemo(() => {
    const map = new Map<
      string,
      {
        courseId: string
        courseTitle: string
        instructor: string
        students: UnassignedStudentItem[]
        openSchedules: OpenScheduleOption[]
      }
    >()

    for (const st of students) {
      const existing = map.get(st.courseId)
      if (existing) {
        existing.students.push(st)
      } else {
        map.set(st.courseId, {
          courseId: st.courseId,
          courseTitle: st.courseTitle || 'Khóa học',
          instructor: st.instructor || '',
          students: [st],
          openSchedules: openSchedulesByCourse[st.courseId] || st.openSchedules || [],
        })
      }
    }
    // Hồ sơ chờ lâu nhất nằm trên cùng.
    const groups = Array.from(map.values())
    for (const group of groups) group.students.sort((a, b) => (b.waitingDays ?? 0) - (a.waitingDays ?? 0))
    const longest = (list: UnassignedStudentItem[]) => list[0]?.waitingDays ?? 0
    return groups.sort((a, b) => longest(b.students) - longest(a.students))
  }, [students, openSchedulesByCourse])

  const toggleStudent = (courseId: string, userId: string) => {
    setSelectedByCourse((prev) => {
      const current = new Set(prev[courseId] || [])
      if (current.has(userId)) current.delete(userId)
      else current.add(userId)
      return { ...prev, [courseId]: Array.from(current) }
    })
  }

  const toggleAllInCourse = (courseId: string, courseStudents: UnassignedStudentItem[]) => {
    const allIds = courseStudents.map((s) => s.userId)
    setSelectedByCourse((prev) => {
      const current = new Set(prev[courseId] || [])
      const allSelected = allIds.length > 0 && allIds.every((id) => current.has(id))
      return {
        ...prev,
        [courseId]: allSelected ? [] : allIds,
      }
    })
  }

  const handleAssignCourseGroup = async (
    courseId: string,
    courseTitle: string,
    openSchedules: OpenScheduleOption[],
    onlyStudent?: UnassignedStudentItem
  ) => {
    const selectedUserIds = onlyStudent ? [onlyStudent.userId] : selectedByCourse[courseId] || []
    const targetScheduleId = targetScheduleByCourse[courseId] || openSchedules[0]?.id || ''
    const notifyEmail = notifyEmailByCourse[courseId] !== false

    if (selectedUserIds.length === 0) return
    if (!targetScheduleId) {
      await MySwal.fire({
        icon: 'warning',
        title: 'Chưa chọn lớp còn chỗ',
        text: 'Vui lòng chọn một lớp học phần còn chỗ trống để đưa học viên vào.',
      })
      return
    }

    const chosenSchedule = openSchedules.find((s) => s.id === targetScheduleId)
    if (chosenSchedule && selectedUserIds.length > chosenSchedule.availableSlots) {
      const proceed = await MySwal.fire({
        icon: 'warning',
        title: 'Vượt quá chỗ trống của lớp',
        text: `Bạn chọn ${selectedUserIds.length} học viên nhưng lớp ${chosenSchedule.code || chosenSchedule.name} chỉ còn ${chosenSchedule.availableSlots} chỗ trống. Vẫn tiếp tục gửi yêu cầu?`,
        showCancelButton: true,
        confirmButtonText: 'Tiếp tục',
        cancelButtonText: 'Hủy',
      })
      if (!proceed.isConfirmed) return
    }

    if (onlyStudent) {
      const confirmed = await MySwal.fire({
        icon: 'question',
        title: `Xếp lớp cho ${onlyStudent.name}?`,
        text: `Vào lớp đang chọn của khóa này${notifyEmail ? ' · có gửi email' : ' · không gửi email'}`,
        showCancelButton: true,
        confirmButtonText: 'Xếp lớp',
        cancelButtonText: 'Hủy',
      })
      if (!confirmed.isConfirmed) return
    }

    const token = localStorage.getItem('tq_token')

    setAssigningCourseId(courseId)
    setBanner(null)
    try {
      const res = await fetch(`/api/admin/schedules/${targetScheduleId}/assign-students`, { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          userIds: selectedUserIds,
          notifyEmail,
          replaceExisting: false,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        await MySwal.fire({
          icon: 'error',
          title: 'Đưa vào lớp thất bại',
          text: data?.error || 'Không thể xếp học viên vào lớp học phần này.',
        })
        return
      }

      const assignedCount = Number(data.assignedCount ?? selectedUserIds.length)
      const emailSummary = data.emailSummary as
        | { total?: number; sent?: number; failed?: number; skipped?: number; reason?: string }
        | null
        | undefined

      let tone: 'success' | 'warning' = 'success'
      let detail = 'Không gửi email theo lựa chọn.'
      if (notifyEmail) {
        if (emailSummary) {
          const total = Number(emailSummary.total ?? assignedCount)
          const sent = Number(emailSummary.sent ?? 0)
          if (sent > 0 && sent === total) {
            detail = `Đã gửi email thông báo lịch học tới ${sent}/${total} học viên.`
          } else if (sent > 0) {
            tone = 'warning'
            detail = `Đã gửi email ${sent}/${total} học viên.${emailSummary.reason ? ` ${emailSummary.reason}` : ''}`
          } else {
            tone = 'warning'
            detail =
              emailSummary.reason ||
              `Chưa gửi được email tới ${total} học viên (lịch học vẫn đã được lưu).`
          }
        } else {
          detail = 'Đã đưa học viên vào lớp thành công.'
        }
      }

      setSelectedByCourse((prev) => ({
        ...prev,
        [courseId]: (prev[courseId] || []).filter((id) => !selectedUserIds.includes(id)),
      }))
      setBanner({
        tone,
        headline: `Đã đưa ${assignedCount} học viên khóa "${courseTitle}" vào lớp ${
          chosenSchedule?.code ? `[${chosenSchedule.code}] ` : ''
        }${chosenSchedule?.name || ''}.`,
        detail,
      })

      invalidateScheduleCaches()
      await Promise.all([loadUnassigned(), onAssigned()])
    } catch (err) {
      console.error('Assign unassigned students error:', err)
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể đưa học viên vào lớp lúc này.',
      })
    } finally {
      setAssigningCourseId(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Search & Info Toolbar */}
      <div className="rounded-2xl border border-outline-variant bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
            search
          </span>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm học viên theo tên, email, SĐT, khóa học..."
            aria-label="Tìm học viên chưa xếp lớp"
            className="w-full rounded-xl border border-outline-variant bg-surface-container-low pl-9 pr-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-2.5 py-1 font-semibold text-amber-800 dark:text-amber-200 tabular-nums">
            <span className="material-symbols-outlined text-[15px]">person_alert</span>
            {students.length} học viên chờ xếp lớp
          </span>
          <button
            type="button"
            onClick={() => void loadUnassigned()}
            className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 font-semibold text-on-surface hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Làm mới
          </button>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            banner.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0">
              {banner.tone === 'success' ? 'check_circle' : 'info'}
            </span>
            <div>
              <p className="font-semibold text-sm">{banner.headline}</p>
              {banner.detail && <p className="mt-0.5 opacity-90">{banner.detail}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Content */}
      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-outline-variant bg-surface py-12 px-6 text-center space-y-3"
        >
          <span className="material-symbols-outlined text-4xl text-error">error_outline</span>
          <p className="text-sm font-medium text-on-surface">{error}</p>
          <button
            type="button"
            onClick={() => void loadUnassigned()}
            className="rounded-lg border border-outline-variant px-4 py-2 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-outline-variant bg-surface py-16 text-center space-y-2 text-on-surface-variant">
          <span className="material-symbols-outlined animate-spin text-3xl text-primary">
            progress_activity
          </span>
          <p className="text-sm">Đang tải danh sách học viên chưa xếp lớp…</p>
        </div>
      ) : groupedByCourse.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant bg-surface py-16 px-6 text-center space-y-2">
          <span className="material-symbols-outlined text-5xl text-emerald-500">
            task_alt
          </span>
          <p className="text-base font-semibold text-on-surface">
            Tất cả học viên đã ghi danh đều đã được xếp lớp!
          </p>
          <p className="text-sm text-on-surface-variant">
            {debouncedSearch.trim()
              ? 'Không có học viên chưa xếp lớp nào khớp với từ khóa tìm kiếm.'
              : 'Hiện không còn học viên nào ở trạng thái "Chưa xếp ca cụ thể".'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByCourse.map((group) => {
            const selectedIds = selectedByCourse[group.courseId] || []
            const selectedSet = new Set(selectedIds)
            const allChecked =
              group.students.length > 0 && group.students.every((s) => selectedSet.has(s.userId))
            const chosenScheduleId =
              targetScheduleByCourse[group.courseId] || group.openSchedules[0]?.id || ''
            const chosenSchedule =
              group.openSchedules.find((s) => s.id === chosenScheduleId) || null
            const notifyEmail = notifyEmailByCourse[group.courseId] !== false
            const isBusy = assigningCourseId === group.courseId

            return (
              <section
                key={group.courseId}
                className="rounded-2xl border border-outline-variant bg-surface overflow-hidden shadow-xs"
              >
                {/* Course Group Header + Bulk Assign Bar */}
                <div className="p-4 border-b border-outline-variant bg-surface-container-low/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-primary">
                        menu_book
                      </span>
                      <h3 className="text-sm font-bold text-on-surface">{group.courseTitle}</h3>
                      <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                        {group.students.length} chưa xếp lớp
                      </span>
                    </div>
                    {group.instructor && (
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Giảng viên khóa học: {group.instructor}
                      </p>
                    )}
                  </div>

                  {/* Target open schedule + Assign button */}
                  {group.openSchedules.length === 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                        Chưa có lớp học phần còn chỗ cho khóa này.
                      </span>
                      <button
                        type="button"
                        onClick={() => onCreateClassForCourse(group.courseId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary-container/60 px-3 py-1.5 text-xs font-semibold text-on-primary-container hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-[15px]">add</span>
                        Tạo lớp cho khóa này
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <select
                        value={chosenScheduleId}
                        onChange={(e) =>
                          setTargetScheduleByCourse((prev) => ({
                            ...prev,
                            [group.courseId]: e.target.value,
                          }))
                        }
                        aria-label={`Chọn lớp còn chỗ cho khóa ${group.courseTitle}`}
                        className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:outline-none focus:border-primary min-w-[240px]"
                      >
                        {group.openSchedules.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            {sc.code ? `[${sc.code}] ` : ''}
                            {sc.name} ({sc.days || 'Lịch học'} · {sc.time}) — còn {sc.availableSlots} chỗ
                            {!sc.isPublished ? ' [Nháp]' : ''}
                          </option>
                        ))}
                      </select>

                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface whitespace-nowrap cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyEmail}
                          onChange={(e) =>
                            setNotifyEmailByCourse((prev) => ({
                              ...prev,
                              [group.courseId]: e.target.checked,
                            }))
                          }
                          className="rounded border-outline-variant text-primary focus:ring-primary"
                        />
                        Gửi mail
                      </label>

                      <button
                        type="button"
                        disabled={selectedIds.length === 0 || isBusy}
                        onClick={() =>
                          void handleAssignCourseGroup(
                            group.courseId,
                            group.courseTitle,
                            group.openSchedules
                          )
                        }
                        className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {isBusy ? (
                          <span className="material-symbols-outlined animate-spin text-[15px]">
                            progress_activity
                          </span>
                        ) : (
                          <span className="material-symbols-outlined text-[16px]">group_add</span>
                        )}
                        Đưa vào lớp ({selectedIds.length})
                      </button>
                    </div>
                  )}
                </div>

                {/* Slot warning if selected > available */}
                {chosenSchedule && selectedIds.length > chosenSchedule.availableSlots && (
                  <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">warning</span>
                    Đang chọn {selectedIds.length} học viên nhưng lớp{' '}
                    <strong>{chosenSchedule.code || chosenSchedule.name}</strong> chỉ còn{' '}
                    <strong>{chosenSchedule.availableSlots}</strong> chỗ trống.
                  </div>
                )}

                {/* Students Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm min-w-[880px]">
                    <thead>
                      <tr className="bg-surface-container-low/40 border-b border-outline-variant text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                        <th className="px-4 py-2.5 w-10">
                          <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={() => toggleAllInCourse(group.courseId, group.students)}
                            aria-label={`Chọn tất cả học viên khóa ${group.courseTitle}`}
                            className="rounded border-outline-variant text-primary focus:ring-primary"
                          />
                        </th>
                        <th className="px-4 py-2.5">Học viên</th>
                        <th className="px-4 py-2.5">Email</th>
                        <th className="px-4 py-2.5">SĐT</th>
                        <th className="px-4 py-2.5">Khóa đã mua</th>
                        <th className="px-4 py-2.5 text-right">Ngày vào danh sách</th>
                        <th className="px-4 py-2.5 text-right">Đã chờ</th>
                        <th className="px-4 py-2.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {group.students.map((st) => {
                        const checked = selectedSet.has(st.userId)
                        return (
                          <tr
                            key={st.enrollmentId}
                            onClick={() => toggleStudent(group.courseId, st.userId)}
                            className={`cursor-pointer transition-colors ${
                              checked
                                ? 'bg-primary-container/30'
                                : 'hover:bg-surface-container-low/60'
                            }`}
                          >
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleStudent(group.courseId, st.userId)}
                                aria-label={`Chọn học viên ${st.name}`}
                                className="rounded border-outline-variant text-primary focus:ring-primary"
                              />
                            </td>
                            <td className="px-4 py-3 font-semibold text-on-surface">{st.name}</td>
                            <td className="px-4 py-3 text-on-surface-variant">{st.email}</td>
                            <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                              {st.phone || '—'}
                            </td>
                            <td className="px-4 py-3 text-on-surface">{st.courseTitle}</td>
                            <td className="px-4 py-3 text-right text-on-surface-variant tabular-nums">
                              {formatDateVi(st.enrolledAt)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-amber-800 dark:text-amber-200 tabular-nums whitespace-nowrap">
                              {typeof st.waitingDays === 'number' ? `${st.waitingDays} ngày` : '—'}
                            </td>
                            <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={assigningCourseId === group.courseId}
                                onClick={() =>
                                  group.openSchedules.length
                                    ? void handleAssignCourseGroup(group.courseId, group.courseTitle, group.openSchedules, st)
                                    : onCreateClassForCourse(group.courseId)
                                }
                                className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                              >
                                {group.openSchedules.length ? 'Xếp lớp' : 'Tạo lớp'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
