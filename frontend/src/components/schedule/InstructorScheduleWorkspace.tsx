'use client'

import Link from 'next/link'

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { writeQuery } from '@/lib/urlQuery'
import { useSearchParams } from 'next/navigation'
import {
  AdminScheduleItem,
  AdminTimetableResponse,
  AssignStudentsResponse,
  CourseBrief,
  PublishFilterValue,
  SCHEDULE_STATE_META,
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
  resolveScheduleState,
} from './types'
import ScheduleFormDrawer from './ScheduleFormDrawer'
import BatchCreateClassesModal from './BatchCreateClassesModal'
import { useRole } from '@/context/RoleContext'
import { teachableCourses } from '@/lib/teachableCourses'
import ClassDetailDrawer from './ClassDetailDrawer'
import SessionDetailModal from './SessionDetailModal'
import PublishPreviewModal from './PublishPreviewModal'
import QuickAddSessionModal from './QuickAddSessionModal'

type WorkspaceTab = 'classes' | 'timetable' | 'waiting'
type WaitingStatusFilter = 'ALL' | 'NO_CLASS' | 'NO_SHIFT' | 'ASSIGNED'

const PUBLISH_FILTER_OPTIONS: { value: PublishFilterValue; label: string }[] = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'UNSCHEDULED', label: 'Chưa lập lịch' },
  { value: 'DRAFT', label: 'Lịch nháp' },
  { value: 'PUBLISHED', label: 'Đã công bố' },
  { value: 'OVERDUE', label: 'Quá hạn công bố lịch' },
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
  const { role, user } = useRole()
  const searchParams = useSearchParams()
  const urlCourseId = searchParams.get('courseId') || ''
  const urlTab = searchParams.get('tab')

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => resolveTabFromQuery(urlTab))

  // Top toolbar filters
  const [semesterFilter, setSemesterFilter] = useState<string>(() => searchParams.get('semester') || 'ALL')
  const [courseFilter, setCourseFilter] = useState<string>(() => urlCourseId || 'ALL')
  const [scheduleFilter, setScheduleFilter] = useState<string>(() => searchParams.get('scheduleId') || 'ALL')
  const [statusFilter, setStatusFilter] = useState<PublishFilterValue>(
    () => (searchParams.get('status') as PublishFilterValue | null) || 'ALL'
  )
  const [onlyNeedsClassAssignment, setOnlyNeedsClassAssignment] = useState(false)

  useEffect(() => {
    if (urlTab === 'timetable' || urlTab === 'waiting' || urlTab === 'classes') {
      setActiveTab(urlTab)
    }
  }, [urlTab])

  const lastUrlCourseId = useRef(urlCourseId)
  useEffect(() => {
    if (urlCourseId === lastUrlCourseId.current) return
    lastUrlCourseId.current = urlCourseId
    if (urlCourseId && urlCourseId !== courseFilter) {
      setCourseFilter(urlCourseId)
      setScheduleFilter('ALL')
    }
  }, [urlCourseId, courseFilter])

  // Reference options from server
  const [semesters, setSemesters] = useState<string[]>([])
  const [courses, setCourses] = useState<CourseBrief[]>([])
  const [allSchedulesRef, setAllSchedulesRef] = useState<AdminScheduleItem[]>([])
  // Giảng viên chỉ tạo được lớp cho khóa mình phụ trách.
  const canCreate = role === 'ADMIN' || teachableCourses(courses, role, user?.id).length > 0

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
  const [weekStart, setWeekStart] = useState<string>(() => {
    const fromUrl = searchParams.get('week')
    return getMondayOfWeekIso(fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : getTodayVnIso())
  })
  const [timetable, setTimetable] = useState<AdminTimetableResponse | null>(null)
  const [timetableLoading, setTimetableLoading] = useState(true)
  const [timetableLoaded, setTimetableLoaded] = useState(false)
  const [timetableError, setTimetableError] = useState<string | null>(null)

  // TAB 3: Waiting students & Drag-Drop state
  const [waitingSearch, setWaitingSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [waitingStatusFilter, setWaitingStatusFilter] = useState<WaitingStatusFilter>('NO_CLASS')
  const [waitingData, setWaitingData] = useState<UnassignedStudentsResponse | null>(null)
  const [waitingLoading, setWaitingLoading] = useState(true)
  const [waitingLoaded, setWaitingLoaded] = useState(false)
  const [waitingError, setWaitingError] = useState<string | null>(null)
  const [selectedWaitingKeys, setSelectedWaitingKeys] = useState<Set<string>>(new Set())
  const [batchNotifyEmail, setBatchNotifyEmail] = useState(true)
  const [assigningScheduleId, setAssigningScheduleId] = useState<string | null>(null)
  const [batchResult, setBatchResult] = useState<{
    scheduleLabel: string
    response: AssignStudentsResponse
  } | null>(null)

  // HTML5 Drag & Drop state
  const [draggedUserIds, setDraggedUserIds] = useState<string[]>([])
  const [draggedCourseIds, setDraggedCourseIds] = useState<string[]>([])
  const [dragOverScheduleId, setDragOverScheduleId] = useState<string | null>(null)

  // Drawers & Modals
  const [batchCreateOpen, setBatchCreateOpen] = useState(false)
  const [formDrawerOpen, setFormDrawerOpen] = useState(false)
  const [formDrawerMode, setFormDrawerMode] = useState<'create' | 'edit'>('edit')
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
  const [showMoreFilters, setShowMoreFilters] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(waitingSearch.trim()), 260)
    return () => window.clearTimeout(timer)
  }, [waitingSearch])

  useEffect(() => {
    writeQuery({
      tab: activeTab === 'classes' ? null : activeTab,
      week: weekStart === getMondayOfWeekIso(getTodayVnIso()) ? null : weekStart,
      semester: semesterFilter === 'ALL' ? null : semesterFilter,
      courseId: courseFilter === 'ALL' ? null : courseFilter,
      scheduleId: scheduleFilter === 'ALL' ? null : scheduleFilter,
      status: statusFilter === 'ALL' ? null : statusFilter,
    })
  }, [activeTab, weekStart, semesterFilter, courseFilter, scheduleFilter, statusFilter])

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
      params.set('pageSize', '100')

      const data = await apiFetch<ScheduleListResponse>(
        `/api/admin/schedules?${params.toString()}`
      )
      const items = Array.isArray(data.items)
        ? data.items
        : Array.isArray((data as any).schedules)
          ? (data as any).schedules
          : []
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
      setSchedulesError(
        err instanceof Error ? err.message : 'Không thể tải danh sách lớp học phần.'
      )
    } finally {
      setSchedulesLoading(false)
    }
  }, [
    semesterFilter,
    courseFilter,
    scheduleFilter,
    filterParams,
    statusFilter,
    allSchedulesRef.length,
  ])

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
      setTimetableError(
        err instanceof Error ? err.message : 'Không thể tải thời khóa biểu tuần.'
      )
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
  }, [
    activeTab,
    loadSchedules,
    loadTimetable,
    loadWaitingStudents,
    timetableLoaded,
    waitingLoaded,
  ])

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

  const overduePublishCount = useMemo(
    () => schedules.filter((item) => Boolean(item.isOverduePublish)).length,
    [schedules]
  )

  const needsAssignmentCount = useMemo(
    () => schedules.filter((item) => isScheduleNeedingClassAssignment(item)).length,
    [schedules]
  )

  useEffect(() => {
    if (needsAssignmentCount === 0 && onlyNeedsClassAssignment) {
      setOnlyNeedsClassAssignment(false)
    }
  }, [needsAssignmentCount, onlyNeedsClassAssignment])

  const displayedSchedules = useMemo(() => {
    return schedules.filter((item) => {
      if (onlyNeedsClassAssignment && !isScheduleNeedingClassAssignment(item)) return false
      if (statusFilter === 'UNSCHEDULED' && resolveScheduleState(item) !== 'UNSCHEDULED') {
        return false
      }
      if (statusFilter === 'DRAFT' && resolveScheduleState(item) !== 'DRAFT') {
        return false
      }
      if (statusFilter === 'OVERDUE' && !item.isOverduePublish) {
        return false
      }
      return true
    })
  }, [schedules, onlyNeedsClassAssignment, statusFilter])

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

  // Tab 3: Waiting students filtered by status + client-side name/studentCode/email fallback
  const waitingStudentsList = useMemo(() => {
    const all = waitingData?.students || []
    const q = waitingSearch.trim().toLowerCase()
    return all.filter((s) => {
      if (waitingStatusFilter !== 'ALL' && s.assignmentStatus !== waitingStatusFilter) {
        return false
      }
      if (q) {
        const hay = [s.name, s.studentCode || '', s.email, s.phone || '', s.courseTitle]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [waitingData, waitingStatusFilter, waitingSearch])

  const selectedWaitingRows = useMemo(
    () =>
      waitingStudentsList.filter((r) =>
        selectedWaitingKeys.has(r.enrollmentId || `${r.userId}:${r.courseId}`)
      ),
    [waitingStudentsList, selectedWaitingKeys]
  )

  // Target classes for Right Column of Tab 3 (Xếp học viên)
  const dropZoneSchedules = useMemo(() => {
    const base = allKnownSchedules.filter(
      (sc) => sc.status !== 'CANCELLED' && sc.status !== 'COMPLETED'
    )
    return base.filter((sc) => {
      if (semesterFilter !== 'ALL' && sc.semester !== semesterFilter) return false
      if (courseFilter !== 'ALL' && sc.courseId !== courseFilter) return false
      return true
    })
  }, [allKnownSchedules, semesterFilter, courseFilter])

  // Actions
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

  // Unified assignment call for both Drag & Drop AND "Xếp vào lớp" button
  const assignUsersToSchedule = useCallback(
    async (targetSchedule: AdminScheduleItem, userIds: string[]) => {
      const uniqueIds = Array.from(new Set(userIds.filter(Boolean)))
      if (uniqueIds.length === 0) return

      setAssigningScheduleId(targetSchedule.id)
      setBatchResult(null)
      setToast(null)
      try {
        const res = await apiFetch<AssignStudentsResponse>(
          `/api/admin/schedules/${encodeURIComponent(targetSchedule.id)}/assign-students`,
          {
            method: 'POST',
            body: {
              userIds: uniqueIds,
              notifyEmail: batchNotifyEmail,
            },
          }
        )
        const label = `${targetSchedule.code ? `[${targetSchedule.code}] ` : ''}${
          targetSchedule.name
        }`
        setBatchResult({ scheduleLabel: label, response: res })
        setSelectedWaitingKeys(new Set())
        invalidateAllScheduleCaches()
        refreshActiveViews()
      } catch (err) {
        setToast({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : `Không thể xếp học viên vào lớp ${targetSchedule.code || targetSchedule.name}.`,
        })
      } finally {
        setAssigningScheduleId(null)
      }
    },
    [batchNotifyEmail, refreshActiveViews]
  )

  const handleRowDragStart = (e: React.DragEvent, row: UnassignedStudentRow) => {
    const rowKey = row.enrollmentId || `${row.userId}:${row.courseId}`
    const isRowSelected = selectedWaitingKeys.has(rowKey)
    const rowsToDrag = isRowSelected && selectedWaitingRows.length > 0 ? selectedWaitingRows : [row]
    const userIds = Array.from(new Set(rowsToDrag.map((r) => r.userId)))
    const courseIds = Array.from(new Set(rowsToDrag.map((r) => r.courseId)))

    setDraggedUserIds(userIds)
    setDraggedCourseIds(courseIds)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ userIds, courseIds })
    )
    e.dataTransfer.setData('text/plain', userIds.join(','))
  }

  const handleRowDragEnd = () => {
    setDraggedUserIds([])
    setDraggedCourseIds([])
    setDragOverScheduleId(null)
  }

  const handleClassDragOver = (e: React.DragEvent, sc: AdminScheduleItem) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverScheduleId !== sc.id) {
      setDragOverScheduleId(sc.id)
    }
  }

  const handleClassDrop = (e: React.DragEvent, sc: AdminScheduleItem) => {
    e.preventDefault()
    setDragOverScheduleId(null)
    let userIds = draggedUserIds
    if (userIds.length === 0) {
      try {
        const raw = e.dataTransfer.getData('application/json')
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed?.userIds)) userIds = parsed.userIds
        }
      } catch {
        const txt = e.dataTransfer.getData('text/plain')
        if (txt) userIds = txt.split(',').filter(Boolean)
      }
    }
    setDraggedUserIds([])
    setDraggedCourseIds([])
    if (userIds.length > 0) {
      void assignUsersToSchedule(sc, userIds)
    }
  }

  const waitingBadgeCount = waitingData?.summary?.totalWaiting
  const extraFilterCount = [semesterFilter !== 'ALL', statusFilter !== 'ALL'].filter(Boolean).length

  return (
    <div className="space-y-4">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="academy-page-title text-on-surface">
            Xếp lịch &amp; Thời khóa biểu
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Theo dõi lớp học phần, lịch giảng dạy tuần và xếp học viên.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openQuickAddSession()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">event_available</span>
            Thêm buổi
          </button>
          <button
            type="button"
            onClick={() => openPublishModalForScope(undefined, undefined)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">publish</span>
            Công bố lịch
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setBatchCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              Tạo lớp
            </button>
          )}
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

      {/* Main 3 Tabs + Compact Filter Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-b border-outline-variant pb-1">
        <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
          {(
            [
              {
                id: 'classes',
                label: 'Lớp học phần',
                badge: schedulesLoaded ? schedulesTotal : undefined,
              },
              {
                id: 'timetable',
                label: 'Thời khóa biểu',
              },
              {
                id: 'waiting',
                label: 'Xếp học viên',
                badge: typeof waitingBadgeCount === 'number' && waitingBadgeCount > 0 ? waitingBadgeCount : undefined,
                highlight: (waitingBadgeCount ?? 0) > 0,
              },
            ] as {
              id: WorkspaceTab
              label: string
              badge?: number
              highlight?: boolean
            }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    tab.highlight
                      ? 'bg-amber-500 text-white'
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

        <div className="flex flex-wrap items-center gap-2 pb-1.5 md:pb-1">
          <select
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value)
              setScheduleFilter('ALL')
            }}
            aria-label="Lọc theo khóa học"
            className="h-8 max-w-[200px] rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="ALL">Tất cả khóa học</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={scheduleFilter}
            onChange={(e) => setScheduleFilter(e.target.value)}
            aria-label="Lọc theo lớp học phần"
            className="h-8 max-w-[180px] rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="ALL">Tất cả lớp</option>
            {scheduleFilterOptions.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.code ? `[${sc.code}] ` : ''}
                {sc.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            className={`h-8 inline-flex items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              showMoreFilters || extraFilterCount > 0
                ? 'border-primary/40 bg-primary-container/50 text-on-primary-container'
                : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">tune</span>
            <span>Lọc</span>
            {extraFilterCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-white tabular-nums">
                {extraFilterCount}
              </span>
            )}
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {showMoreFilters && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low/70 px-3.5 py-2.5">
          <select
            value={semesterFilter}
            onChange={(e) => {
              setSemesterFilter(e.target.value)
              setScheduleFilter('ALL')
            }}
            aria-label="Lọc theo đợt khai giảng"
            className="h-8 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="ALL">Tất cả đợt khai giảng</option>
            {semesters.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PublishFilterValue)}
            aria-label="Lọc theo trạng thái lịch"
            className="h-8 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface focus:border-primary focus:outline-none"
          >
            {PUBLISH_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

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
          ) : displayedSchedules.length === 0 ? (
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
                  : 'Tạo lớp học phần đầu tiên để lập lịch cả khóa, xếp học viên và công bố thời khóa biểu.'}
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
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setBatchCreateOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    Tạo lớp học phần
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {overduePublishCount > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-rose-200 dark:border-rose-500/30 bg-rose-50/85 dark:bg-rose-950/25 px-4 py-3 text-xs text-rose-900 dark:text-rose-200">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] shrink-0 text-rose-600 dark:text-rose-400">
                      notification_important
                    </span>
                    <p className="leading-relaxed">
                      Có <strong>{overduePublishCount}</strong> lớp học phần sắp hoặc đã đến ngày khai giảng nhưng chưa công bố lịch (<strong>Quá hạn công bố lịch</strong>).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilter((prev) => (prev === 'OVERDUE' ? 'ALL' : 'OVERDUE'))
                    }
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === 'OVERDUE'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-rose-300 dark:border-rose-500/40 bg-surface text-rose-800 dark:text-rose-200 hover:bg-rose-100/70'
                    }`}
                  >
                    {statusFilter === 'OVERDUE'
                      ? 'Hiện tất cả lớp'
                      : `Lọc lớp quá hạn (${overduePublishCount})`}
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
                      <th className="px-4 py-3">Khai giảng</th>
                      <th className="px-4 py-3">Khung giờ</th>
                      <th className="px-4 py-3">Sĩ số</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {displayedSchedules.map((item) => {
                      const state = resolveScheduleState(item)
                      const stateMeta = SCHEDULE_STATE_META[state]
                      const opMeta = SCHEDULE_STATUS_META[item.status] || SCHEDULE_STATUS_META.OPEN
                      const ratio =
                        item.maxStudents > 0
                          ? Math.min(100, Math.round((item.enrolledCount / item.maxStudents) * 100))
                          : 0
                      const sessionCount = item.sessionCount ?? item.totalSessions ?? 0
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedClassDetail(item)}
                          className={`cursor-pointer transition-colors ${
                            item.isOverduePublish
                              ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/65 dark:hover:bg-rose-950/25'
                              : 'hover:bg-surface-container/40'
                          }`}
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="inline-flex items-center rounded-md border border-primary/30 dark:border-emerald-500/40 bg-primary-container dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-xs font-bold text-primary dark:text-primary">
                              {item.code || '—'}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-on-surface">
                              {item.name}
                            </div>
                            {item.semester && (
                              <div className="text-[11px] text-on-surface-variant">
                                {item.semester}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="font-semibold text-xs sm:text-sm text-on-surface max-w-[220px]">
                              {item.course?.title || '—'}
                            </div>
                            {item.room && (
                              <div className="mt-0.5 text-[11px] text-on-surface-variant">
                                {item.room}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs font-medium text-on-surface whitespace-nowrap">
                            {item.effectiveInstructor ||
                              item.instructorName ||
                              item.course?.instructor ||
                              '—'}
                          </td>
                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <div className="text-xs font-semibold tabular-nums text-on-surface">
                              {formatDateVi(item.startDate)}
                            </div>
                            {item.endDate && (
                              <div className="text-[11px] tabular-nums text-on-surface-variant mt-0.5">
                                đến {formatDateVi(item.endDate)}
                              </div>
                            )}
                            {sessionCount > 0 && (
                              <div className="text-[11px] font-medium text-primary dark:text-primary mt-0.5 tabular-nums">
                                {sessionCount} buổi
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="text-xs font-semibold text-on-surface">
                              {item.days || 'Chưa chọn thứ'}
                            </div>
                            <div className="text-xs tabular-nums text-[#2B71CC] dark:text-[#7DB1F5] font-medium mt-0.5">
                              {item.time || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="text-xs font-bold tabular-nums text-on-surface">
                              {item.enrolledCount}/{item.maxStudents}
                            </div>
                            <div className="mt-1.5 h-1.5 w-16 overflow-hidden rounded-full bg-surface-container">
                              <div
                                className={`h-full rounded-full ${
                                  ratio >= 100
                                    ? 'bg-amber-500'
                                    : ratio >= 80
                                      ? 'bg-[#086fb5]'
                                      : 'bg-[#099F69]'
                                }`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${stateMeta.badgeClass}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${stateMeta.dotClass}`} />
                                {stateMeta.label}
                              </span>
                              {item.isOverduePublish && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                  <span className="material-symbols-outlined text-[12px]">
                                    notification_important
                                  </span>
                                  Quá hạn công bố lịch
                                </span>
                              )}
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
                              <Link
                                href={`/dashboard/instructor/cockpit/${item.id}`}
                                className="rounded-lg border border-primary/40 bg-primary-container px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container/70 whitespace-nowrap"
                              >
                                Buồng lái giảng dạy
                              </Link>
                              <button
                                type="button"
                                onClick={() => setSelectedClassDetail(item)}
                                className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container whitespace-nowrap"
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
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-primary/10 text-emerald-700 dark:text-primary hover:bg-emerald-100"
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
                className="rounded-xl border border-primary/30 bg-primary-container dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-bold text-primary dark:text-primary hover:brightness-95"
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
                            ? 'bg-primary-container dark:bg-emerald-950/50 border-primary/25 text-primary dark:text-primary'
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
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-surface/70 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                        </button>
                      </div>
                      <div className="flex flex-1 flex-col p-2 gap-2">
                        {daySessions.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => openQuickAddSession({ date: day.date })}
                            className="group flex flex-1 min-h-[140px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-outline-variant/80 bg-surface-container/20 px-2 py-4 text-center text-[11px] text-on-surface-variant/75 hover:border-primary/60 hover:bg-primary-container/35 hover:text-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px] opacity-70 group-hover:opacity-100">
                              add_circle
                            </span>
                            <span className="font-semibold">+ Thêm buổi</span>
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
                                      <span className="font-mono text-[11px] font-bold text-primary dark:text-primary truncate">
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
                                        <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                          Cần gán lớp
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            openEditClassFromSession(sess)
                                          }}
                                          className="rounded-md bg-amber-600/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-900"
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
                                      {sess.title || sess.courseTitle}
                                    </div>
                                    <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium tabular-nums text-on-surface-variant">
                                      <span className="material-symbols-outlined text-[13px]">
                                        schedule
                                      </span>
                                      <span>{sess.time}</span>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => openQuickAddSession({ date: day.date })}
                              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-outline-variant bg-surface-container/25 px-2 py-1.5 text-[11px] font-semibold text-on-surface-variant hover:border-primary/60 hover:text-primary transition-colors"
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
                  {formatDateVi(weekDays[6]?.date)} theo bộ lọc hiện tại.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 3: XẾP HỌC VIÊN (2 CỘT KÉO THẢ + CHỌN NHIỀU) ==================== */}
      {activeTab === 'waiting' && (
        <div className="space-y-4">
          {/* Batch Assign Detailed Result */}
          {batchResult && (
            <div className="rounded-2xl border border-outline-variant bg-surface p-4 space-y-3 text-xs shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm text-on-surface">
                  Kết quả xếp học viên vào lớp {batchResult.scheduleLabel}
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
                  <div className="font-bold text-emerald-800 dark:text-primary">
                    Xếp thành công ({batchResult.response.assignedCount})
                  </div>
                  {batchResult.response.assigned?.length > 0 ? (
                    <ul className="space-y-1 text-emerald-900 dark:text-emerald-200">
                      {batchResult.response.assigned.map((a) => (
                        <li key={a.userId}>
                          <strong>{a.name}</strong> ({a.email})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-emerald-700/80 dark:text-primary/80">
                      Không có học viên nào được xếp thêm.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1.5">
                  <div className="font-bold text-amber-900 dark:text-amber-300">
                    Bị bỏ qua / Lỗi ({batchResult.response.skipped?.length ?? 0})
                  </div>
                  {batchResult.response.skipped?.length > 0 ? (
                    <ul className="space-y-1 text-amber-900 dark:text-amber-200">
                      {batchResult.response.skipped.map((sk) => (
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
              {batchResult.response.emailSummary && (
                <div className="text-on-surface-variant">
                  Email thông báo: {formatEmailSummaryText(batchResult.response.emailSummary)}
                </div>
              )}
            </div>
          )}

          {/* 2-Column Desktop Layout: Left = Waiting Students | Right = Class Drop Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)] gap-4 items-start">
            {/* LEFT COLUMN: Waiting Students */}
            <div className="rounded-2xl border border-outline-variant bg-surface overflow-hidden shadow-sm">
              <div className="border-b border-outline-variant p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-on-surface">
                      Danh sách học viên chờ xếp
                    </h2>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Kéo thả học viên sang thẻ lớp bên phải trên máy tính, hoặc tick chọn nhiều rồi bấm &ldquo;Xếp vào lớp&rdquo;.
                    </p>
                  </div>
                  {waitingStudentsList.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={
                          waitingStudentsList.length > 0 &&
                          waitingStudentsList.every((r) =>
                            selectedWaitingKeys.has(r.enrollmentId || `${r.userId}:${r.courseId}`)
                          )
                        }
                        onChange={handleToggleAllWaiting}
                        className="rounded border-outline-variant text-primary focus:ring-primary"
                      />
                      Chọn tất cả ({selectedWaitingRows.length}/{waitingStudentsList.length})
                    </label>
                  )}
                </div>

                {/* Search by Name or Student Code */}
                <div className="relative">
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="search"
                    value={waitingSearch}
                    onChange={(e) => setWaitingSearch(e.target.value)}
                    placeholder="Tìm học viên theo tên, mã HV (HV-xxxx) hoặc email..."
                    className="w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>

                {/* Status Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        value: 'NO_CLASS',
                        label: 'Chưa xếp lớp',
                        count: waitingData?.summary?.noClass ?? 0,
                      },
                      {
                        value: 'NO_SHIFT',
                        label: 'Chưa lập lịch',
                        count: waitingData?.summary?.noShift ?? 0,
                      },
                      {
                        value: 'ASSIGNED',
                        label: 'Đã xếp lớp',
                        count: (waitingData?.students || []).filter(
                          (s) => s.assignmentStatus === 'ASSIGNED'
                        ).length,
                      },
                      {
                        value: 'ALL',
                        label: 'Tất cả',
                        count: waitingData?.students?.length ?? 0,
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
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        waitingStatusFilter === pill.value
                          ? 'border-primary bg-primary-container text-primary dark:bg-emerald-950/50 dark:text-primary'
                          : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span className="tabular-nums opacity-80">({pill.count})</span>
                    </button>
                  ))}
                </div>
              </div>

              {waitingLoading || !waitingLoaded ? (
                <div className="p-4 space-y-2.5">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl border border-outline-variant/60 bg-surface-container/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : waitingError ? (
                <div className="p-8 text-center space-y-3">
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
                <div className="p-10 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/60">
                    how_to_reg
                  </span>
                  <h3 className="text-sm font-bold text-on-surface">
                    Không có học viên nào khớp điều kiện lọc
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Thử đổi từ khóa tên/mã HV hoặc chuyển sang bộ lọc trạng thái khác.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant max-h-[640px] overflow-y-auto">
                  {waitingStudentsList.map((row) => {
                    const rowKey = row.enrollmentId || `${row.userId}:${row.courseId}`
                    const checked = selectedWaitingKeys.has(rowKey)
                    const isDragging = draggedUserIds.includes(row.userId)
                    return (
                      <div
                        key={rowKey}
                        draggable
                        onDragStart={(e) => handleRowDragStart(e, row)}
                        onDragEnd={handleRowDragEnd}
                        className={`flex items-start gap-3 px-4 py-3 transition-colors select-none cursor-grab active:cursor-grabbing ${
                          isDragging
                            ? 'opacity-50 bg-primary-container/60 dark:bg-primary/15'
                            : checked
                              ? 'bg-primary-container/45 dark:bg-emerald-950/25'
                              : 'hover:bg-surface-container/35'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 pt-0.5 shrink-0">
                          <span
                            className="material-symbols-outlined text-[16px] text-on-surface-variant/70 hidden sm:inline"
                            title="Kéo thả vào lớp bên phải"
                          >
                            drag_indicator
                          </span>
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${row.name}`}
                            checked={checked}
                            onChange={() => toggleWaitingKey(rowKey)}
                            className="rounded border-outline-variant text-primary focus:ring-primary"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                              {row.studentCode || 'HV-—'}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-on-surface truncate">
                              {row.name}
                            </span>
                            <span
                              className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                row.assignmentStatus === 'ASSIGNED'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-primary/15 dark:text-primary'
                                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
                              }`}
                            >
                              {row.assignmentStatus === 'ASSIGNED'
                                ? 'Đã xếp lớp'
                                : row.assignmentStatus === 'NO_SHIFT'
                                  ? 'Lớp chưa lịch'
                                  : 'Chờ xếp lớp'}
                            </span>
                          </div>

                          <div className="text-[11px] text-on-surface-variant truncate">
                            {row.email}
                            {row.phone ? ` · ${row.phone}` : ''}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold text-on-surface truncate">
                              {row.courseTitle}
                            </span>
                            {row.assignedSchedules?.length > 0 && (
                              <span className="text-primary dark:text-primary font-mono font-bold">
                                ({row.assignedSchedules.map((s) => s.code || s.name).join(', ')})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Class Drop-Zone Cards */}
            <div className="space-y-3">
              <div className="rounded-2xl border border-outline-variant bg-surface p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-on-surface">
                    Thẻ lớp học phần ({dropZoneSchedules.length})
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">
                    {draggedUserIds.length > 0
                      ? `Thả ${draggedUserIds.length} học viên vào thẻ lớp phù hợp`
                      : selectedWaitingRows.length > 0
                        ? `Đang chọn ${selectedWaitingRows.length} học viên — bấm "Xếp vào lớp" ở thẻ đích`
                        : 'Kéo học viên vào thẻ lớp hoặc tick chọn bên trái'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchNotifyEmail}
                    onChange={(e) => setBatchNotifyEmail(e.target.checked)}
                    className="rounded border-outline-variant text-primary"
                  />
                  Gửi email
                </label>
              </div>

              {dropZoneSchedules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-outline-variant bg-surface p-8 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/60">
                    class
                  </span>
                  <p className="text-sm font-bold text-on-surface">Chưa có lớp học phần đang mở</p>
                  <p className="text-xs text-on-surface-variant">
                    Tạo lớp học phần mới trước khi xếp học viên vào lớp.
                  </p>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => setBatchCreateOpen(true)}
                      className="mt-1 inline-flex items-center gap-1 rounded-xl bg-primary hover:bg-primary/90 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      <span className="material-symbols-outlined text-[15px]">add</span>
                      Tạo lớp học phần
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-0.5">
                  {dropZoneSchedules.map((sc) => {
                    const isOver = dragOverScheduleId === sc.id
                    const isAssigningHere = assigningScheduleId === sc.id
                    const state = resolveScheduleState(sc)
                    const stateMeta = SCHEDULE_STATE_META[state]
                    const ratio =
                      sc.maxStudents > 0
                        ? Math.min(100, Math.round((sc.enrolledCount / sc.maxStudents) * 100))
                        : 0
                    const matchingCourseDrag =
                      draggedCourseIds.length === 0 || draggedCourseIds.includes(sc.courseId)

                    const eligibleSelectedForThisClass = selectedWaitingRows.filter(
                      (r) => r.courseId === sc.courseId
                    )
                    const selectedToAssign =
                      eligibleSelectedForThisClass.length > 0
                        ? eligibleSelectedForThisClass
                        : selectedWaitingRows

                    return (
                      <div
                        key={sc.id}
                        onDragOver={(e) => handleClassDragOver(e, sc)}
                        onDragLeave={() => {
                          if (dragOverScheduleId === sc.id) setDragOverScheduleId(null)
                        }}
                        onDrop={(e) => handleClassDrop(e, sc)}
                        className={`rounded-2xl border p-4 transition-all space-y-2.5 ${
                          isOver
                            ? 'border-2 border-primary bg-primary-container/75 dark:bg-emerald-950/50 shadow-md scale-[1.01]'
                            : draggedUserIds.length > 0 && matchingCourseDrag
                              ? 'border-dashed border-primary/60 bg-surface'
                              : 'border-outline-variant bg-surface'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md border border-primary/30 dark:border-emerald-500/40 bg-primary-container dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-xs font-bold text-primary dark:text-primary">
                                {sc.code || 'LHP'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stateMeta.badgeClass}`}
                              >
                                {stateMeta.label}
                              </span>
                              {sc.isOverduePublish && (
                                <span className="rounded-full border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                  Quá hạn công bố
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1 text-xs sm:text-sm font-bold text-on-surface truncate">
                              {sc.course?.title || sc.name}
                            </h3>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-bold tabular-nums text-on-surface">
                              {sc.enrolledCount}/{sc.maxStudents} HV
                            </div>
                            <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-surface-container">
                              <div
                                className={`h-full rounded-full ${
                                  ratio >= 100
                                    ? 'bg-amber-500'
                                    : ratio >= 80
                                      ? 'bg-[#086fb5]'
                                      : 'bg-[#099F69]'
                                }`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant">
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">
                              calendar_today
                            </span>
                            Khai giảng: <strong className="text-on-surface">{formatDateVi(sc.startDate)}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">schedule</span>
                            {sc.days ? `${sc.days} · ` : ''}
                            <strong className="text-on-surface">{sc.time || 'Chưa lập lịch'}</strong>
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
                          <span className="text-[11px] text-on-surface-variant">
                            {isOver
                              ? 'Thả chuột để xếp học viên vào lớp này'
                              : `Còn ${Math.max(0, sc.maxStudents - sc.enrolledCount)} chỗ trống`}
                          </span>
                          <button
                            type="button"
                            disabled={selectedWaitingRows.length === 0 || isAssigningHere}
                            onClick={() =>
                              void assignUsersToSchedule(
                                sc,
                                selectedToAssign.map((r) => r.userId)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-primary hover:bg-primary/90 px-3 py-1.5 text-xs font-bold text-white transition-colors disabled:opacity-45 whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              person_add
                            </span>
                            {isAssigningHere
                              ? 'Đang xếp...'
                              : selectedToAssign.length > 0
                                ? `Xếp vào lớp (${selectedToAssign.length})`
                                : 'Xếp vào lớp'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Batch Create Classes Modal */}
      <BatchCreateClassesModal
        open={batchCreateOpen}
        courses={courses}
        defaultCourseId={courseFilter !== 'ALL' ? courseFilter : ''}
        defaultSemester={semesterFilter !== 'ALL' ? semesterFilter : semesters[0] || 'HK1-2026'}
        onClose={() => setBatchCreateOpen(false)}
        onCreated={(created, msg) => {
          if (created.length > 0) {
            setAllSchedulesRef((prev) => {
              const ids = new Set(created.map((c) => c.id))
              return [...created, ...prev.filter((item) => !ids.has(item.id))]
            })
          }
          setToast({ tone: 'success', text: msg })
          refreshActiveViews()
        }}
      />

      {/* Edit Class Drawer */}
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

      {/* Class Detail Drawer (3 tabs: Lịch học, Học viên, Bài tập) */}
      <ClassDetailDrawer
        schedule={selectedClassDetail}
        allSchedules={allKnownSchedules}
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
            setAllSchedulesRef((prev) => [
              created,
              ...prev.filter((item) => item.id !== created.id),
            ])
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
