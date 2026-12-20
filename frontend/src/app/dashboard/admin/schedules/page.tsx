'use client'

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useRole } from '@/context/RoleContext'
import { ROUTES } from '@/lib/constants'
import { useDebouncedSearch } from '@/hooks/usePaginatedList'
import PaginationControls from '@/components/PaginationControls'
import type { PageResult } from '@/lib/pagination'
import { invalidateClientCache } from '@/lib/clientCache'
import ClassTeacherSelect from '@/components/schedule/ClassTeacherSelect'
import { teachableCourses } from '@/lib/teachableCourses'
import PublishScheduleModal from './PublishScheduleModal'
import WeeklyTimetableTab from './WeeklyTimetableTab'
import UnassignedStudentsTab from './UnassignedStudentsTab'
import ScheduleConflictsTab from './ScheduleConflictsTab'
import type {
  AdminMainTab,
  AdminScheduleItem,
  AvailableStudent,
  CourseBrief,
  GroupViewMode,
  PublishScheduleResult,
  ScheduleFormState,
  ScheduleStatus,
  ScheduleStudent,
  ScheduleSummary,
  ShiftType,
} from './types'
import {
  EMPTY_SUMMARY,
  SEMESTER_SUGGESTIONS,
  SHIFT_META,
  SHIFT_ORDER,
  STATUS_MAP,
  STATUS_OPTIONS,
  TIME_PRESETS,
  TIME_SLOTS_15M,
  WEEKDAY_CHIPS,
  formatDateVi,
  parseTimeRange,
} from './types'

const MySwal = withReactContent(Swal)
const PAGE_SIZE = 20

function createDefaultForm(defaultCourseId = '', defaultSemester = 'HK1-2026'): ScheduleFormState {
  return {
    courseId: defaultCourseId,
    code: '',
    name: '',
    semester: defaultSemester || 'HK1-2026',
    shiftType: 'TOI',
    days: 'Thứ 2, Thứ 4, Thứ 6',
    time: '19:30 - 21:30',
    room: 'Online · Google Meet',
    meetLink: '',
    teacherId: '',
    instructorName: '',
    maxStudents: 30,
    status: 'OPEN',
    note: '',
  }
}

function invalidateScheduleRelatedCaches() {
  invalidateClientCache('/api/academic/students')
  invalidateClientCache('/api/academic/my-schedule')
  invalidateClientCache('/api/academic/my-timetable')
  invalidateClientCache('/api/courses')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tq_local_sync'))
  }
}

function AdminSchedulesContent() {
  const { role, user, isLoading: isRoleLoading } = useRole()
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCourseIdFromUrl = searchParams.get('courseId') || 'ALL'
  const initialTabFromUrl = searchParams.get('tab') as AdminMainTab | null

  const canManage = role === 'ADMIN' || role === 'INSTRUCTOR'
  const isAdmin = role === 'ADMIN'

  // Main tab state
  const [activeTab, setActiveTab] = useState<AdminMainTab>(() =>
    initialTabFromUrl === 'timetable' || initialTabFromUrl === 'unassigned' || initialTabFromUrl === 'conflicts'
      ? initialTabFromUrl
      : 'classes'
  )
  const [openConflictCount, setOpenConflictCount] = useState<number | null>(null)

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'classes' || tab === 'timetable' || tab === 'unassigned' || tab === 'conflicts') setActiveTab(tab)
  }, [searchParams])


  // Top 3 filters (shared across tabs)
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL')
  const [courseFilter, setCourseFilter] = useState<string>(initialCourseIdFromUrl)
  const [scheduleFilter, setScheduleFilter] = useState<string>('ALL')

  // Tab 1 sub-filters
  const [shiftFilter, setShiftFilter] = useState<'ALL' | ShiftType>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ScheduleStatus>('ALL')
  const [publishFilter, setPublishFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [viewMode, setViewMode] = useState<GroupViewMode>('shift')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedSearch(searchInput)

  // Core data state (scoped by semesterFilter & courseFilter)
  const [allScopedSchedules, setAllScopedSchedules] = useState<AdminScheduleItem[]>([])
  const [courses, setCourses] = useState<CourseBrief[]>([])
  const [semesters, setSemesters] = useState<string[]>([])
  const [summary, setSummary] = useState<ScheduleSummary>(EMPTY_SUMMARY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [conflictBanner, setConflictBanner] = useState<string | null>(null)
  const [publishBanner, setPublishBanner] = useState<string | null>(null)
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null)
  const [childRefreshKey, setChildRefreshKey] = useState(0)

  // Huy hiệu số yêu cầu đang mở trên tab Phản hồi lịch.
  useEffect(() => {
    if (!isAdmin) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    fetch('/api/admin/schedule-conflicts?status=OPEN', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setOpenConflictCount(typeof data?.openCount === 'number' ? data.openCount : null))
      .catch(() => setOpenConflictCount(null))
  }, [isAdmin, childRefreshKey])

  // Publish modal state
  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishSingleTarget, setPublishSingleTarget] = useState<AdminScheduleItem | null>(null)

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create')
  const [form, setForm] = useState<ScheduleFormState>(() => createDefaultForm())
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [specificDatePicker, setSpecificDatePicker] = useState('')

  // Students modal state (Thêm học viên hàng loạt + danh sách lớp)
  const [studentsModalOpen, setStudentsModalOpen] = useState(false)
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [selectedScheduleForStudents, setSelectedScheduleForStudents] =
    useState<AdminScheduleItem | null>(null)
  const [enrolledStudents, setEnrolledStudents] = useState<ScheduleStudent[]>([])
  const [availableStudents, setAvailableStudents] = useState<AvailableStudent[]>([])
  const [studentsModalTab, setStudentsModalTab] = useState<'enrolled' | 'assign'>('assign')
  const [assignSearch, setAssignSearch] = useState('')
  const [selectedAssignIds, setSelectedAssignIds] = useState<Set<string>>(new Set())
  const [notifyEmailOnAssign, setNotifyEmailOnAssign] = useState(true)
  const [replaceExistingOnAssign, setReplaceExistingOnAssign] = useState(false)
  const [assignFeedback, setAssignFeedback] = useState<{
    tone: 'success' | 'warning'
    headline: string
    detail?: string
  } | null>(null)
  const [isAssigning, setIsAssigning] = useState(false)
  const [removingStudentId, setRemovingStudentId] = useState<string | null>(null)
  const [quickPublishingId, setQuickPublishingId] = useState<string | null>(null)

  // Sync URL courseId param
  useEffect(() => {
    const paramCourseId = searchParams.get('courseId')
    if (paramCourseId) {
      setCourseFilter(paramCourseId)
      setScheduleFilter('ALL')
      setPage(1)
    }
  }, [searchParams])

  useEffect(() => {
    if (!isRoleLoading && !canManage) {
      router.replace('/dashboard')
    }
  }, [isRoleLoading, canManage, router])

  const loadSchedules = useCallback(async () => {
    if (!canManage) return
    const token = localStorage.getItem('tq_token')
    if (!token) return

    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (courseFilter && courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (semesterFilter && semesterFilter !== 'ALL') params.set('semester', semesterFilter)

      const queryString = params.toString()
      const res = await fetch(
        queryString ? `/api/admin/schedules?${queryString}` : '/api/admin/schedules',
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      )
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể tải danh sách lớp học phần.')
      }

      const items: AdminScheduleItem[] = Array.isArray(data.schedules)
        ? data.schedules
        : Array.isArray(data.items)
          ? data.items
          : []
      setAllScopedSchedules(items)
      setCourses(Array.isArray(data.courses) ? data.courses : [])
      setSemesters(Array.isArray(data.semesters) ? data.semesters : [])
      setSummary({
        total: data.summary?.total ?? items.length,
        open: data.summary?.open ?? 0,
        full: data.summary?.full ?? 0,
        inProgress: data.summary?.inProgress ?? 0,
        completed: data.summary?.completed ?? 0,
        cancelled: data.summary?.cancelled ?? 0,
        published: data.summary?.published ?? items.filter((s) => s.isPublished).length,
        draft: data.summary?.draft ?? items.filter((s) => !s.isPublished).length,
        unassignedStudentsCount: data.summary?.unassignedStudentsCount ?? 0,
        totalEnrolled: data.summary?.totalEnrolled ?? 0,
        byShift: {
          SANG: data.summary?.byShift?.SANG ?? 0,
          CHIEU: data.summary?.byShift?.CHIEU ?? 0,
          TOI: data.summary?.byShift?.TOI ?? 0,
          CUOI_TUAN: data.summary?.byShift?.CUOI_TUAN ?? 0,
        },
      })

      setScheduleFilter((prev) => {
        if (prev !== 'ALL' && !items.some((s) => s.id === prev)) {
          return 'ALL'
        }
        return prev
      })
    } catch (err: any) {
      console.error('Failed to load schedules:', err)
      setError(err?.message || 'Không thể tải danh sách lớp học phần.')
    } finally {
      setLoading(false)
    }
  }, [canManage, courseFilter, semesterFilter])

  useEffect(() => {
    void loadSchedules()
  }, [loadSchedules])

  const triggerFullRefresh = useCallback(async () => {
    await loadSchedules()
    setChildRefreshKey((k) => k + 1)
  }, [loadSchedules])

  // Filtered schedules for Tab 1 (applies scheduleFilter + Tab 1 sub-filters)
  const filteredSchedules = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase()
    return allScopedSchedules.filter((s) => {
      if (scheduleFilter !== 'ALL' && s.id !== scheduleFilter) return false
      if (shiftFilter !== 'ALL' && s.shiftType !== shiftFilter) return false
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
      if (publishFilter === 'PUBLISHED' && !s.isPublished) return false
      if (publishFilter === 'DRAFT' && s.isPublished) return false
      if (q) {
        const hay = [
          s.code,
          s.name,
          s.days,
          s.time,
          s.room,
          s.semester,
          s.effectiveInstructor,
          s.course?.title || '',
          s.note,
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [
    allScopedSchedules,
    scheduleFilter,
    shiftFilter,
    statusFilter,
    publishFilter,
    debouncedSearch,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredSchedules.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)

  const paginatedSchedules = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredSchedules.slice(start, start + PAGE_SIZE)
  }, [filteredSchedules, safePage])

  const pageResult: PageResult<AdminScheduleItem> = useMemo(
    () => ({
      items: paginatedSchedules,
      page: safePage,
      pageSize: PAGE_SIZE,
      total: filteredSchedules.length,
      totalPages,
      legacy: false,
    }),
    [paginatedSchedules, safePage, filteredSchedules.length, totalPages]
  )

  // Schedules relevant to the top 3 filters (for Publish modal preview)
  const topFilteredSchedules = useMemo(() => {
    if (scheduleFilter === 'ALL') return allScopedSchedules
    return allScopedSchedules.filter((s) => s.id === scheduleFilter)
  }, [allScopedSchedules, scheduleFilter])

  const draftCountInScope = useMemo(
    () => topFilteredSchedules.filter((s) => !s.isPublished && s.status !== 'CANCELLED').length,
    [topFilteredSchedules]
  )

  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === courseFilter) || null,
    [courses, courseFilter]
  )

  // Chỉ khóa mình phụ trách mới được tạo lớp.
  const ownedCourses = useMemo(
    () => teachableCourses(courses, role, user?.id),
    [courses, role, user?.id]
  )
  const canCreate = isAdmin || ownedCourses.length > 0
  const editingTeacher = form.id ? allScopedSchedules.find((s) => s.id === form.id) : undefined
  const initialTeacherId = (formMode === 'edit' && editingTeacher?.teacherId) || ''

  const formSelectedCourse = useMemo(
    () => courses.find((c) => c.id === form.courseId) || null,
    [courses, form.courseId]
  )

  const hasActiveTopFilters =
    semesterFilter !== 'ALL' || courseFilter !== 'ALL' || scheduleFilter !== 'ALL'

  const hasActiveSubFilters =
    shiftFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    publishFilter !== 'ALL' ||
    searchInput.trim().length > 0

  const resetAllFilters = () => {
    setSemesterFilter('ALL')
    setCourseFilter('ALL')
    setScheduleFilter('ALL')
    setShiftFilter('ALL')
    setStatusFilter('ALL')
    setPublishFilter('ALL')
    setSearchInput('')
    setPage(1)
    if (searchParams.get('courseId')) {
      router.replace(ROUTES.admin_schedules)
    }
  }

  // Group schedules for Tab 1 sectioned views
  const groupedSections = useMemo(() => {
    if (viewMode === 'table' || (viewMode === 'shift' && shiftFilter !== 'ALL')) {
      return [
        {
          key: 'all',
          title:
            shiftFilter !== 'ALL'
              ? `${SHIFT_META[shiftFilter].label} (${SHIFT_META[shiftFilter].timeHint})`
              : 'Danh sách tất cả lớp học phần',
          subtitle: `${paginatedSchedules.length} lớp học phần trên trang này`,
          icon: shiftFilter !== 'ALL' ? SHIFT_META[shiftFilter].icon : 'calendar_view_week',
          accentClass:
            shiftFilter !== 'ALL' ? SHIFT_META[shiftFilter].sectionAccent : 'border-l-primary',
          items: paginatedSchedules,
        },
      ]
    }

    if (viewMode === 'shift') {
      return SHIFT_ORDER.map((shiftKey) => {
        const items = paginatedSchedules.filter((s) => s.shiftType === shiftKey)
        const meta = SHIFT_META[shiftKey]
        return {
          key: shiftKey,
          title: meta.label,
          subtitle: `${meta.timeHint} · ${items.length} lớp`,
          icon: meta.icon,
          accentClass: meta.sectionAccent,
          items,
        }
      }).filter((sec) => sec.items.length > 0)
    }

    const bySemester = new Map<string, AdminScheduleItem[]>()
    for (const item of paginatedSchedules) {
      const semKey = item.semester || 'Chưa phân đợt'
      const list = bySemester.get(semKey) || []
      list.push(item)
      bySemester.set(semKey, list)
    }
    return Array.from(bySemester.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([sem, items]) => {
        const enrolledInSem = items.reduce((acc, s) => acc + (s.enrolledCount || 0), 0)
        return {
          key: sem,
          title: `Đợt ${sem}`,
          subtitle: `${items.length} lớp học phần · ${enrolledInSem} lượt học viên`,
          icon: 'school',
          accentClass: 'border-l-primary',
          items,
        }
      })
  }, [paginatedSchedules, viewMode, shiftFilter])

  // Open create / edit modal
  const openCreateModal = (presetCourseId?: string) => {
    const preferredCourseId = presetCourseId || (courseFilter !== 'ALL' ? courseFilter : '')
    const defaultCourseId = ownedCourses.some((c) => c.id === preferredCourseId)
      ? preferredCourseId
      : ownedCourses[0]?.id || ''
    const defaultSem =
      semesterFilter !== 'ALL'
        ? semesterFilter
        : semesters.length > 0
          ? semesters[0]
          : 'HK1-2026'
    const base = createDefaultForm(defaultCourseId, defaultSem)
    if (shiftFilter !== 'ALL') {
      base.shiftType = shiftFilter
      base.time = SHIFT_META[shiftFilter].defaultTime
    }
    setFormMode('create')
    setForm(base)
    setSpecificDatePicker('')
    setFormError(null)
    setIsFormOpen(true)
  }

  const openEditModal = (schedule: AdminScheduleItem) => {
    setFormMode('edit')
    setForm({
      id: schedule.id,
      courseId: schedule.courseId,
      code: schedule.code || '',
      name: schedule.name || '',
      semester: schedule.semester || 'HK1-2026',
      shiftType: SHIFT_ORDER.includes(schedule.shiftType) ? schedule.shiftType : 'TOI',
      days: schedule.days || '',
      time: schedule.time || '',
      room: schedule.room || 'Online · Google Meet',
      meetLink: schedule.meetLink || '',
      teacherId: schedule.teacherId || '',
      instructorName: schedule.instructorName || '',
      maxStudents: schedule.maxStudents || 30,
      status: STATUS_MAP[schedule.status] ? schedule.status : 'OPEN',
      note: schedule.note || '',
    })
    setSpecificDatePicker('')
    setFormError(null)
    setIsFormOpen(true)
  }

  const toggleWeekdayChip = (dayLabel: string) => {
    const tokens = form.days
      .split(/[,/·]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const exists = tokens.includes(dayLabel)
    let nextTokens: string[]
    if (exists) {
      nextTokens = tokens.filter((t) => t !== dayLabel)
    } else {
      nextTokens = [...tokens, dayLabel]
    }
    const allWeekdays = nextTokens.every((t) => WEEKDAY_CHIPS.includes(t))
    if (allWeekdays) {
      nextTokens.sort((a, b) => WEEKDAY_CHIPS.indexOf(a) - WEEKDAY_CHIPS.indexOf(b))
    }
    setForm((prev) => ({ ...prev, days: nextTokens.join(', ') }))
  }

  const handleShiftSelectInForm = (nextShift: ShiftType) => {
    setForm((prev) => {
      const currentIsDefault =
        !prev.time.trim() ||
        Object.values(SHIFT_META).some((m) => m.defaultTime === prev.time.trim())
      return {
        ...prev,
        shiftType: nextShift,
        time: currentIsDefault ? SHIFT_META[nextShift].defaultTime : prev.time,
        days:
          nextShift === 'CUOI_TUAN' &&
          (prev.days === 'Thứ 2, Thứ 4, Thứ 6' || !prev.days.trim())
            ? 'Thứ 7, Chủ nhật'
            : prev.days,
      }
    })
  }

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!form.courseId) {
      setFormError('Vui lòng chọn khóa học / học phần.')
      return
    }
    if (!form.name.trim()) {
      setFormError('Vui lòng nhập tên lớp học phần.')
      return
    }
    if (!form.time.trim()) {
      setFormError('Vui lòng chọn hoặc nhập khung giờ học (VD: 19:30 - 21:30).')
      return
    }
    if (form.meetLink.trim() && !/^https?:\/\//i.test(form.meetLink.trim())) {
      setFormError('Link phòng học trực tuyến phải bắt đầu bằng http:// hoặc https://.')
      return
    }
    const maxNum = Number(form.maxStudents)
    if (!Number.isInteger(maxNum) || maxNum < 1 || maxNum > 500) {
      setFormError('Sĩ số tối đa phải là số nguyên từ 1 đến 500.')
      return
    }

    const token = localStorage.getItem('tq_token')
    if (!token) return

    setIsSubmitting(true)
    try {
      const payload = {
        courseId: form.courseId,
        code: form.code.trim(),
        name: form.name.trim(),
        semester: form.semester.trim() || 'HK1-2026',
        shiftType: form.shiftType,
        days: form.days.trim(),
        time: form.time.trim(),
        room: form.room.trim() || 'Online · Google Meet',
        meetLink: form.meetLink.trim(),
        instructorName: form.instructorName.trim(),
        ...(isAdmin && form.teacherId !== initialTeacherId
          ? { teacherId: form.teacherId || null }
          : {}),
        maxStudents: maxNum,
        status: form.status,
        note: form.note.trim(),
      }

      const url =
        formMode === 'create'
          ? '/api/admin/schedules'
          : `/api/admin/schedules/${form.id}`
      const method = formMode === 'create' ? 'POST' : 'PUT'

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data?.error || 'Không thể lưu lớp học phần. Vui lòng thử lại.')
        return
      }

      setIsFormOpen(false)
      invalidateScheduleRelatedCaches()
      await triggerFullRefresh()

      if (data?.conflictWarning) {
        setConflictBanner(String(data.conflictWarning))
        await MySwal.fire({
          icon: 'warning',
          title:
            formMode === 'create'
              ? 'Đã tạo lớp học phần (Có cảnh báo trùng lịch)'
              : 'Đã cập nhật lớp học phần (Có cảnh báo trùng lịch)',
          text: data.conflictWarning,
          confirmButtonText: 'Đã hiểu',
        })
      } else {
        setConflictBanner(null)
        await MySwal.fire({
          icon: 'success',
          title:
            formMode === 'create'
              ? 'Tạo lớp học phần thành công'
              : 'Cập nhật lớp học phần thành công',
          text: data?.schedule?.code
            ? `Lớp ${data.schedule.code} — ${data.schedule.name} đã được lưu ở trạng thái Bản nháp (bấm "Công bố lịch" khi sẵn sàng gửi email).`
            : undefined,
          timer: 2200,
          showConfirmButton: false,
        })
      }
    } catch (err) {
      console.error('Save schedule error:', err)
      setFormError('Lỗi kết nối máy chủ khi lưu lớp học phần.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Quick status change
  const handleQuickStatusChange = async (schedule: AdminScheduleItem, nextStatus: ScheduleStatus) => {
    if (schedule.status === nextStatus) return
    const token = localStorage.getItem('tq_token')
    if (!token) return

    setUpdatingStatusId(schedule.id)
    try {
      const res = await fetch(`/api/admin/schedules/${schedule.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        await MySwal.fire({
          icon: 'error',
          title: 'Không thể đổi trạng thái',
          text: data?.error || 'Vui lòng thử lại.',
        })
        return
      }
      invalidateScheduleRelatedCaches()
      await triggerFullRefresh()
    } catch (err) {
      console.error('Status update error:', err)
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể cập nhật trạng thái lớp học phần.',
      })
    } finally {
      setUpdatingStatusId(null)
    }
  }

  // Smart Delete (handles 409 requiresForce)
  const handleDeleteSchedule = async (schedule: AdminScheduleItem) => {
    const label = schedule.code ? `[${schedule.code}] ${schedule.name}` : schedule.name
    const confirmInitial = await MySwal.fire({
      icon: 'warning',
      title: 'Xóa lớp học phần?',
      text: `Bạn có chắc muốn xóa lớp ${label} (${schedule.course?.title || ''})?`,
      showCancelButton: true,
      confirmButtonText: 'Xóa lớp',
      cancelButtonText: 'Hủy',
      confirmButtonColor: '#dc2626',
    })
    if (!confirmInitial.isConfirmed) return

    const token = localStorage.getItem('tq_token')
    if (!token) return

    try {
      const res = await fetch(`/api/admin/schedules/${schedule.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => ({}))

      if (res.status === 409 && data?.requiresForce) {
        const affectedCount = Number(data.enrolledCount ?? schedule.enrolledCount ?? 0)
        const attendanceCount = Number(data.attendanceCount ?? 0)
        const submissionCount = Number(data.submissionCount ?? 0)
        const records = [
          attendanceCount > 0 ? `${attendanceCount} lượt điểm danh` : '',
          submissionCount > 0 ? `${submissionCount} bài nộp` : '',
        ]
          .filter(Boolean)
          .join(', ')
        const consequences = [
          affectedCount > 0
            ? `Gỡ lịch học khỏi thời khóa biểu của <strong>${affectedCount}</strong> học viên.`
            : '',
          records ? `Xóa vĩnh viễn <strong>${records}</strong> của lớp.` : '',
        ]
          .filter(Boolean)
          .join('<br />')
        const confirmForce = await MySwal.fire({
          icon: 'warning',
          title:
            affectedCount > 0
              ? `Lớp đang có ${affectedCount} học viên đăng ký`
              : 'Lớp đang có dữ liệu học tập',
          html: `<p class="text-sm leading-relaxed">${
            consequences || data.error || 'Lớp này còn dữ liệu liên quan.'
          }</p><p class="text-xs mt-2 opacity-80">Hành động này không thể hoàn tác. Bạn vẫn muốn xóa bắt buộc?</p>`,
          showCancelButton: true,
          confirmButtonText: records
            ? 'Xóa bắt buộc (mất dữ liệu lớp)'
            : affectedCount > 0
              ? `Xóa bắt buộc (gỡ khỏi ${affectedCount} học viên)`
              : 'Xóa bắt buộc',
          cancelButtonText: 'Giữ lại lớp',
          confirmButtonColor: '#dc2626',
        })
        if (!confirmForce.isConfirmed) return

        const forceRes = await fetch(`/api/admin/schedules/${schedule.id}?force=true`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
        const forceData = await forceRes.json().catch(() => ({}))
        if (!forceRes.ok) {
          await MySwal.fire({
            icon: 'error',
            title: 'Xóa thất bại',
            text: forceData?.error || 'Không thể xóa lớp học phần.',
          })
          return
        }

        invalidateScheduleRelatedCaches()
        await triggerFullRefresh()
        const removedCount = Number(forceData?.removedFromEnrollments ?? affectedCount)
        await MySwal.fire({
          icon: 'success',
          title: 'Đã xóa lớp học phần',
          text:
            [
              removedCount > 0 ? `Đã gỡ lịch khỏi ${removedCount} ghi danh học viên.` : '',
              records ? `Đã xóa ${records}.` : '',
            ]
              .filter(Boolean)
              .join(' ') || undefined,
          timer: 2000,
          showConfirmButton: false,
        })
        return
      }

      if (!res.ok) {
        await MySwal.fire({
          icon: 'error',
          title: 'Xóa thất bại',
          text: data?.error || 'Không thể xóa lớp học phần.',
        })
        return
      }

      invalidateScheduleRelatedCaches()
      await triggerFullRefresh()
      await MySwal.fire({
        icon: 'success',
        title: 'Đã xóa lớp học phần',
        timer: 1500,
        showConfirmButton: false,
      })
    } catch (err) {
      console.error('Delete schedule error:', err)
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể xóa lớp học phần lúc này.',
      })
    }
  }

  // Publish modal triggers & callback
  const openBulkPublishModal = () => {
    setPublishSingleTarget(null)
    setPublishModalOpen(true)
  }

  const openSinglePublishModal = (schedule: AdminScheduleItem) => {
    setPublishSingleTarget(schedule)
    setPublishModalOpen(true)
  }

  const handlePublishedCallback = async (result: PublishScheduleResult) => {
    invalidateScheduleRelatedCaches()
    await triggerFullRefresh()
    const sum = result.emailSummary
    const emailPart =
      sum && sum.total > 0
        ? sum.sent > 0
          ? `Đã gửi email thông báo tới ${sum.sent}/${sum.total} lượt học viên.`
          : sum.reason || `Chưa gửi được email (${sum.sent}/${sum.total}).`
        : 'Đã chuyển trạng thái lịch sang Đã công bố.'
    setPublishBanner(`Đã công bố ${result.publishedCount} lớp học phần. ${emailPart}`)
  }

  // Quick publish inside Students modal
  const handleQuickPublishInStudentsModal = async (schedule: AdminScheduleItem) => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setQuickPublishingId(schedule.id)
    try {
      const res = await fetch('/api/admin/schedules/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          scheduleIds: [schedule.id],
          notifyEmail: true,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể công bố lớp học phần này.')
      }
      invalidateScheduleRelatedCaches()
      setSelectedScheduleForStudents((prev) =>
        prev ? { ...prev, isPublished: true, publishedAt: data.publishedAt } : null
      )
      const sum = data.emailSummary as { total?: number; sent?: number; reason?: string } | undefined
      setAssignFeedback({
        tone: sum && sum.total && sum.sent === 0 ? 'warning' : 'success',
        headline: `Đã công bố lịch lớp ${schedule.code || schedule.name}.`,
        detail:
          sum && Number(sum.total) > 0
            ? Number(sum.sent) > 0
              ? `Đã gửi email công bố lịch tới ${sum.sent}/${sum.total} học viên trong lớp.`
              : sum.reason || `Chưa gửi được email tới ${sum.total} học viên.`
            : 'Lớp đã chuyển sang trạng thái Đã công bố.',
      })
      await triggerFullRefresh()
    } catch (err: any) {
      await MySwal.fire({
        icon: 'error',
        title: 'Công bố thất bại',
        text: err?.message || 'Không thể công bố lịch lớp này.',
      })
    } finally {
      setQuickPublishingId(null)
    }
  }

  // Students modal loader & actions
  const fetchScheduleStudents = useCallback(async (scheduleId: string) => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setStudentsLoading(true)
    setStudentsError(null)
    try {
      const res = await fetch(`/api/admin/schedules/${scheduleId}/students`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể tải danh sách học viên.')
      }
      if (data.schedule) {
        setSelectedScheduleForStudents((prev) => ({
          ...(prev || {}),
          ...data.schedule,
        }))
      }
      setEnrolledStudents(Array.isArray(data.students) ? data.students : [])
      setAvailableStudents(Array.isArray(data.availableStudents) ? data.availableStudents : [])
    } catch (err: any) {
      console.error('Fetch schedule students error:', err)
      setStudentsError(err?.message || 'Không thể tải danh sách học viên trong lớp.')
    } finally {
      setStudentsLoading(false)
    }
  }, [])

  const openStudentsModal = useCallback(
    (schedule: AdminScheduleItem, defaultTab: 'enrolled' | 'assign' = 'assign') => {
      setSelectedScheduleForStudents(schedule)
      setEnrolledStudents([])
      setAvailableStudents([])
      setStudentsModalTab(
        schedule.status === 'CANCELLED' || schedule.status === 'COMPLETED'
          ? 'enrolled'
          : defaultTab
      )
      setAssignSearch('')
      setSelectedAssignIds(new Set())
      setNotifyEmailOnAssign(true)
      setReplaceExistingOnAssign(false)
      setAssignFeedback(null)
      setStudentsModalOpen(true)
      void fetchScheduleStudents(schedule.id)
    },
    [fetchScheduleStudents]
  )

  const handleOpenStudentsByScheduleId = useCallback(
    (scheduleId: string) => {
      const found = allScopedSchedules.find((s) => s.id === scheduleId)
      if (found) {
        openStudentsModal(found, 'assign')
      }
    },
    [allScopedSchedules, openStudentsModal]
  )

  const handleAssignStudents = async () => {
    if (!selectedScheduleForStudents || selectedAssignIds.size === 0) return
    const token = localStorage.getItem('tq_token')
    if (!token) return

    setIsAssigning(true)
    setAssignFeedback(null)
    try {
      const requestedCount = selectedAssignIds.size
      const res = await fetch(
        `/api/admin/schedules/${selectedScheduleForStudents.id}/assign-students`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            userIds: Array.from(selectedAssignIds),
            notifyEmail: notifyEmailOnAssign,
            replaceExisting: replaceExistingOnAssign,
          }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        await MySwal.fire({
          icon: 'error',
          title: 'Xếp học viên thất bại',
          text: data?.error || 'Không thể xếp học viên vào lớp học phần.',
        })
        return
      }

      const assignedCount = Number(data?.assignedCount ?? requestedCount)
      const emailSummary = data?.emailSummary as
        | {
            total?: number
            sent?: number
            failed?: number
            skipped?: number
            reason?: string
          }
        | null
        | undefined

      let emailDetail = 'Không gửi email thông báo theo lựa chọn hiện tại.'
      let tone: 'success' | 'warning' = 'success'

      if (notifyEmailOnAssign) {
        if (emailSummary) {
          const total = Number(emailSummary.total ?? assignedCount)
          const sent = Number(emailSummary.sent ?? 0)
          const failed = Number(emailSummary.failed ?? 0)
          const skipped = Number(emailSummary.skipped ?? 0)
          if (sent > 0 && failed === 0 && skipped === 0) {
            emailDetail = `Đã gửi email thông báo lịch học thành công tới ${sent}/${total} học viên.`
          } else if (sent > 0) {
            tone = 'warning'
            emailDetail = `Email: đã gửi ${sent}/${total} học viên${failed > 0 ? `, lỗi ${failed}` : ''}${skipped > 0 ? `, bỏ qua ${skipped}` : ''}.${emailSummary.reason ? ` ${emailSummary.reason}` : ''}`
          } else {
            tone = 'warning'
            emailDetail =
              emailSummary.reason ||
              `Chưa gửi được email tới ${total} học viên. Lịch học vẫn đã được lưu trên hệ thống.`
          }
        } else {
          emailDetail = 'Đã xếp học viên vào lớp (không có địa chỉ email hợp lệ để gửi).'
        }
      }

      setSelectedAssignIds(new Set())
      setStudentsModalTab('enrolled')
      setAssignFeedback({
        tone,
        headline: `Đã xếp ${assignedCount} học viên vào lớp ${selectedScheduleForStudents.code || selectedScheduleForStudents.name}.`,
        detail: emailDetail,
      })
      invalidateScheduleRelatedCaches()
      await Promise.all([
        fetchScheduleStudents(selectedScheduleForStudents.id),
        triggerFullRefresh(),
      ])
    } catch (err) {
      console.error('Assign students error:', err)
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể xếp học viên vào lớp học phần.',
      })
    } finally {
      setIsAssigning(false)
    }
  }

  const handleRemoveStudentFromSchedule = async (student: ScheduleStudent) => {
    if (!selectedScheduleForStudents) return
    const confirmResult = await MySwal.fire({
      icon: 'warning',
      title: 'Gỡ học viên khỏi lớp?',
      text: `Gỡ ${student.name} (${student.email}) khỏi lớp ${selectedScheduleForStudents.code || selectedScheduleForStudents.name}?`,
      showCancelButton: true,
      confirmButtonText: 'Gỡ khỏi lớp',
      cancelButtonText: 'Hủy',
      confirmButtonColor: '#dc2626',
    })
    if (!confirmResult.isConfirmed) return

    const token = localStorage.getItem('tq_token')
    if (!token) return

    setRemovingStudentId(student.id)
    try {
      const res = await fetch(
        `/api/admin/schedules/${selectedScheduleForStudents.id}/students/${student.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        await MySwal.fire({
          icon: 'error',
          title: 'Gỡ thất bại',
          text: data?.error || 'Không thể gỡ học viên khỏi lớp.',
        })
        return
      }
      invalidateScheduleRelatedCaches()
      await Promise.all([
        fetchScheduleStudents(selectedScheduleForStudents.id),
        triggerFullRefresh(),
      ])
    } catch (err) {
      console.error('Remove student from schedule error:', err)
    } finally {
      setRemovingStudentId(null)
    }
  }

  const filteredAvailableStudents = useMemo(() => {
    const q = assignSearch.trim().toLowerCase()
    if (!q) return availableStudents
    return availableStudents.filter((s) =>
      [s.name, s.email, s.phone].some((v) => v?.toLowerCase().includes(q))
    )
  }, [availableStudents, assignSearch])

  const parsedFormTime = useMemo(() => parseTimeRange(form.time), [form.time])

  const allSemesterOptions = useMemo(() => {
    const set = new Set<string>(semesters)
    if (semesterFilter !== 'ALL') set.add(semesterFilter)
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [semesters, semesterFilter])

  if (isRoleLoading || !canManage) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">
          progress_activity
        </span>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header + 2 Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-outline-variant pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            <span className="material-symbols-outlined text-[16px] text-primary">
              calendar_view_week
            </span>
            Phòng Đào tạo · Quản lý Lớp học phần &amp; Thời khóa biểu
          </div>
          <h1 className="academy-page-title text-on-surface">Lịch học &amp; Lớp học phần</h1>
          <p className="text-sm text-on-surface-variant max-w-2xl">
            Tạo lớp học phần lặp hằng tuần, xếp học viên hàng loạt, theo dõi thời khóa biểu tuần, điều chỉnh từng buổi và công bố lịch kèm gửi email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canCreate && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[19px] text-primary">add_box</span>
              Tạo lớp học phần
            </button>
          )}
          <button
            type="button"
            onClick={openBulkPublishModal}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[19px]">campaign</span>
            <span>Công bố lịch</span>
            {draftCountInScope > 0 && (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold tabular-nums">
                {draftCountInScope} nháp
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Top 3-Field Shared Filter Bar: Đợt khai giảng · Khóa học · Lớp học phần */}
      <div className="rounded-2xl border border-outline-variant bg-surface p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-12 gap-3 items-end">
          <div className="xl:col-span-3 space-y-1">
            <label
              htmlFor="top-filter-semester"
              className="block text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant"
            >
              Đợt khai giảng
            </label>
            <select
              id="top-filter-semester"
              value={semesterFilter}
              onChange={(e) => {
                setSemesterFilter(e.target.value)
                setScheduleFilter('ALL')
                setPage(1)
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="ALL">Tất cả đợt khai giảng</option>
              {allSemesterOptions.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-4 space-y-1">
            <label
              htmlFor="top-filter-course"
              className="block text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant"
            >
              Khóa học
            </label>
            <select
              id="top-filter-course"
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value)
                setScheduleFilter('ALL')
                setPage(1)
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="ALL">Tất cả khóa học</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-4 space-y-1">
            <label
              htmlFor="top-filter-schedule"
              className="block text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant"
            >
              Lớp học phần
            </label>
            <select
              id="top-filter-schedule"
              value={scheduleFilter}
              onChange={(e) => {
                setScheduleFilter(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="ALL">Tất cả lớp học phần ({allScopedSchedules.length})</option>
              {allScopedSchedules.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `[${s.code}] ` : ''}
                  {s.name} ({s.time}){!s.isPublished ? ' · Nháp' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-1 flex justify-end">
            {hasActiveTopFilters || hasActiveSubFilters ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                title="Đặt lại tất cả bộ lọc"
              >
                <span className="material-symbols-outlined text-[17px]">filter_alt_off</span>
                <span className="xl:hidden">Đặt lại</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void triggerFullRefresh()}
                className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                title="Làm mới dữ liệu"
              >
                <span className="material-symbols-outlined text-[17px]">refresh</span>
                <span className="xl:hidden">Làm mới</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banners (Course context, Publish result, Conflict warning) */}
      {selectedCourseObj && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary-container/45 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
              menu_book
            </span>
            <p className="text-on-surface truncate">
              Đang lọc khóa học:{' '}
              <strong className="font-semibold">{selectedCourseObj.title}</strong>
              {selectedCourseObj.instructor ? (
                <span className="text-on-surface-variant">
                  {' '}
                  · GV mặc định: {selectedCourseObj.instructor}
                </span>
              ) : null}
            </p>
          </div>
          <Link
            href={ROUTES.admin_courses}
            className="text-xs font-semibold text-primary hover:underline shrink-0"
          >
            Về danh sách khóa học
          </Link>
        </div>
      )}

      {publishBanner && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-emerald-900 dark:text-emerald-200 text-sm"
        >
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[20px] text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">
              campaign
            </span>
            <p className="font-medium leading-relaxed">{publishBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setPublishBanner(null)}
            aria-label="Đóng thông báo công bố"
            className="rounded-md p-1 hover:bg-emerald-200/40"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>
      )}

      {conflictBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 px-4 py-3.5 text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">
              warning
            </span>
            <div className="text-sm">
              <p className="font-semibold">Phát hiện trùng lịch học</p>
              <p className="mt-0.5 leading-relaxed">{conflictBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConflictBanner(null)}
            aria-label="Đóng cảnh báo"
            className="rounded-md p-1 hover:bg-amber-200/50 dark:hover:bg-amber-800/40 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Tổng lớp học phần</span>
            <span className="material-symbols-outlined text-[17px] text-primary">
              calendar_month
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tabular-nums text-on-surface">{summary.total}</span>
            <span className="text-[11px] text-on-surface-variant">
              Mở: {summary.open} · Đang học: {summary.inProgress}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Lịch đã công bố</span>
            <span className="material-symbols-outlined text-[17px] text-emerald-600 dark:text-emerald-400">
              verified
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.published}
            </span>
            <span className="text-[11px] text-on-surface-variant">Chính thức</span>
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Lịch bản nháp</span>
            <span className="material-symbols-outlined text-[17px] text-amber-600 dark:text-amber-400">
              edit_note
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {summary.draft}
            </span>
            <span className="text-[11px] text-on-surface-variant">Chờ công bố</span>
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Lượt HV đã xếp lớp</span>
            <span className="material-symbols-outlined text-[17px] text-indigo-600 dark:text-indigo-400">
              groups
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-on-surface">
              {summary.totalEnrolled}
            </span>
            <span className="text-[11px] text-on-surface-variant">Đầy sĩ số: {summary.full}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('unassigned')}
          className={`col-span-2 lg:col-span-1 text-left rounded-xl border p-3.5 transition-colors ${
            summary.unassignedStudentsCount > 0
              ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-50'
              : 'border-outline-variant bg-surface hover:bg-surface-container-low'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>HV chưa xếp lớp</span>
            <span className="material-symbols-outlined text-[17px] text-amber-600 dark:text-amber-400">
              person_alert
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-amber-800 dark:text-amber-300">
              {summary.unassignedStudentsCount}
            </span>
            <span className="text-[11px] font-semibold text-primary">Xếp lớp ngay →</span>
          </div>
        </button>
      </div>

      {/* 3 Main Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Các chế độ quản lý lịch học"
        className="flex items-center gap-2 border-b border-outline-variant overflow-x-auto pb-0.5 hide-scrollbar"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'classes'}
          onClick={() => setActiveTab('classes')}
          className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'classes'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[19px]">class</span>
          <span>Lớp học phần</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
              activeTab === 'classes'
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            {filteredSchedules.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'timetable'}
          onClick={() => setActiveTab('timetable')}
          className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'timetable'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[19px]">calendar_view_week</span>
          <span>Thời khóa biểu</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'unassigned'}
          onClick={() => setActiveTab('unassigned')}
          className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'unassigned'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[19px]">group_add</span>
          <span>Học viên chưa xếp lớp</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
              summary.unassignedStudentsCount > 0
                ? 'bg-amber-500 text-white'
                : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            {summary.unassignedStudentsCount}
          </span>
        </button>

        {isAdmin && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'conflicts'}
            onClick={() => setActiveTab('conflicts')}
            className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'conflicts'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[19px]">feedback</span>
            <span>Phản hồi lịch</span>
            {openConflictCount !== null && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                  openConflictCount > 0 ? 'bg-amber-500 text-white' : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {openConflictCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* TAB 1: LỚP HỌC PHẦN */}
      {activeTab === 'classes' && (
        <div className="rounded-2xl border border-outline-variant bg-surface overflow-hidden shadow-xs">
          {/* Shift chips + View Mode Switch */}
          <div className="border-b border-outline-variant bg-surface-container-low px-4 pt-3 pb-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0 hide-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setShiftFilter('ALL')
                  setPage(1)
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors border ${
                  shiftFilter === 'ALL'
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                <span>Tất cả ca</span>
                <span className="rounded-full bg-black/10 dark:bg-white/10 px-1.5 py-0.5 text-[11px] tabular-nums">
                  {allScopedSchedules.length}
                </span>
              </button>

              {SHIFT_ORDER.map((shiftKey) => {
                const meta = SHIFT_META[shiftKey]
                const isSelected = shiftFilter === shiftKey
                const count = allScopedSchedules.filter((s) => s.shiftType === shiftKey).length
                return (
                  <button
                    key={shiftKey}
                    type="button"
                    onClick={() => {
                      setShiftFilter(shiftKey)
                      setPage(1)
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors border ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">{meta.icon}</span>
                    <span>{meta.label}</span>
                    <span className="rounded-full bg-black/10 dark:bg-white/10 px-1.5 py-0.5 text-[11px] tabular-nums">
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface p-0.5 self-start xl:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('shift')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'shift'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">view_agenda</span>
                Theo Ca
              </button>
              <button
                type="button"
                onClick={() => setViewMode('semester')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'semester'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">school</span>
                Theo Đợt
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">table_rows</span>
                Bảng phẳng
              </button>
            </div>
          </div>

          {/* Sub-filters Bar */}
          <div className="p-4 border-b border-outline-variant grid grid-cols-1 md:grid-cols-12 gap-3 items-center bg-surface">
            <div className="relative md:col-span-6">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
                search
              </span>
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value)
                  setPage(1)
                }}
                placeholder="Tìm mã lớp, tên lớp, giảng viên, phòng..."
                aria-label="Tìm kiếm lớp học phần"
                className="w-full rounded-lg border border-outline-variant bg-surface-container-low pl-9 pr-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'ALL' | ScheduleStatus)
                  setPage(1)
                }}
                aria-label="Lọc theo trạng thái lớp"
                className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="ALL">Tất cả trạng thái lớp</option>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={publishFilter}
                onChange={(e) => {
                  setPublishFilter(e.target.value as 'ALL' | 'PUBLISHED' | 'DRAFT')
                  setPage(1)
                }}
                aria-label="Lọc theo trạng thái công bố lịch"
                className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="ALL">Tất cả trạng thái lịch</option>
                <option value="PUBLISHED">Đã công bố</option>
                <option value="DRAFT">Bản nháp</option>
              </select>
            </div>
          </div>

          {/* Table Content */}
          {error ? (
            <div role="alert" className="py-14 px-6 text-center space-y-3">
              <span className="material-symbols-outlined text-4xl text-error">error_outline</span>
              <p className="text-sm text-on-surface font-medium">{error}</p>
              <button
                type="button"
                onClick={() => void loadSchedules()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
              >
                Thử tải lại
              </button>
            </div>
          ) : loading ? (
            <div role="status" className="py-16 text-center space-y-2 text-on-surface-variant">
              <span className="material-symbols-outlined animate-spin text-3xl text-primary">
                progress_activity
              </span>
              <p className="text-sm">Đang tải danh sách lớp học phần…</p>
            </div>
          ) : paginatedSchedules.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-outline">event_busy</span>
              <div className="space-y-1">
                <p className="text-base font-semibold text-on-surface">
                  {hasActiveTopFilters || hasActiveSubFilters
                    ? 'Không có lớp học phần nào khớp bộ lọc'
                    : 'Chưa có lớp học phần nào được tạo'}
                </p>
                <p className="text-sm text-on-surface-variant">
                  Nhấn &quot;Tạo lớp học phần&quot; để khởi tạo lớp lặp hằng tuần theo đợt khai giảng.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                {(hasActiveTopFilters || hasActiveSubFilters) && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="rounded-lg border border-outline-variant px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Tạo lớp học phần
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {groupedSections.map((section) => (
                <section key={section.key} aria-label={section.title}>
                  {(viewMode !== 'table' || shiftFilter !== 'ALL') && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-surface-container-low/80 border-b border-outline-variant border-l-4 ${section.accentClass}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-primary">
                          {section.icon}
                        </span>
                        <h2 className="text-sm font-semibold text-on-surface">{section.title}</h2>
                      </div>
                      <span className="text-xs font-medium text-on-surface-variant">
                        {section.subtitle}
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1060px]">
                      <thead>
                        <tr className="bg-surface-container-low/50 border-b border-outline-variant text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                          <th className="px-4 py-3 w-[135px]">Mã lớp / Đợt</th>
                          <th className="px-4 py-3 min-w-[205px]">Lớp &amp; Khóa học</th>
                          <th className="px-4 py-3 min-w-[175px]">Lịch học &amp; Phòng</th>
                          <th className="px-4 py-3 min-w-[135px]">Giảng viên</th>
                          <th className="px-4 py-3 w-[135px]">Sĩ số</th>
                          <th className="px-4 py-3 w-[135px]">Trạng thái lịch</th>
                          <th className="px-4 py-3 w-[140px]">Trạng thái lớp</th>
                          <th className="px-4 py-3 w-[160px] text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60 text-sm">
                        {section.items.map((item) => {
                          const shiftInfo = SHIFT_META[item.shiftType] || SHIFT_META.TOI
                          const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.OPEN
                          const maxCap = Math.max(1, item.maxStudents || 30)
                          const pct = Math.min(100, Math.round((item.enrolledCount / maxCap) * 100))
                          const barColor =
                            pct >= 100
                              ? 'bg-rose-500'
                              : pct >= 75
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'

                          return (
                            <tr
                              key={item.id}
                              onClick={() => openStudentsModal(item, 'assign')}
                              className="hover:bg-surface-container-low/70 transition-colors align-top cursor-pointer"
                            >
                              {/* Code, shift badge, semester */}
                              <td className="px-4 py-3.5">
                                <div className="flex flex-col gap-1.5 items-start">
                                  <span className="inline-flex items-center rounded-md bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-on-surface border border-outline-variant">
                                    {item.code || 'CHƯA MÃ'}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${shiftInfo.badgeClass}`}
                                    >
                                      {shiftInfo.shortLabel}
                                    </span>
                                    <span className="text-[11px] font-medium text-on-surface-variant">
                                      {item.semester || 'HK1-2026'}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Name & Course */}
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-on-surface leading-snug">
                                  {item.name}
                                </p>
                                <p className="mt-0.5 text-xs text-on-surface-variant line-clamp-1">
                                  {item.course?.title || 'Khóa học'}
                                </p>
                                {item.note ? (
                                  <p
                                    className="mt-1 text-[11px] text-on-surface-variant/80 italic line-clamp-1"
                                    title={item.note}
                                  >
                                    {item.note}
                                  </p>
                                ) : null}
                              </td>

                              {/* Days, Time, Room */}
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-1.5 text-on-surface font-medium text-xs">
                                  <span className="material-symbols-outlined text-[15px] text-primary shrink-0">
                                    schedule
                                  </span>
                                  <span className="tabular-nums">{item.time || '—'}</span>
                                </div>
                                <p className="mt-1 text-xs text-on-surface-variant">
                                  {item.days || 'Chưa xếp thứ'}
                                </p>
                                <p className="mt-0.5 text-[11px] text-on-surface-variant truncate max-w-[190px]">
                                  {item.room || 'Online · Google Meet'}
                                </p>
                              </td>

                              {/* Instructor */}
                              <td className="px-4 py-3.5">
                                <p className="text-sm font-medium text-on-surface">
                                  {item.effectiveInstructor || '—'}
                                </p>
                              </td>

                              {/* Capacity */}
                              <td className="px-4 py-3.5">
                                <div className="flex items-baseline justify-between text-xs font-semibold tabular-nums">
                                  <span className="text-on-surface">
                                    {item.enrolledCount} / {item.maxStudents}
                                  </span>
                                  <span className="text-[11px] font-normal text-on-surface-variant">
                                    còn {item.availableSlots}
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${barColor}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </td>

                              {/* Schedule Publication Status */}
                              <td
                                className="px-4 py-3.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {item.isPublished ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                      <span className="material-symbols-outlined text-[13px]">
                                        verified
                                      </span>
                                      Đã công bố
                                    </span>
                                    {item.publishedAt && (
                                      <p className="text-[10px] text-on-surface-variant tabular-nums">
                                        {formatDateVi(item.publishedAt)}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-start gap-1">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                      <span className="material-symbols-outlined text-[13px]">
                                        edit_note
                                      </span>
                                      Bản nháp
                                    </span>
                                    {item.status !== 'CANCELLED' && (
                                      <button
                                        type="button"
                                        onClick={() => openSinglePublishModal(item)}
                                        className="text-[11px] font-semibold text-primary hover:underline"
                                      >
                                        Công bố nhanh →
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Quick Class Status Select */}
                              <td
                                className="px-4 py-3.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <select
                                  value={item.status}
                                  disabled={updatingStatusId === item.id}
                                  onChange={(e) =>
                                    void handleQuickStatusChange(
                                      item,
                                      e.target.value as ScheduleStatus
                                    )
                                  }
                                  aria-label={`Trạng thái lớp ${item.name}`}
                                  className={`w-full rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 ${statusInfo.badgeClass}`}
                                >
                                  {STATUS_OPTIONS.map((opt) => (
                                    <option
                                      key={opt.value}
                                      value={opt.value}
                                      className="bg-surface text-on-surface"
                                    >
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              {/* Row Actions */}
                              <td
                                className="px-4 py-3.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openStudentsModal(item, 'assign')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary-container/45 px-2.5 py-1.5 text-xs font-semibold text-on-primary-container hover:opacity-90 transition-opacity"
                                    title="Mở lớp để thêm nhiều học viên cùng lúc"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">
                                      person_add
                                    </span>
                                    <span>Học viên</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="rounded-lg p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
                                    title="Sửa lớp học phần"
                                    aria-label={`Sửa lớp ${item.name}`}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      edit
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteSchedule(item)}
                                    className="rounded-lg p-1.5 text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors"
                                    title="Xóa lớp học phần"
                                    aria-label={`Xóa lớp ${item.name}`}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      delete
                                    </span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}

          {!error && !loading && filteredSchedules.length > PAGE_SIZE && (
            <div className="border-t border-outline-variant bg-surface-container-low/40">
              <PaginationControls result={pageResult} onPageChange={setPage} busy={loading} />
            </div>
          )}
        </div>
      )}

      {/* TAB 2: THỜI KHÓA BIỂU TUẦN */}
      {activeTab === 'timetable' && (
        <WeeklyTimetableTab
          semesterFilter={semesterFilter}
          courseFilter={courseFilter}
          scheduleFilter={scheduleFilter}
          allSchedules={allScopedSchedules}
          refreshKey={childRefreshKey}
          onDataMutated={loadSchedules}
          onOpenStudentsForSchedule={handleOpenStudentsByScheduleId}
        />
      )}

      {/* TAB 3: HỌC VIÊN CHƯA XẾP LỚP */}
      {activeTab === 'unassigned' && (
        <UnassignedStudentsTab
          courseFilter={courseFilter}
          refreshKey={childRefreshKey}
          onAssigned={triggerFullRefresh}
          onCreateClassForCourse={(courseId) => openCreateModal(courseId)}
        />
      )}

      {activeTab === 'conflicts' && isAdmin && (
        <ScheduleConflictsTab
          courseFilter={courseFilter}
          refreshKey={childRefreshKey}
          onOpenCount={setOpenConflictCount}
          onResolved={triggerFullRefresh}
        />
      )}

      {/* Modal Xem trước & Công bố lịch */}
      <PublishScheduleModal
        open={publishModalOpen}
        onClose={() => {
          setPublishModalOpen(false)
          setPublishSingleTarget(null)
        }}
        schedules={topFilteredSchedules}
        semesterFilter={semesterFilter}
        courseFilter={courseFilter}
        scheduleFilter={scheduleFilter}
        courseTitle={selectedCourseObj?.title}
        targetSingleSchedule={publishSingleTarget}
        onPublished={handlePublishedCallback}
      />

      {/* Modal Tạo / Sửa Lớp học phần */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-form-title"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-outline-variant bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
              <div>
                <h2 id="schedule-form-title" className="text-lg font-semibold text-on-surface">
                  {formMode === 'create'
                    ? 'Tạo lớp học phần mới'
                    : 'Cập nhật thông tin lớp học phần'}
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Đặt lịch lặp hằng tuần; hệ thống tự động kiểm tra trùng lịch giảng viên và khung giờ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
              <form id="admin-schedule-form" onSubmit={handleSaveSchedule} className="space-y-5">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-error/30 bg-error-container/60 px-3.5 py-2.5 text-sm text-on-error-container flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Khóa học / Học phần <span className="text-error">*</span>
                    </label>
                    <select
                      required
                      value={form.courseId}
                      onChange={(e) => setForm((prev) => ({ ...prev, courseId: e.target.value }))}
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    >
                      <option value="" disabled>
                        -- Chọn khóa học --
                      </option>
                      {(formMode === 'create' ? ownedCourses : courses).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} {c.instructor ? `(${c.instructor})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Mã lớp học phần
                    </label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                      }
                      placeholder="Để trống tự sinh (VD: CA-01)"
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm font-mono text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Đợt khai giảng / Học kỳ
                    </label>
                    <input
                      type="text"
                      list="semester-suggestions"
                      value={form.semester}
                      onChange={(e) => setForm((prev) => ({ ...prev, semester: e.target.value }))}
                      placeholder="VD: HK1-2026"
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                    <datalist id="semester-suggestions">
                      {Array.from(new Set([...SEMESTER_SUGGESTIONS, ...semesters])).map((sem) => (
                        <option key={sem} value={sem} />
                      ))}
                    </datalist>
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Khung ca học <span className="text-error">*</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {SHIFT_ORDER.map((shiftKey) => {
                        const meta = SHIFT_META[shiftKey]
                        const active = form.shiftType === shiftKey
                        return (
                          <button
                            key={shiftKey}
                            type="button"
                            onClick={() => handleShiftSelectInForm(shiftKey)}
                            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                              active
                                ? 'border-primary bg-primary-container text-on-primary-container shadow-sm'
                                : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                              <span className="material-symbols-outlined text-[16px]">
                                {meta.icon}
                              </span>
                              {meta.label}
                            </span>
                            <span className="text-[11px] opacity-80 mt-0.5">{meta.timeHint}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Tên lớp học phần <span className="text-error">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="VD: Ca Tối 2-4-6 · Khóa K12"
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Lịch lặp hằng tuần (Thứ / Ngày học)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_CHIPS.map((day) => {
                        const selected = form.days
                          .split(/[,/·]+/)
                          .map((s) => s.trim())
                          .includes(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => toggleWeekdayChip(day)}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? 'border-primary bg-primary text-on-primary'
                                : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            {day}
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={form.days}
                        onChange={(e) => setForm((prev) => ({ ...prev, days: e.target.value }))}
                        placeholder="VD: Thứ 2, Thứ 4, Thứ 6 hoặc 2026-05-15"
                        className="flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                      <input
                        type="date"
                        value={specificDatePicker}
                        onChange={(e) => {
                          setSpecificDatePicker(e.target.value)
                          if (e.target.value) {
                            setForm((prev) => ({ ...prev, days: e.target.value }))
                          }
                        }}
                        aria-label="Chọn ngày học cụ thể"
                        title="Chọn ngày học cụ thể nếu là buổi đơn lẻ"
                        className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Khung giờ học <span className="text-error">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <select
                        value={parsedFormTime.start}
                        onChange={(e) => {
                          const start = e.target.value
                          const end = parsedFormTime.end || ''
                          setForm((prev) => ({
                            ...prev,
                            time: start && end ? `${start} - ${end}` : start,
                          }))
                        }}
                        aria-label="Giờ bắt đầu"
                        className="sm:col-span-3 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      >
                        <option value="">Bắt đầu</option>
                        {TIME_SLOTS_15M.map((slot) => (
                          <option key={`start-${slot}`} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                      <span className="hidden sm:block sm:col-span-1 text-center text-on-surface-variant font-bold">
                        –
                      </span>
                      <select
                        value={parsedFormTime.end}
                        onChange={(e) => {
                          const end = e.target.value
                          const start = parsedFormTime.start || ''
                          setForm((prev) => ({
                            ...prev,
                            time: start && end ? `${start} - ${end}` : end,
                          }))
                        }}
                        aria-label="Giờ kết thúc"
                        className="sm:col-span-3 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      >
                        <option value="">Kết thúc</option>
                        {TIME_SLOTS_15M.map((slot) => (
                          <option key={`end-${slot}`} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        value={form.time}
                        onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                        placeholder="19:30 - 21:30"
                        aria-label="Nhập khung giờ học"
                        className="sm:col-span-5 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, time: preset }))}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            form.time.trim() === preset
                              ? 'border-primary bg-primary-container text-on-primary-container'
                              : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Phòng học / Hình thức
                    </label>
                    <input
                      type="text"
                      value={form.room}
                      onChange={(e) => setForm((prev) => ({ ...prev, room: e.target.value }))}
                      placeholder="Online · Google Meet"
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Giảng viên phụ trách lớp (tùy chọn)
                    </label>
                    {isAdmin && (
                      <ClassTeacherSelect
                        value={form.teacherId}
                        onChange={(teacherId) =>
                          setForm((prev) => ({
                            ...prev,
                            teacherId,
                            instructorName:
                              teacherId === initialTeacherId
                                ? editingTeacher?.instructorName || ''
                                : '',
                          }))
                        }
                        courseInstructor={formSelectedCourse?.instructor}
                        currentName={editingTeacher?.instructorName}
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    )}
                    {!(isAdmin && form.teacherId) && (
                      <input
                        type="text"
                        value={form.instructorName}
                        readOnly={!isAdmin && Boolean(form.teacherId)}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, instructorName: e.target.value }))
                        }
                        placeholder={
                          formSelectedCourse?.instructor
                            ? `Mặc định: ${formSelectedCourse.instructor}`
                            : 'Để trống dùng giảng viên khóa học'
                        }
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    )}
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Link phòng học trực tuyến (Google Meet / Zoom)
                    </label>
                    <input
                      type="url"
                      value={form.meetLink}
                      onChange={(e) => setForm((prev) => ({ ...prev, meetLink: e.target.value }))}
                      placeholder="https://meet.google.com/..."
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Sĩ số tối đa
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      required
                      value={form.maxStudents}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          maxStudents: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm tabular-nums text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Trạng thái lớp
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          status: e.target.value as ScheduleStatus,
                        }))
                      }
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Ghi chú học vụ
                    </label>
                    <textarea
                      rows={3}
                      value={form.note}
                      onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                      placeholder="Lưu ý khai giảng, yêu cầu chuẩn bị tài khoản quảng cáo, trợ giảng..."
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
                    />
                  </div>
                </div>
              </form>
            </div>

            <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                disabled={isSubmitting}
                className="rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="admin-schedule-form"
                disabled={isSubmitting}
                className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-60"
              >
                {isSubmitting && (
                  <span className="material-symbols-outlined animate-spin text-[17px]">
                    progress_activity
                  </span>
                )}
                {formMode === 'create' ? 'Tạo lớp học phần' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm Học viên & Danh sách Lớp */}
      {studentsModalOpen && selectedScheduleForStudents && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-students-title"
        >
          <div className="w-full max-w-3xl rounded-2xl border border-outline-variant bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant bg-surface-container-low flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedScheduleForStudents.code && (
                    <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-on-surface border border-outline-variant">
                      {selectedScheduleForStudents.code}
                    </span>
                  )}
                  <h2
                    id="schedule-students-title"
                    className="text-lg font-semibold text-on-surface truncate"
                  >
                    {selectedScheduleForStudents.name}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      selectedScheduleForStudents.isPublished
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                    }`}
                  >
                    {selectedScheduleForStudents.isPublished ? 'Đã công bố' : 'Bản nháp'}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  {selectedScheduleForStudents.course?.title} ·{' '}
                  {selectedScheduleForStudents.days || 'Chưa xếp ngày'} ·{' '}
                  {selectedScheduleForStudents.time} · Sĩ số:{' '}
                  <strong className="text-on-surface tabular-nums">
                    {enrolledStudents.length} / {selectedScheduleForStudents.maxStudents}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!selectedScheduleForStudents.isPublished &&
                  selectedScheduleForStudents.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      disabled={quickPublishingId === selectedScheduleForStudents.id}
                      onClick={() =>
                        void handleQuickPublishInStudentsModal(selectedScheduleForStudents)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]">campaign</span>
                      {quickPublishingId === selectedScheduleForStudents.id
                        ? 'Đang công bố...'
                        : 'Công bố lớp này'}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setStudentsModalOpen(false)}
                  aria-label="Đóng danh sách học viên"
                  className="rounded-lg p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            {/* Modal Sub-tabs */}
            <div className="px-6 pt-3 border-b border-outline-variant flex items-center gap-3 bg-surface">
              <button
                type="button"
                onClick={() => setStudentsModalTab('assign')}
                disabled={
                  selectedScheduleForStudents.status === 'CANCELLED' ||
                  selectedScheduleForStudents.status === 'COMPLETED'
                }
                className={`pb-2.5 px-2 text-sm font-semibold border-b-2 transition-colors disabled:opacity-45 ${
                  studentsModalTab === 'assign'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Thêm học viên ({availableStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setStudentsModalTab('enrolled')}
                className={`pb-2.5 px-2 text-sm font-semibold border-b-2 transition-colors ${
                  studentsModalTab === 'enrolled'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Học viên trong lớp ({enrolledStudents.length})
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
              {assignFeedback && (
                <div
                  role="status"
                  className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                    assignFeedback.tone === 'success'
                      ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                      : 'border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
                      {assignFeedback.tone === 'success' ? 'mark_email_read' : 'info'}
                    </span>
                    <div>
                      <p className="font-semibold text-sm">{assignFeedback.headline}</p>
                      {assignFeedback.detail && (
                        <p className="mt-0.5 leading-relaxed opacity-90">{assignFeedback.detail}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAssignFeedback(null)}
                    aria-label="Đóng thông báo"
                    className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              )}

              {studentsLoading ? (
                <div className="py-12 text-center text-on-surface-variant space-y-2">
                  <span className="material-symbols-outlined animate-spin text-3xl text-primary">
                    progress_activity
                  </span>
                  <p className="text-sm">Đang tải danh sách học viên…</p>
                </div>
              ) : studentsError ? (
                <div role="alert" className="py-10 text-center space-y-3">
                  <p className="text-sm text-error">{studentsError}</p>
                  <button
                    type="button"
                    onClick={() => void fetchScheduleStudents(selectedScheduleForStudents.id)}
                    className="rounded-lg border border-outline-variant px-3.5 py-1.5 text-xs font-medium"
                  >
                    Thử lại
                  </button>
                </div>
              ) : studentsModalTab === 'enrolled' ? (
                enrolledStudents.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-on-surface-variant">
                    <span className="material-symbols-outlined text-4xl text-outline">
                      group_add
                    </span>
                    <p className="text-sm font-medium text-on-surface">
                      Chưa có học viên nào trong lớp học phần này.
                    </p>
                    {selectedScheduleForStudents.status !== 'CANCELLED' &&
                      selectedScheduleForStudents.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => setStudentsModalTab('assign')}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3.5 py-2 text-xs font-semibold text-on-primary-container hover:opacity-90"
                        >
                          <span className="material-symbols-outlined text-[16px]">person_add</span>
                          Thêm học viên vào lớp ngay
                        </button>
                      )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-outline-variant">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-surface-container-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                          <th className="px-4 py-2.5">Học viên</th>
                          <th className="px-4 py-2.5">Email</th>
                          <th className="px-4 py-2.5">SĐT</th>
                          <th className="px-4 py-2.5">Ngày ghi danh</th>
                          <th className="px-4 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/60">
                        {enrolledStudents.map((st) => (
                          <tr key={st.id} className="hover:bg-surface-container-low/50">
                            <td className="px-4 py-3 font-medium text-on-surface">{st.name}</td>
                            <td className="px-4 py-3 text-on-surface-variant">{st.email}</td>
                            <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                              {st.phone || '—'}
                            </td>
                            <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                              {formatDateVi(st.enrolledAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={removingStudentId === st.id}
                                onClick={() => void handleRemoveStudentFromSchedule(st)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-error hover:bg-error-container/40 disabled:opacity-40"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  person_remove
                                </span>
                                Gỡ
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-outline-variant bg-surface-container-low/70 p-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                      <div className="relative flex-1">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
                          search
                        </span>
                        <input
                          type="search"
                          value={assignSearch}
                          onChange={(e) => setAssignSearch(e.target.value)}
                          placeholder="Tìm học viên đã ghi danh theo tên, email, SĐT..."
                          className="w-full rounded-lg border border-outline-variant bg-surface pl-9 pr-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                        />
                      </div>
                      {filteredAvailableStudents.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = filteredAvailableStudents.map((s) => s.id)
                            const allSelected = visibleIds.every((id) => selectedAssignIds.has(id))
                            setSelectedAssignIds((prev) => {
                              const next = new Set(prev)
                              if (allSelected) {
                                visibleIds.forEach((id) => next.delete(id))
                              } else {
                                visibleIds.forEach((id) => next.add(id))
                              }
                              return next
                            })
                          }}
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container shrink-0"
                        >
                          {filteredAvailableStudents.every((s) => selectedAssignIds.has(s.id))
                            ? 'Bỏ chọn tất cả'
                            : 'Chọn tất cả'}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyEmailOnAssign}
                          onChange={(e) => setNotifyEmailOnAssign(e.target.checked)}
                          className="rounded border-outline-variant text-primary focus:ring-primary"
                        />
                        Gửi email thông báo lịch học cho học viên
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface-variant cursor-pointer">
                        <input
                          type="checkbox"
                          checked={replaceExistingOnAssign}
                          onChange={(e) => setReplaceExistingOnAssign(e.target.checked)}
                          className="rounded border-outline-variant text-primary focus:ring-primary"
                        />
                        Thay thế ca cũ trong khóa này
                      </label>
                    </div>
                  </div>

                  {filteredAvailableStudents.length === 0 ? (
                    <p className="py-8 text-center text-sm text-on-surface-variant">
                      Không tìm thấy học viên khả dụng để thêm vào lớp.
                    </p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto rounded-xl border border-outline-variant divide-y divide-outline-variant/60">
                      {filteredAvailableStudents.map((st) => {
                        const checked = selectedAssignIds.has(st.id)
                        return (
                          <label
                            key={st.id}
                            className={`flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-surface-container-low transition-colors ${
                              checked ? 'bg-primary-container/40' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedAssignIds((prev) => {
                                    const next = new Set(prev)
                                    if (next.has(st.id)) next.delete(st.id)
                                    else next.add(st.id)
                                    return next
                                  })
                                }}
                                className="rounded border-outline-variant text-primary focus:ring-primary"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-on-surface truncate">
                                  {st.name}
                                </p>
                                <p className="text-xs text-on-surface-variant truncate">
                                  {st.email} {st.phone ? `· ${st.phone}` : ''}
                                </p>
                              </div>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
              <div className="text-xs text-on-surface-variant">
                {studentsModalTab === 'assign' && selectedAssignIds.size > 0
                  ? `Đã chọn ${selectedAssignIds.size} học viên`
                  : `Còn ${Math.max(
                      0,
                      (selectedScheduleForStudents.maxStudents || 30) - enrolledStudents.length
                    )} chỗ trống`}
              </div>
              <div className="flex items-center gap-2">
                {studentsModalTab === 'assign' && (
                  <button
                    type="button"
                    disabled={isAssigning || selectedAssignIds.size === 0}
                    onClick={() => void handleAssignStudents()}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  >
                    {isAssigning ? (
                      <span className="material-symbols-outlined animate-spin text-[16px]">
                        progress_activity
                      </span>
                    ) : (
                      <span className="material-symbols-outlined text-[16px]">
                        {notifyEmailOnAssign ? 'send' : 'person_add'}
                      </span>
                    )}
                    {notifyEmailOnAssign
                      ? `Thêm vào lớp & gửi mail (${selectedAssignIds.size})`
                      : `Thêm vào lớp (${selectedAssignIds.size})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStudentsModalOpen(false)}
                  className="rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AdminSchedulesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center h-[50vh]">
          <span className="material-symbols-outlined animate-spin text-4xl text-primary">
            progress_activity
          </span>
        </div>
      }
    >
      <AdminSchedulesContent />
    </Suspense>
  )
}
