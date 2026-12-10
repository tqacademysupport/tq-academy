'use client'

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  AdminScheduleItem,
  AdminTimetableResponse,
  AssignStudentsResponse,
  CourseBrief,
  OpenScheduleBrief,
  PublishFilterValue,
  SCHEDULE_STATUS_META,
  ScheduleListResponse,
  TimetableSession,
  UnassignedStudentRow,
  UnassignedStudentsResponse,
  addDaysIso,
  apiFetch,
  buildWeekDays,
  formatDateVi,
  formatEmailSummaryText,
  getMondayOfWeekIso,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getTodayVnIso,
  invalidateAllScheduleCaches,
  isScheduleNeedingClassAssignment,
} from './types'
import ScheduleFormDrawer from './ScheduleFormDrawer'
import ClassDetailDrawer from './ClassDetailDrawer'
import SessionDetailModal from './SessionDetailModal'
import PublishPreviewModal from './PublishPreviewModal'
import QuickAddSessionModal from './QuickAddSessionModal'

type WorkspaceTab = 'classes' | 'timetable' | 'waiting'
type WaitingStatusFilter = 'ALL' | 'NO_CLASS' | 'NO_SHIFT' | 'ASSIGNED'

const PUBLISH_FILTER_OPTIONS: { value: PublishFilterValue; label: string }[] = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'PUBLISHED', label: 'Đã công bố' },
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'FULL', label: 'Đã đầy' },
  { value: 'CANCELLED', label: 'Đã hủy' },
]

function resolveTabFromQuery(tabParam: string | null): WorkspaceTab {
  if (tabParam === 'timetable' || tabParam === 'waiting' || tabParam === 'classes') {
    return tabParam
  }
  return 'classes'
}

function InstructorScheduleWorkspaceInner() {
  const searchParams = useSearchParams()
  const urlCourseId = searchParams.get('courseId') || ''
  const urlTab = searchParams.get('tab')

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => resolveTabFromQuery(urlTab))

  // Top toolbar filters
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL')
  const [courseFilter, setCourseFilter] = useState<string>(() => urlCourseId || 'ALL')
  const [scheduleFilter, setScheduleFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<PublishFilterValue>('ALL')
  const [onlyNeedsClassAssignment, setOnlyNeedsClassAssignment] = useState(false)

  // Sync URL query params when navigating directly from Admin Courses ("Xếp lịch" / "Quản lý lịch học")
  useEffect(() => {
    if (urlTab === 'timetable' || urlTab === 'waiting' || urlTab === 'classes') {
      setActiveTab(urlTab)
    }
  }, [urlTab])

  useEffect(() => {
    if (urlCourseId) {
      setCourseFilter(urlCourseId)
      setScheduleFilter('ALL')
    }
  }, [urlCourseId])

  // Reference options from server
  const [semesters, setSemesters] = useState<string[]>([])
  const [courses, setCourses] = useState<CourseBrief[]>([])
  const [allSchedulesRef, setAllSchedulesRef] = useState<AdminScheduleItem[]>([])

  // Global feedback toast
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  // TAB 1: Classes state
  const [schedules, setSchedules] = useState<AdminScheduleItem[]>([])
  const [schedulesTotal, setSchedulesTotal] = useState(0)
  const [schedulesLoading, setSchedulesLoading] = useState(true)
  const [schedulesLoaded, setSchedulesLoaded] = useState(false)
  const [schedulesError, setSchedulesError] = useState<string | null>(null)

  // TAB 2: Timetable state
  const todayVn = useMemo(() => getTodayVnIso(), [])
  const [weekStart, setWeekStart] = useState<string>(() => getMondayOfWeekIso(getTodayVnIso()))
  const [timetable, setTimetable] = useState<AdminTimetableResponse | null>(null)
  const [timetableLoading, setTimetableLoading] = useState(true)
  const [timetableLoaded, setTimetableLoaded] = useState(false)
  const [timetableError, setTimetableError] = useState<string | null>(null)

  // TAB 3: Waiting students state
  const [waitingSearch, setWaitingSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [waitingStatusFilter, setWaitingStatusFilter] = useState<WaitingStatusFilter>('ALL')
  const [waitingData, setWaitingData] = useState<UnassignedStudentsResponse | null>(null)
  const [waitingLoading, setWaitingLoading] = useState(true)
  const [waitingLoaded, setWaitingLoaded] = useState(false)
  const [waitingError, setWaitingError] = useState<string | null>(null)
  const [selectedWaitingKeys, setSelectedWaitingKeys] = useState<Set<string>>(new Set())
  const [batchTargetScheduleId, setBatchTargetScheduleId] = useState('')
  const [batchNotifyEmail, setBatchNotifyEmail] = useState(true)
  const [batchAssigning, setBatchAssigning] = useState(false)
  const [batchResult, setBatchResult] = useState<AssignStudentsResponse | null>(null)

  // Single-student quick assign/change modal
  const [quickAssignRow, setQuickAssignRow] = useState<UnassignedStudentRow | null>(null)
  const [quickTargetScheduleId, setQuickTargetScheduleId] = useState('')
  const [quickNotifyEmail, setQuickNotifyEmail] = useState(true)
  const [quickAssigning, setQuickAssigning] = useState(false)
  const [quickAssignError, setQuickAssignError] = useState<string | null>(null)

  // Drawers & Modals
  const [formDrawerOpen, setFormDrawerOpen] = useState(false)
  const [formDrawerMode, setFormDrawerMode] = useState<'create' | 'edit'>('create')
  const [editingSchedule, setEditingSchedule] = useState<AdminScheduleItem | null>(null)
  const [selectedClassDetail, setSelectedClassDetail] = useState<AdminScheduleItem | null>(null)
  const [selectedSession, setSelectedSession] = useState<TimetableSession | null>(null)
  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishTargetIds, setPublishTargetIds] = useState<string[] | undefined>(undefined)
  const [publishScopeLabel, setPublishScopeLabel] = useState<string | undefined>(undefined)

  // Quick Add Session Modal state
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddDate, setQuickAddDate] = useState<string>('')
  const [quickAddStartTime, setQuickAddStartTime] = useState<string>('')
  const [quickAddEndTime, setQuickAddEndTime] = useState<string>('')

  // Debounce search input for Tab 3
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(waitingSearch.trim()), 280)
    return () => window.clearTimeout(timer)
  }, [waitingSearch])

  const filterParams = useMemo(() => {
    const publishStatus =
      statusFilter === 'DRAFT' || statusFilter === 'PUBLISHED' ? statusFilter : ''
    const status =
      statusFilter === 'OPEN' || statusFilter === 'FULL' || statusFilter === 'CANCELLED'
        ? statusFilter
        : ''
    return { publishStatus, status }
  }, [statusFilter])

  // Load Tab 1: Classes
  const loadSchedules = useCallback(async () => {
    setSchedulesLoading(true)
    setSchedulesError(null)
    try {
      const params = new URLSearchParams()
      if (semesterFilter !== 'ALL') params.set('semester', semesterFilter)
      if (courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (scheduleFilter !== 'ALL') params.set('scheduleId', scheduleFilter)
      if (filterParams.publishStatus) params.set('publishStatus', filterParams.publishStatus)
      if (filterParams.status) params.set('status', filterParams.status)
      params.set('page', '1')
      params.set('pageSize', '50')

      const data = await apiFetch<ScheduleListResponse>(
        `/api/admin/schedules?${params.toString()}`
      )
      const items = Array.isArray(data.items) ? data.items : []
      setSchedules(items)
      setSchedulesTotal(typeof data.total === 'number' ? data.total : items.length)
      if (Array.isArray(data.semesters)) setSemesters(data.semesters)
      if (Array.isArray(data.courses)) setCourses(data.courses)
      if (
        semesterFilter === 'ALL' &&
        courseFilter === 'ALL' &&
        scheduleFilter === 'ALL' &&
        statusFilter === 'ALL'
      ) {
        setAllSchedulesRef(items)
      } else if (allSchedulesRef.length === 0 && items.length > 0) {
        setAllSchedulesRef(items)
      }
      setSchedulesLoaded(true)
    } catch (err) {
      setSchedulesError(err instanceof Error ? err.message : 'Không thể tải danh sách lớp học phần.')
    } finally {
      setSchedulesLoading(false)
    }
  }, [semesterFilter, courseFilter, scheduleFilter, filterParams, statusFilter, allSchedulesRef.length])

  // Load Tab 2: Timetable
  const loadTimetable = useCallback(async () => {
    setTimetableLoading(true)
    setTimetableError(null)
    try {
      const params = new URLSearchParams()
      params.set('weekStart', weekStart)
      if (semesterFilter !== 'ALL') params.set('semester', semesterFilter)
      if (courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (scheduleFilter !== 'ALL') params.set('scheduleId', scheduleFilter)
      if (filterParams.publishStatus) params.set('publishStatus', filterParams.publishStatus)

      const data = await apiFetch<AdminTimetableResponse>(
        `/api/admin/schedules/timetable?${params.toString()}`
      )
      setTimetable(data)
      setTimetableLoaded(true)
    } catch (err) {
      setTimetableError(err instanceof Error ? err.message : 'Không thể tải thời khóa biểu tuần.')
    } finally {
      setTimetableLoading(false)
    }
  }, [weekStart, semesterFilter, courseFilter, scheduleFilter, filterParams.publishStatus])

  // Load Tab 3: Waiting Students
  const loadWaitingStudents = useCallback(async () => {
    setWaitingLoading(true)
    setWaitingError(null)
    try {
      const params = new URLSearchParams()
      if (courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (debouncedSearch) params.set('search', debouncedSearch)
      params.set('includeAssigned', 'true')

      const data = await apiFetch<UnassignedStudentsResponse>(
        `/api/admin/schedules/unassigned-students?${params.toString()}`
      )
      setWaitingData(data)
      setWaitingLoaded(true)
    } catch (err) {
      setWaitingError(
        err instanceof Error ? err.message : 'Không thể tải danh sách học viên chờ xếp.'
      )
    } finally {
      setWaitingLoading(false)
    }
  }, [courseFilter, debouncedSearch])

  // Always load classes so filters (semesters, courses, schedules) stay hydrated
  useEffect(() => {
    void loadSchedules()
  }, [loadSchedules])

  useEffect(() => {
    if (activeTab === 'timetable') {
      void loadTimetable()
    }
  }, [activeTab, loadTimetable])

  useEffect(() => {
    if (activeTab === 'waiting') {
      void loadWaitingStudents()
    }
  }, [activeTab, loadWaitingStudents])

  const refreshActiveViews = useCallback(() => {
    void loadSchedules()
    if (activeTab === 'timetable' || timetableLoaded) {
      void loadTimetable()
    }
    if (activeTab === 'waiting' || waitingLoaded) {
      void loadWaitingStudents()
    }
  }, [activeTab, loadSchedules, loadTimetable, loadWaitingStudents, timetableLoaded, waitingLoaded])

  // Dropdown options for Lớp học phần filter
  const scheduleFilterOptions = useMemo(() => {
    const source = allSchedulesRef.length > 0 ? allSchedulesRef : schedules
    return source.filter((item) => {
      if (semesterFilter !== 'ALL' && item.semester !== semesterFilter) return false
      if (courseFilter !== 'ALL' && item.courseId !== courseFilter) return false
      return true
    })
  }, [allSchedulesRef, schedules, semesterFilter, courseFilter])

  const allKnownSchedules = useMemo(() => {
    const map = new Map<string, AdminScheduleItem>()
    for (const item of allSchedulesRef) map.set(item.id, item)
    for (const item of schedules) map.set(item.id, item)
    return Array.from(map.values())
  }, [allSchedulesRef, schedules])

  const scheduleByIdMap = useMemo(() => {
    const map = new Map<string, AdminScheduleItem>()
    for (const item of allKnownSchedules) map.set(item.id, item)
    return map
  }, [allKnownSchedules])

  const needsAssignmentCount = useMemo(
    () => schedules.filter((item) => isScheduleNeedingClassAssignment(item)).length,
    [schedules]
  )

  useEffect(() => {
    if (needsAssignmentCount === 0 && onlyNeedsClassAssignment) {
      setOnlyNeedsClassAssignment(false)
    }
  }, [needsAssignmentCount, onlyNeedsClassAssignment])

  const displayedSchedules = useMemo(
    () =>
      onlyNeedsClassAssignment
        ? schedules.filter((item) => isScheduleNeedingClassAssignment(item))
        : schedules,
    [schedules, onlyNeedsClassAssignment]
  )

  const hasFilters =
    semesterFilter !== 'ALL' ||
    courseFilter !== 'ALL' ||
    scheduleFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    onlyNeedsClassAssignment

  const resetFilters = () => {
    setSemesterFilter('ALL')
    setCourseFilter('ALL')
    setScheduleFilter('ALL')
    setStatusFilter('ALL')
    setOnlyNeedsClassAssignment(false)
  }

  // Timetable days & grouped sessions
  const weekDays = useMemo(() => {
    if (timetable?.days && timetable.days.length === 7) return timetable.days
    return buildWeekDays(weekStart)
  }, [timetable, weekStart])

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, TimetableSession[]>()
    for (const day of weekDays) map.set(day.date, [])
    for (const sess of timetable?.sessions || []) {
      const dateKey = getSessionDateIso(sess)
      const list = map.get(dateKey) || []
      list.push(sess)
      map.set(dateKey, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    }
    return map
  }, [timetable, weekDays])

  // Tab 3 filtered rows & batch schedule options
  const waitingStudentsList = useMemo(() => {
    const all = waitingData?.students || []
    if (waitingStatusFilter === 'ALL') return all
    return all.filter((s) => s.assignmentStatus === waitingStatusFilter)
  }, [waitingData, waitingStatusFilter])

  const selectedWaitingRows = useMemo(
    () => waitingStudentsList.filter((r) => selectedWaitingKeys.has(r.enrollmentId || `${r.userId}:${r.courseId}`)),
    [waitingStudentsList, selectedWaitingKeys]
  )

  const batchAvailableSchedules = useMemo(() => {
    const map = new Map<string, OpenScheduleBrief & { courseTitle?: string }>()
    const selectedCourseIds = new Set(selectedWaitingRows.map((r) => r.courseId))

    const addFromRow = (row: UnassignedStudentRow) => {
      for (const sc of row.openSchedules || []) {
        if (!map.has(sc.id)) {
          map.set(sc.id, { ...sc, courseTitle: row.courseTitle })
        }
      }
    }

    if (selectedWaitingRows.length > 0) {
      selectedWaitingRows.forEach(addFromRow)
    }

    if (waitingData?.openSchedulesByCourse) {
      for (const [cid, list] of Object.entries(waitingData.openSchedulesByCourse)) {
        if (selectedCourseIds.size > 0 && !selectedCourseIds.has(cid)) continue
        const cTitle = courses.find((c) => c.id === cid)?.title
        for (const sc of list || []) {
          if (!map.has(sc.id)) {
            map.set(sc.id, { ...sc, courseTitle: cTitle })
          }
        }
      }
    }

    if (map.size === 0) {
      for (const sc of allSchedulesRef.length > 0 ? allSchedulesRef : schedules) {
        if (sc.status === 'CANCELLED' || sc.status === 'COMPLETED') continue
        if (selectedCourseIds.size > 0 && !selectedCourseIds.has(sc.courseId)) continue
        map.set(sc.id, {
          id: sc.id,
          courseId: sc.courseId,
          code: sc.code,
          name: sc.name,
          days: sc.days,
          time: sc.time,
          enrolledCount: sc.enrolledCount,
          maxStudents: sc.maxStudents,
          availableSlots: sc.availableSlots,
          courseTitle: sc.course?.title,
        })
      }
    }

    return Array.from(map.values())
  }, [selectedWaitingRows, waitingData, courses, allSchedulesRef, schedules])

  // Actions
  const openCreateClass = () => {
    setFormDrawerMode('create')
    setEditingSchedule(null)
    setFormDrawerOpen(true)
  }

  const openEditClass = (item: AdminScheduleItem) => {
    setFormDrawerMode('edit')
    setEditingSchedule(item)
    setFormDrawerOpen(true)
  }

  const openQuickAddSession = (options?: {
    date?: string
    startTime?: string
    endTime?: string
  }) => {
    setQuickAddDate(options?.date || todayVn)
    setQuickAddStartTime(options?.startTime || '')
    setQuickAddEndTime(options?.endTime || '')
    setQuickAddOpen(true)
  }

  const openEditClassFromSession = (sess: TimetableSession) => {
    const matched = scheduleByIdMap.get(sess.scheduleId)
    if (matched) {
      openEditClass(matched)
      return
    }
    // Safe fallback preserving date/time/Meet link if full schedule list hasn't hydrated yet
    openEditClass({
      id: sess.scheduleId,
      courseId: sess.courseId || (courseFilter !== 'ALL' ? courseFilter : ''),
      code: sess.scheduleCode || sess.code || '',
      name: sess.scheduleName || sess.name || sess.courseTitle || 'Ca học cũ',
      semester: sess.semester || semesters[0] || 'HK1-2026',
      shiftType: sess.shiftType || 'TOI',
      days: '',
      time: sess.time || '',
      room: sess.room || '',
      meetLink: sess.meetLink || '',
      instructorName: sess.instructorName || sess.effectiveInstructor || '',
      maxStudents: sess.maxStudents || 30,
      enrolledCount: sess.enrolledCount || 0,
      availableSlots: Math.max(0, (sess.maxStudents || 30) - (sess.enrolledCount || 0)),
      status: 'OPEN',
      isPublished: Boolean(sess.isPublished),
      needsClassAssignment: true,
      note: sess.note || '',
    })
  }

  const openPublishModalForScope = (targetIds?: string[], label?: string) => {
    setPublishTargetIds(targetIds)
    setPublishScopeLabel(label)
    setPublishModalOpen(true)
  }

  const toggleWaitingKey = (key: string) => {
    setSelectedWaitingKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleToggleAllWaiting = () => {
    const allKeys = waitingStudentsList.map((r) => r.enrollmentId || `${r.userId}:${r.courseId}`)
    const allSelected = allKeys.length > 0 && allKeys.every((k) => selectedWaitingKeys.has(k))
    setSelectedWaitingKeys(allSelected ? new Set() : new Set(allKeys))
  }

  const handleBatchAssign = async () => {
    if (!batchTargetScheduleId || selectedWaitingRows.length === 0) return
    const uniqueUserIds = Array.from(new Set(selectedWaitingRows.map((r) => r.userId)))
    setBatchAssigning(true)
    setBatchResult(null)
    setToast(null)
    try {
      const res = await apiFetch<AssignStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(batchTargetScheduleId)}/assign-students`,
        {
          method: 'POST',
          body: {
            userIds: uniqueUserIds,
            notifyEmail: batchNotifyEmail,
          },
        }
      )
      setBatchResult(res)
      setSelectedWaitingKeys(new Set())
      invalidateAllScheduleCaches()
      refreshActiveViews()
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xếp hàng loạt học viên.',
      })
    } finally {
      setBatchAssigning(false)
    }
  }

  const openQuickAssign = (row: UnassignedStudentRow) => {
    setQuickAssignRow(row)
    setQuickAssignError(null)
    setQuickNotifyEmail(true)
    const fallbackOpen = row.openSchedules?.[0]?.id || ''
    setQuickTargetScheduleId(row.assignedScheduleIds?.[0] || fallbackOpen)
  }

  const handleQuickAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickAssignRow || !quickTargetScheduleId) {
      setQuickAssignError('Vui lòng chọn lớp học phần muốn xếp.')
      return
    }
    setQuickAssigning(true)
    setQuickAssignError(null)
    try {
      const res = await apiFetch<AssignStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(quickTargetScheduleId)}/assign-students`,
        {
          method: 'POST',
          body: {
            userIds: [quickAssignRow.userId],
            notifyEmail: quickNotifyEmail,
          },
        }
      )
      if (res.skipped?.length > 0 && res.assignedCount === 0) {
        setQuickAssignError(res.skipped[0].reason || 'Không thể xếp học viên vào lớp đã chọn.')
        return
      }
      setQuickAssignRow(null)
      setToast({
        tone: 'success',
        text: `Đã xếp ${quickAssignRow.name} vào lớp thành công.${
          res.emailSummary ? ` (${formatEmailSummaryText(res.emailSummary)})` : ''
        }`,
      })
      invalidateAllScheduleCaches()
      refreshActiveViews()
    } catch (err) {
      setQuickAssignError(err instanceof Error ? err.message : 'Không thể xếp ca cho học viên.')
    } finally {
      setQuickAssigning(false)
    }
  }

  const waitingBadgeCount = waitingData?.summary?.totalWaiting

  return (
    <div className="space-y-5">
      {/* Page Header — single clean H1 + 2 actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-on-surface">
            Xếp lịch &amp; Thời khóa biểu
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Quản lý lớp học phần, điều phối thời khóa biểu tuần, điểm danh và xếp học viên theo chuẩn học vụ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openQuickAddSession()}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold shadow-sm"
          >
            <span className="material-symbols-outlined text-[18px]">event_available</span>
            + Thêm buổi học
          </button>
          <button
            type="button"
            onClick={openCreateClass}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-xs sm:text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Tạo lớp học phần
          </button>
          <button
            type="button"
            onClick={() => openPublishModalForScope(undefined, undefined)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#146B34]/30 dark:border-emerald-500/40 bg-[#E6F5F0] dark:bg-emerald-950/40 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#146B34] dark:text-emerald-300 hover:bg-[#d5efe6] dark:hover:bg-emerald-950/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">publish</span>
            Công bố lịch
          </button>
        </div>
      </div>

      {/* Global Feedback Banner */}
      {toast && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Compact Top Filter Toolbar */}
      <div className="rounded-2xl border border-outline-variant bg-surface p-3.5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
              Đợt khai giảng
            </label>
            <select
              value={semesterFilter}
              onChange={(e) => {
                setSemesterFilter(e.target.value)
                setScheduleFilter('ALL')
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">Tất cả đợt khai giảng</option>
              {semesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
              Khóa học
            </label>
            <select
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value)
                setScheduleFilter('ALL')
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">Tất cả khóa học</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
              Lớp học phần
            </label>
            <select
              value={scheduleFilter}
              onChange={(e) => setScheduleFilter(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">Tất cả lớp học phần</option>
              {scheduleFilterOptions.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.code ? `[${sc.code}] ` : ''}
                  {sc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-on-surface-variant mb-1">
              Trạng thái lịch
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PublishFilterValue)}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {PUBLISH_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Xóa bộ lọc"
                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container/60 text-on-surface-variant hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[17px]">filter_alt_off</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main 3 Tabs Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-outline-variant">
        {(
          [
            {
              id: 'classes',
              label: 'Lớp học phần',
              icon: 'class',
              badge: schedulesLoaded ? schedulesTotal : undefined,
            },
            {
              id: 'timetable',
              label: 'Thời khóa biểu',
              icon: 'calendar_view_week',
            },
            {
              id: 'waiting',
              label: 'Học viên chờ xếp',
              icon: 'person_add',
              badge: typeof waitingBadgeCount === 'number' ? waitingBadgeCount : undefined,
              highlight: (waitingBadgeCount ?? 0) > 0,
            },
          ] as {
            id: WorkspaceTab
            label: string
            icon: string
            badge?: number
            highlight?: boolean
          }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
            <span>{tab.label}</span>
            {typeof tab.badge === 'number' && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  tab.highlight
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    : activeTab === tab.id
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: LỚP HỌC PHẦN ==================== */}
      {activeTab === 'classes' && (
        <div className="rounded-2xl border border-outline-variant bg-surface overflow-hidden shadow-sm">
          {schedulesLoading || !schedulesLoaded ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl border border-outline-variant/60 bg-surface-container/50 animate-pulse"
                />
              ))}
            </div>
          ) : schedulesError ? (
            <div className="p-10 text-center space-y-3">
              <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
              <p className="text-sm font-semibold text-on-surface">{schedulesError}</p>
              <button
                type="button"
                onClick={loadSchedules}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                Thử lại
              </button>
            </div>
          ) : schedules.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-on-surface-variant/60">
                calendar_today
              </span>
              <h2 className="text-base font-bold text-on-surface">
                {hasFilters ? 'Không tìm thấy lớp học phần phù hợp' : 'Chưa có lớp học phần nào'}
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto">
                {hasFilters
                  ? 'Hãy điều chỉnh hoặc xóa bộ lọc phía trên để xem toàn bộ lớp học phần.'
                  : 'Tạo lớp học phần đầu tiên để thiết lập khung giờ cố định, xếp học viên và công bố thời khóa biểu.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Xóa bộ lọc
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreateClass}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  Tạo lớp học phần
                </button>
              </div>
            </div>
          ) : (
            <>
              {needsAssignmentCount > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] shrink-0 text-amber-600 dark:text-amber-400">
                      warning
                    </span>
                    <p className="leading-relaxed">
                      Có <strong>{needsAssignmentCount}</strong> ca học cũ chưa có đủ mã lớp hoặc lịch chuẩn (<strong>Cần gán lớp</strong>). Bấm <strong>Gán lớp</strong> để cập nhật mà không làm mất ngày giờ/Link Meet cũ.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyNeedsClassAssignment((v) => !v)}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      onlyNeedsClassAssignment
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-amber-300 dark:border-amber-500/40 bg-surface text-amber-900 dark:text-amber-200 hover:bg-amber-100/70'
                    }`}
                  >
                    {onlyNeedsClassAssignment
                      ? 'Hiện tất cả lớp'
                      : `Chỉ xem ca cần gán lớp (${needsAssignmentCount})`}
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-outline-variant bg-surface-container/60 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">Mã lớp</th>
                      <th className="px-4 py-3">Khóa học</th>
                      <th className="px-4 py-3">Giảng viên</th>
                      <th className="px-4 py-3">Lịch học</th>
                      <th className="px-4 py-3">Sĩ số</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {displayedSchedules.map((item) => {
                      const opMeta = SCHEDULE_STATUS_META[item.status] || SCHEDULE_STATUS_META.OPEN
                      const needsAssignment = isScheduleNeedingClassAssignment(item)
                      const ratio =
                        item.maxStudents > 0
                          ? Math.min(100, Math.round((item.enrolledCount / item.maxStudents) * 100))
                          : 0
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedClassDetail(item)}
                          className={`cursor-pointer transition-colors ${
                            needsAssignment
                              ? 'bg-amber-50/35 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/25'
                              : 'hover:bg-surface-container/40'
                          }`}
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <div className="inline-flex items-center rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                                {item.code || '—'}
                              </div>
                              {needsAssignment && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-100/90 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                                  <span className="material-symbols-outlined text-[12px]">warning</span>
                                  Cần gán lớp
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-on-surface">
                              {item.name}
                            </div>
                            {item.semester && (
                              <div className="text-[11px] text-on-surface-variant">{item.semester}</div>
                            )}
                          </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-on-surface max-w-[240px]">
                            {item.course?.title || '—'}
                          </div>
                          {item.room && (
                            <div className="mt-0.5 text-xs text-on-surface-variant">{item.room}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs font-medium text-on-surface">
                          {item.effectiveInstructor ||
                            item.instructorName ||
                            item.course?.instructor ||
                            '—'}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="text-xs font-semibold text-on-surface">
                            {item.days || '—'}
                          </div>
                          <div className="text-xs tabular-nums text-primary font-medium mt-0.5">
                            {item.time || '—'}
                          </div>
                          {(item.startDate || item.endDate) && (
                            <div className="text-[11px] tabular-nums text-on-surface-variant mt-0.5">
                              {formatDateVi(item.startDate)} – {formatDateVi(item.endDate)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="text-xs font-bold tabular-nums text-on-surface">
                            {item.enrolledCount}/{item.maxStudents}
                          </div>
                          <div className="mt-1.5 h-1.5 w-20 overflow-hidden rounded-full bg-surface-container">
                            <div
                              className={`h-full rounded-full ${
                                ratio >= 100
                                  ? 'bg-amber-500'
                                  : ratio >= 80
                                    ? 'bg-[#3385F0]'
                                    : 'bg-[#099F69]'
                              }`}
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                item.isPublished
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.isPublished ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              {item.isPublished ? 'Đã công bố' : 'Bản nháp'}
                            </span>
                            {item.status !== 'OPEN' && (
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${opMeta.badgeClass}`}
                              >
                                {opMeta.label}
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="px-4 py-3.5 align-top text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {needsAssignment && (
                              <button
                                type="button"
                                onClick={() => openEditClass(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60"
                              >
                                <span className="material-symbols-outlined text-[14px]">edit_note</span>
                                Gán lớp
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedClassDetail(item)}
                              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                            >
                              Chi tiết
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditClass(item)}
                              title="Chỉnh sửa lớp"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                            {!item.isPublished && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPublishModalForScope(
                                    [item.id],
                                    `Công bố riêng lớp ${item.code ? `[${item.code}] ` : ''}${item.name}`
                                  )
                                }
                                title="Công bố lớp này"
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  publish
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: THỜI KHÓA BIỂU ==================== */}
      {activeTab === 'timetable' && (
        <div className="space-y-4">
          {/* Week Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface px-4 py-3 shadow-sm">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                Tuần trước
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeekIso(todayVn))}
                className="rounded-xl border border-primary/30 bg-primary-container/60 px-3 py-1.5 text-xs font-bold text-on-primary-container hover:bg-primary-container"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Tuần sau
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-on-surface tabular-nums">
                Tuần {formatDateVi(weekDays[0]?.date)} – {formatDateVi(weekDays[6]?.date)}
              </span>
              <span className="rounded-md bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                Giờ Việt Nam (UTC+7)
              </span>
            </div>
          </div>

          {timetableLoading || !timetableLoaded ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div
                  key={i}
                  className="h-64 rounded-2xl border border-outline-variant bg-surface-container/50 animate-pulse"
                />
              ))}
            </div>
          ) : timetableError ? (
            <div className="rounded-2xl border border-outline-variant bg-surface p-10 text-center space-y-3">
              <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
              <p className="text-sm font-semibold text-on-surface">{timetableError}</p>
              <button
                type="button"
                onClick={loadTimetable}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {weekDays.map((day) => {
                  const isToday = day.date === todayVn
                  const daySessions = sessionsByDate.get(day.date) || []
                  return (
                    <div
                      key={day.date}
                      className={`flex min-h-[220px] flex-col rounded-2xl border overflow-hidden ${
                        isToday
                          ? 'border-primary ring-1 ring-primary/30 bg-surface'
                          : 'border-outline-variant bg-surface'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between gap-1 px-3 py-2.5 border-b ${
                          isToday
                            ? 'bg-primary-container/70 border-primary/25 text-on-primary-container'
                            : 'bg-surface-container/60 border-outline-variant text-on-surface'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold truncate">{day.weekday}</span>
                          <span className="text-xs font-semibold tabular-nums opacity-85">
                            {day.shortDate}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openQuickAddSession({ date: day.date })}
                          title={`Thêm buổi học ngày ${day.shortDate}`}
                          aria-label={`Thêm buổi học ngày ${day.shortDate}`}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors ${
                            isToday
                              ? 'hover:bg-primary/20 text-on-primary-container'
                              : 'hover:bg-surface text-on-surface-variant hover:text-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                        </button>
                      </div>
                      <div className="flex flex-1 flex-col p-2 gap-2">
                        {daySessions.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => openQuickAddSession({ date: day.date })}
                            className="group flex flex-1 min-h-[140px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-outline-variant/80 bg-surface-container/20 px-2 py-4 text-center text-[11px] text-on-surface-variant/75 hover:border-primary/60 hover:bg-primary-container/25 hover:text-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px] opacity-70 group-hover:opacity-100">
                              add_circle
                            </span>
                            <span className="font-semibold">+ Thêm buổi</span>
                            <span className="text-[10px] opacity-75">Bấm để xếp nhanh</span>
                          </button>
                        ) : (
                          <>
                            <div className="space-y-2 flex-1">
                              {daySessions.map((sess, idx) => {
                                const badge = getSessionBadgeInfo(sess)
                                const linkedSchedule = scheduleByIdMap.get(sess.scheduleId)
                                const needsAssignment = Boolean(
                                  sess.needsClassAssignment ||
                                    (!sess.scheduleCode?.trim() && !sess.code?.trim()) ||
                                    (linkedSchedule &&
                                      isScheduleNeedingClassAssignment(linkedSchedule))
                                )
                                const key =
                                  sess.id ||
                                  sess.sessionId ||
                                  `${sess.scheduleId}-${day.date}-${sess.time}-${idx}`
                                return (
                                  <div
                                    key={key}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => setSelectedSession(sess)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault()
                                        setSelectedSession(sess)
                                      }
                                    }}
                                    className={`w-full cursor-pointer rounded-xl border p-2.5 text-left transition-all hover:shadow-md hover:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/50 ${badge.cardAccentClass}`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-mono text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5] truncate">
                                        {getSessionCode(sess)}
                                      </span>
                                      {badge.label && (
                                        <span
                                          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${badge.badgeClass}`}
                                        >
                                          {badge.label}
                                        </span>
                                      )}
                                    </div>
                                    {needsAssignment && (
                                      <div className="mt-1 flex items-center justify-between gap-1">
                                        <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-100/90 dark:bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                                          <span className="material-symbols-outlined text-[11px]">
                                            warning
                                          </span>
                                          Cần gán lớp
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            openEditClassFromSession(sess)
                                          }}
                                          className="rounded-md bg-amber-600/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-600/25"
                                        >
                                          Gán lớp
                                        </button>
                                      </div>
                                    )}
                                    <div
                                      className={`mt-1 text-xs font-semibold text-on-surface line-clamp-2 ${
                                        badge.kind === 'CANCELLED' ? 'line-through opacity-75' : ''
                                      }`}
                                    >
                                      {sess.courseTitle}
                                    </div>
                                    <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium tabular-nums text-on-surface-variant">
                                      <span className="material-symbols-outlined text-[13px]">
                                        schedule
                                      </span>
                                      <span>{sess.time}</span>
                                    </div>
                                    {sess.room && (
                                      <div className="mt-0.5 truncate text-[10px] text-on-surface-variant">
                                        {sess.room}
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => openQuickAddSession({ date: day.date })}
                              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-outline-variant bg-surface-container/25 px-2 py-1.5 text-[11px] font-semibold text-on-surface-variant hover:border-primary/60 hover:bg-primary-container/30 hover:text-primary transition-colors"
                            >
                              <span className="material-symbols-outlined text-[14px]">add</span>
                              <span>Thêm buổi</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {(timetable?.sessions?.length ?? 0) === 0 && (
                <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-5 text-center text-xs text-on-surface-variant">
                  Không có buổi học nào trong tuần {formatDateVi(weekDays[0]?.date)} –{' '}
                  {formatDateVi(weekDays[6]?.date)} theo bộ lọc hiện tại. Bấm{' '}
                  <strong>+ Thêm buổi</strong> ngay trên cột ngày, hoặc chọn{' '}
                  <strong>Tuần trước</strong> / <strong>Tuần sau</strong> để xem các tuần khác.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 3: HỌC VIÊN CHỜ XẾP ==================== */}
      {activeTab === 'waiting' && (
        <div className="space-y-4">
          {/* Search + Status Filter Chips */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface p-3.5 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="search"
                value={waitingSearch}
                onChange={(e) => setWaitingSearch(e.target.value)}
                placeholder="Tìm học viên theo tên hoặc email..."
                className="w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    value: 'ALL',
                    label: 'Tất cả',
                    count: waitingData?.students?.length ?? 0,
                  },
                  {
                    value: 'NO_CLASS',
                    label: 'Chưa xếp lớp',
                    count: waitingData?.summary?.noClass ?? 0,
                  },
                  {
                    value: 'NO_SHIFT',
                    label: 'Chưa xếp ca',
                    count: waitingData?.summary?.noShift ?? 0,
                  },
                  {
                    value: 'ASSIGNED',
                    label: 'Đã xếp ca',
                    count: (waitingData?.students || []).filter(
                      (s) => s.assignmentStatus === 'ASSIGNED'
                    ).length,
                  },
                ] as { value: WaitingStatusFilter; label: string; count: number }[]
              ).map((pill) => (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => {
                    setWaitingStatusFilter(pill.value)
                    setSelectedWaitingKeys(new Set())
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    waitingStatusFilter === pill.value
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="tabular-nums opacity-80">({pill.count})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Batch Assign Action Bar */}
          {selectedWaitingRows.length > 0 && (
            <div className="rounded-2xl border border-primary/40 bg-primary-container/50 dark:bg-primary-container/30 p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-bold text-on-surface">
                  Đã chọn {selectedWaitingRows.length} học viên để xếp hàng loạt
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 lg:max-w-2xl justify-end">
                  <select
                    value={batchTargetScheduleId}
                    onChange={(e) => setBatchTargetScheduleId(e.target.value)}
                    className="flex-1 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-medium text-on-surface"
                  >
                    <option value="">-- Chọn lớp học phần đích --</option>
                    {batchAvailableSchedules.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.code ? `[${sc.code}] ` : ''}
                        {sc.name}
                        {sc.courseTitle ? ` — ${sc.courseTitle}` : ''} (
                        {sc.enrolledCount ?? 0}/{sc.maxStudents ?? 0} HV)
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchNotifyEmail}
                      onChange={(e) => setBatchNotifyEmail(e.target.checked)}
                      className="rounded border-outline-variant text-primary"
                    />
                    Gửi email
                  </label>
                  <button
                    type="button"
                    disabled={!batchTargetScheduleId || batchAssigning}
                    onClick={handleBatchAssign}
                    className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                  >
                    {batchAssigning
                      ? 'Đang xếp...'
                      : `Xếp hàng loạt (${selectedWaitingRows.length})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Batch Assign Detailed Result */}
          {batchResult && (
            <div className="rounded-2xl border border-outline-variant bg-surface p-4 space-y-3 text-xs shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm text-on-surface">
                  Kết quả xếp lớp hàng loạt
                </div>
                <button
                  type="button"
                  onClick={() => setBatchResult(null)}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  Đóng
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 space-y-1.5">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300">
                    Xếp thành công ({batchResult.assignedCount})
                  </div>
                  {batchResult.assigned?.length > 0 ? (
                    <ul className="space-y-1 text-emerald-900 dark:text-emerald-200">
                      {batchResult.assigned.map((a) => (
                        <li key={a.userId}>
                          {a.name} ({a.email})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-emerald-700/80 dark:text-emerald-300/80">
                      Không có học viên nào được xếp thêm.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1.5">
                  <div className="font-bold text-amber-900 dark:text-amber-300">
                    Bị bỏ qua / Vướng lịch ({batchResult.skipped?.length ?? 0})
                  </div>
                  {batchResult.skipped?.length > 0 ? (
                    <ul className="space-y-1 text-amber-900 dark:text-amber-200">
                      {batchResult.skipped.map((sk) => (
                        <li key={sk.userId}>
                          <strong>{sk.name}</strong> ({sk.email}) — {sk.reason}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-amber-800/80 dark:text-amber-300/80">
                      Không có học viên nào bị bỏ qua.
                    </p>
                  )}
                </div>
              </div>
              {batchResult.emailSummary && (
                <div className="text-on-surface-variant">
                  Trạng thái email: {formatEmailSummaryText(batchResult.emailSummary)}
                </div>
              )}
            </div>
          )}

          {/* Waiting Students Table */}
          <div className="rounded-2xl border border-outline-variant bg-surface overflow-hidden shadow-sm">
            {waitingLoading || !waitingLoaded ? (
              <div className="p-4 space-y-2.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-14 rounded-xl border border-outline-variant/60 bg-surface-container/50 animate-pulse"
                  />
                ))}
              </div>
            ) : waitingError ? (
              <div className="p-10 text-center space-y-3">
                <span className="material-symbols-outlined text-4xl text-rose-500">
                  error_outline
                </span>
                <p className="text-sm font-semibold text-on-surface">{waitingError}</p>
                <button
                  type="button"
                  onClick={loadWaitingStudents}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  Thử lại
                </button>
              </div>
            ) : waitingStudentsList.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <span className="material-symbols-outlined text-5xl text-on-surface-variant/60">
                  how_to_reg
                </span>
                <h2 className="text-base font-bold text-on-surface">
                  Không có học viên nào khớp điều kiện lọc
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  Thử đổi từ khóa tìm kiếm hoặc chuyển sang trạng thái khác để xem thêm học viên.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-outline-variant bg-surface-container/60 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả học viên"
                          checked={
                            waitingStudentsList.length > 0 &&
                            waitingStudentsList.every((r) =>
                              selectedWaitingKeys.has(r.enrollmentId || `${r.userId}:${r.courseId}`)
                            )
                          }
                          onChange={handleToggleAllWaiting}
                          className="rounded border-outline-variant text-primary focus:ring-primary"
                        />
                      </th>
                      <th className="px-4 py-3">Học viên</th>
                      <th className="px-4 py-3">Khóa học</th>
                      <th className="px-4 py-3">Trạng thái xếp</th>
                      <th className="px-4 py-3">Ca học hiện tại</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {waitingStudentsList.map((row) => {
                      const rowKey = row.enrollmentId || `${row.userId}:${row.courseId}`
                      const checked = selectedWaitingKeys.has(rowKey)
                      const isAssigned = row.assignmentStatus === 'ASSIGNED'
                      return (
                        <tr
                          key={rowKey}
                          className={
                            checked
                              ? 'bg-primary-container/30'
                              : 'hover:bg-surface-container/35 transition-colors'
                          }
                        >
                          <td className="px-4 py-3.5 align-top">
                            <input
                              type="checkbox"
                              aria-label={`Chọn ${row.name}`}
                              checked={checked}
                              onChange={() => toggleWaitingKey(rowKey)}
                              className="rounded border-outline-variant text-primary focus:ring-primary"
                            />
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="font-semibold text-on-surface">{row.name}</div>
                            <div className="text-xs text-on-surface-variant">
                              {row.email}
                              {row.phone ? ` · ${row.phone}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="text-xs font-semibold text-on-surface">
                              {row.courseTitle}
                            </div>
                            {row.enrolledAt && (
                              <div className="text-[11px] text-on-surface-variant">
                                Ghi danh: {formatDateVi(row.enrolledAt)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            {row.assignmentStatus === 'NO_CLASS' ? (
                              <span className="inline-flex rounded-full border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                Chưa xếp lớp
                              </span>
                            ) : row.assignmentStatus === 'NO_SHIFT' ? (
                              <span className="inline-flex rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                Chưa xếp ca
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                Đã xếp ca
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            {row.assignedSchedules && row.assignedSchedules.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {row.assignedSchedules.map((sc) => (
                                  <span
                                    key={sc.id}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 text-[11px] font-semibold text-[#2B71CC] dark:text-[#7DB1F5]"
                                  >
                                    {sc.code ? `${sc.code} · ` : ''}
                                    {sc.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-on-surface-variant">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right">
                            <button
                              type="button"
                              onClick={() => openQuickAssign(row)}
                              className={
                                isAssigned
                                  ? 'rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container'
                                  : 'btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold'
                              }
                            >
                              {isAssigned ? 'Đổi ca' : 'Xếp ca'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Assign / Change Shift Modal for single student */}
      {quickAssignRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={quickAssignRow.assignmentStatus === 'ASSIGNED' ? 'Đổi ca học' : 'Xếp ca học'}
        >
          <div
            className="fixed inset-0"
            onClick={() => setQuickAssignRow(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleQuickAssignSubmit}
            className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  {quickAssignRow.assignmentStatus === 'ASSIGNED'
                    ? 'Đổi ca học cho học viên'
                    : 'Xếp ca học cho học viên'}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {quickAssignRow.name} · {quickAssignRow.courseTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickAssignRow(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {quickAssignError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-800 dark:text-rose-200">
                {quickAssignError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Chọn lớp học phần
              </label>
              {(quickAssignRow.openSchedules?.length ?? 0) === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  Khóa học này hiện chưa có lớp học phần nào đang mở. Vui lòng tạo lớp học phần mới trước khi xếp ca.
                </div>
              ) : (
                <select
                  value={quickTargetScheduleId}
                  onChange={(e) => setQuickTargetScheduleId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="">-- Chọn lớp / ca học --</option>
                  {quickAssignRow.openSchedules.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.code ? `[${sc.code}] ` : ''}
                      {sc.name} ({sc.days || '—'} · {sc.time || '—'}) — Còn{' '}
                      {sc.availableSlots ?? Math.max(0, (sc.maxStudents ?? 0) - (sc.enrolledCount ?? 0))} chỗ
                    </option>
                  ))}
                </select>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={quickNotifyEmail}
                onChange={(e) => setQuickNotifyEmail(e.target.checked)}
                className="rounded border-outline-variant text-primary focus:ring-primary"
              />
              Gửi email thông báo lịch học cho học viên
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setQuickAssignRow(null)}
                className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  quickAssigning ||
                  !quickTargetScheduleId ||
                  (quickAssignRow.openSchedules?.length ?? 0) === 0
                }
                className="btn-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {quickAssigning ? 'Đang lưu...' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Class Drawer */}
      <ScheduleFormDrawer
        open={formDrawerOpen}
        mode={formDrawerMode}
        initialSchedule={editingSchedule}
        courses={courses}
        defaultCourseId={courseFilter !== 'ALL' ? courseFilter : ''}
        defaultSemester={semesterFilter !== 'ALL' ? semesterFilter : semesters[0] || 'HK1-2026'}
        onClose={() => setFormDrawerOpen(false)}
        onSaved={(_saved, msg) => {
          setToast({ tone: 'success', text: msg })
          refreshActiveViews()
        }}
      />

      {/* Class Detail Drawer */}
      <ClassDetailDrawer
        schedule={selectedClassDetail}
        onClose={() => setSelectedClassDetail(null)}
        onEdit={(sched) => {
          setSelectedClassDetail(null)
          openEditClass(sched)
        }}
        onPublishSingle={(sched) => {
          setSelectedClassDetail(null)
          openPublishModalForScope(
            [sched.id],
            `Công bố riêng lớp ${sched.code ? `[${sched.code}] ` : ''}${sched.name}`
          )
        }}
        onMutated={refreshActiveViews}
      />

      {/* Session Detail Modal (Tab 2) */}
      <SessionDetailModal
        session={selectedSession}
        onClose={() => setSelectedSession(null)}
        onMutated={refreshActiveViews}
      />

      {/* Quick Add Session Modal */}
      <QuickAddSessionModal
        open={quickAddOpen}
        schedules={allKnownSchedules}
        courses={courses}
        defaultCourseId={courseFilter !== 'ALL' ? courseFilter : ''}
        defaultSemester={semesterFilter !== 'ALL' ? semesterFilter : semesters[0] || 'HK1-2026'}
        initialScheduleId={scheduleFilter !== 'ALL' ? scheduleFilter : ''}
        initialDate={quickAddDate || todayVn}
        initialStartTime={quickAddStartTime}
        initialEndTime={quickAddEndTime}
        onClose={() => setQuickAddOpen(false)}
        onSaved={(_res, msg, targetDateIso) => {
          setToast({ tone: 'success', text: msg })
          const targetWeekMonday = targetDateIso ? getMondayOfWeekIso(targetDateIso) : weekStart
          void loadSchedules()
          if (targetWeekMonday !== weekStart) {
            setWeekStart(targetWeekMonday)
          } else {
            void loadTimetable()
          }
          if (activeTab === 'waiting' || waitingLoaded) {
            void loadWaitingStudents()
          }
        }}
        onClassCreated={(created, msg) => {
          if (created) {
            setAllSchedulesRef((prev) => [created, ...prev.filter((item) => item.id !== created.id)])
          }
          setToast({ tone: 'success', text: msg })
          void loadSchedules()
        }}
      />

      {/* Publish Preview & Confirm Modal */}
      <PublishPreviewModal
        open={publishModalOpen}
        semester={publishTargetIds ? undefined : semesterFilter}
        courseId={publishTargetIds ? undefined : courseFilter}
        scheduleIds={publishTargetIds}
        scopeLabel={publishScopeLabel}
        onClose={() => setPublishModalOpen(false)}
        onPublished={(res) => {
          setToast({
            tone: 'success',
            text: `Đã công bố ${res.publishedCount} lớp học phần.${
              res.emailSummary ? ` ${formatEmailSummaryText(res.emailSummary)}` : ''
            }`,
          })
          refreshActiveViews()
        }}
      />
    </div>
  )
}

export default function InstructorScheduleWorkspace() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-72 rounded-xl bg-surface-container/60 animate-pulse" />
          <div className="h-20 rounded-2xl bg-surface-container/50 animate-pulse" />
          <div className="h-72 rounded-2xl bg-surface-container/50 animate-pulse" />
        </div>
      }
    >
      <InstructorScheduleWorkspaceInner />
    </Suspense>
  )
}
