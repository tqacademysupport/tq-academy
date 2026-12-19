'use client'

import SubmissionGradeEditor from './SubmissionGradeEditor'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AdminScheduleItem,
  AssignStudentsResponse,
  AssignmentSubmissionsResponse,
  AvailableStudent,
  ClassAssignmentItem,
  PlannedSessionItem,
  SCHEDULE_STATE_META,
  SCHEDULE_STATUS_META,
  ScheduleStudent,
  ScheduleStudentsResponse,
  TransferStudentResponse,
  addDaysIso,
  apiFetch,
  formatDateTimeVi,
  formatDateVi,
  formatEmailSummaryText,
  getAssignmentStatusMeta,
  getMondayOfWeekIso,
  getTodayVnIso,
  getWeekdayViFromIso,
  invalidateAllScheduleCaches,
  resolveScheduleState,
} from './types'
import FullCoursePlanModal from './FullCoursePlanModal'

type DrawerTab = 'schedule' | 'students' | 'assignments'

interface ClassDetailDrawerProps {
  schedule: AdminScheduleItem | null
  allSchedules?: AdminScheduleItem[]
  onClose: () => void
  onEdit: (schedule: AdminScheduleItem) => void
  onPublishSingle: (schedule: AdminScheduleItem) => void
  onMutated: () => void
}

function toVnDateInput(iso?: string | null): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt)
  const y = parts.find((p) => p.type === 'year')?.value || '2026'
  const m = parts.find((p) => p.type === 'month')?.value || '01'
  const d = parts.find((p) => p.type === 'day')?.value || '01'
  return `${y}-${m}-${d}`
}

function toVnTimeInput(iso?: string | null): string {
  if (!iso) return '23:59'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '23:59'
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt)
  const h = parts.find((p) => p.type === 'hour')?.value || '23'
  const min = parts.find((p) => p.type === 'minute')?.value || '59'
  return `${h}:${min}`
}

function buildVnIsoDateTime(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.slice(0, 10)
  const cleanTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '23:59'
  return `${cleanDate}T${cleanTime}:00+07:00`
}

export default function ClassDetailDrawer({
  schedule,
  allSchedules = [],
  onClose,
  onEdit,
  onPublishSingle,
  onMutated,
}: ClassDetailDrawerProps) {
  const [detailSchedule, setDetailSchedule] = useState<AdminScheduleItem | null>(schedule)
  const [activeTab, setActiveTab] = useState<DrawerTab>('schedule')

  // Tab 1: Schedule & Sessions state
  const [sessions, setSessions] = useState<PlannedSessionItem[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  const [planModalOpen, setPlanModalOpen] = useState(false)

  // Tab 2: Students & Transfer state
  const [students, setStudents] = useState<ScheduleStudent[]>([])
  const [availableStudents, setAvailableStudents] = useState<AvailableStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [showAddStudents, setShowAddStudents] = useState(false)
  const [searchAdd, setSearchAdd] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [assigning, setAssigning] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [assignResult, setAssignResult] = useState<AssignStudentsResponse | null>(null)

  // Transfer student modal state
  const [transferStudent, setTransferStudent] = useState<ScheduleStudent | null>(null)
  const [transferTargetId, setTransferTargetId] = useState<string>('')
  const [transferReason, setTransferReason] = useState<string>('')
  const [transferNotify, setTransferNotify] = useState<boolean>(true)
  const [transferring, setTransferring] = useState<boolean>(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  const [coursePeerSchedules, setCoursePeerSchedules] = useState<AdminScheduleItem[]>([])

  // Tab 3: Assignments state
  const [assignments, setAssignments] = useState<ClassAssignmentItem[]>([])
  const [assignmentsLoading, setAssignmentsLoading] = useState(false)
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null)
  const [showCreateAssignment, setShowCreateAssignment] = useState(false)
  const [asgTitle, setAsgTitle] = useState('')
  const [asgDescription, setAsgDescription] = useState('')
  const [asgAttachmentUrl, setAsgAttachmentUrl] = useState('')
  const [asgDueDate, setAsgDueDate] = useState(() => addDaysIso(getTodayVnIso(), 3))
  const [asgDueTime, setAsgDueTime] = useState('23:59')
  const [asgSessionId, setAsgSessionId] = useState('')
  const [asgAllowLate, setAsgAllowLate] = useState(true)
  const [asgSaving, setAsgSaving] = useState(false)
  const [asgFormError, setAsgFormError] = useState<string | null>(null)

  // Inline edit deadline on an assignment
  const [editingDueId, setEditingDueId] = useState<string | null>(null)
  const [editDueDate, setEditDueDate] = useState('')
  const [editDueTime, setEditDueTime] = useState('23:59')
  const [updatingDueId, setUpdatingDueId] = useState<string | null>(null)
  const [deletingAsgId, setDeletingAsgId] = useState<string | null>(null)

  // View submissions state
  const [viewingAssignment, setViewingAssignment] = useState<ClassAssignmentItem | null>(null)
  const [submissionsData, setSubmissionsData] = useState<AssignmentSubmissionsResponse | null>(null)
  const [submissionsLoading, setSubmissionsLoading] = useState(false)
  const [submissionsError, setSubmissionsError] = useState<string | null>(null)

  // Shared drawer feedback
  const [drawerToast, setDrawerToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  )

  const loadSessions = useCallback(async (sched: AdminScheduleItem) => {
    setSessionsLoading(true)
    setSessionsError(null)
    try {
      const startIso = (sched.startDate || getTodayVnIso()).slice(0, 10)
      const endIso = (sched.endDate || addDaysIso(startIso, 56)).slice(0, 10)
      const firstMonday = getMondayOfWeekIso(startIso)
      const lastMonday = getMondayOfWeekIso(endIso >= startIso ? endIso : startIso)

      const weekMondays: string[] = []
      let cursor = firstMonday
      let guard = 0
      while (cursor <= lastMonday && guard < 24) {
        weekMondays.push(cursor)
        cursor = addDaysIso(cursor, 7)
        guard += 1
      }
      if (weekMondays.length === 0) weekMondays.push(firstMonday)

      const responses = await Promise.all(
        weekMondays.map((weekStart) =>
          apiFetch<any>(
            `/api/admin/schedules/timetable?scheduleId=${encodeURIComponent(
              sched.id
            )}&weekStart=${encodeURIComponent(weekStart)}`
          ).catch(() => ({ sessions: [] }))
        )
      )

      const seen = new Map<string, PlannedSessionItem>()
      let counter = 0
      for (const res of responses) {
        const list = Array.isArray(res?.sessions) ? res.sessions : []
        for (const s of list) {
          const dateIso = (s.sessionDate || s.date || '').slice(0, 10)
          const key = s.sessionId || s.id || `${dateIso}_${s.time || ''}`
          if (seen.has(key)) continue
          counter += 1
          seen.set(key, {
            id: s.sessionId || (s.id && !String(s.id).includes(':') ? s.id : undefined),
            sessionNumber: s.sessionNumber ?? counter,
            title: s.title || `Buổi ${s.sessionNumber ?? counter}`,
            sessionDate: dateIso,
            weekday: s.weekday,
            startTime: s.startTime || (s.time ? s.time.split(/[-–]/)[0]?.trim() : '') || '',
            endTime: s.endTime || (s.time ? s.time.split(/[-–]/)[1]?.trim() : '') || '',
            time: s.time,
            meetLink: s.meetLink || sched.meetLink || '',
            room: s.room || sched.room || '',
            status: s.status || 'SCHEDULED',
            note: s.note || '',
            isCustomEdited: Boolean(s.isCustomEdited),
          })
        }
      }

      const sorted = Array.from(seen.values()).sort((a, b) => {
        if (a.sessionDate !== b.sessionDate) return a.sessionDate.localeCompare(b.sessionDate)
        return (a.startTime || '').localeCompare(b.startTime || '')
      })
      setSessions(
        sorted.map((item, idx) => ({
          ...item,
          sessionNumber: item.sessionNumber || idx + 1,
        }))
      )
    } catch (err) {
      setSessionsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách buổi học của lớp.'
      )
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  const loadStudents = useCallback(async (scheduleId: string) => {
    setStudentsLoading(true)
    setStudentsError(null)
    try {
      const data = await apiFetch<ScheduleStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/students`
      )
      if (data.schedule) setDetailSchedule((prev) => ({ ...(prev || {}), ...data.schedule }))
      setStudents(Array.isArray(data.students) ? data.students : [])
      setAvailableStudents(Array.isArray(data.availableStudents) ? data.availableStudents : [])
    } catch (err) {
      setStudentsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách học viên của lớp.'
      )
    } finally {
      setStudentsLoading(false)
    }
  }, [])

  const loadAssignments = useCallback(async (scheduleId: string) => {
    setAssignmentsLoading(true)
    setAssignmentsError(null)
    try {
      const data = await apiFetch<any>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/assignments`
      )
      const list: ClassAssignmentItem[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.assignments)
          ? data.assignments
          : Array.isArray(data?.items)
            ? data.items
            : []
      setAssignments(list)
    } catch (err) {
      setAssignmentsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách bài tập của lớp.'
      )
    } finally {
      setAssignmentsLoading(false)
    }
  }, [])

  const loadSameCourseSchedules = useCallback(
    async (courseId: string, currentId: string) => {
      const fromProps = allSchedules.filter(
        (s) =>
          s.courseId === courseId &&
          s.id !== currentId &&
          s.status !== 'CANCELLED' &&
          s.status !== 'COMPLETED'
      )
      if (fromProps.length > 0) {
        setCoursePeerSchedules(fromProps)
      }
      try {
        const res = await apiFetch<any>(
          `/api/admin/schedules?courseId=${encodeURIComponent(courseId)}&page=1&pageSize=100`
        )
        const list: AdminScheduleItem[] = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.schedules)
            ? res.schedules
            : []
        setCoursePeerSchedules(
          list.filter(
            (s) =>
              s.id !== currentId && s.status !== 'CANCELLED' && s.status !== 'COMPLETED'
          )
        )
      } catch {
        // Keep prop fallback
      }
    },
    [allSchedules]
  )

  useEffect(() => {
    if (!schedule) return
    setDetailSchedule(schedule)
    setActiveTab('schedule')
    setDrawerToast(null)
    setShowAddStudents(false)
    setSelectedIds(new Set())
    setSearchAdd('')
    setAssignResult(null)
    setTransferStudent(null)
    setShowCreateAssignment(false)
    setViewingAssignment(null)
    setSubmissionsData(null)
    setEditingDueId(null)
    void loadSessions(schedule)
    void loadStudents(schedule.id)
    void loadAssignments(schedule.id)
    if (schedule.courseId) {
      void loadSameCourseSchedules(schedule.courseId, schedule.id)
    }
  }, [schedule, loadSessions, loadStudents, loadAssignments, loadSameCourseSchedules])

  useEffect(() => {
    if (!schedule) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !planModalOpen && !transferStudent) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [schedule, planModalOpen, transferStudent, onClose])

  const filteredAvailable = useMemo(() => {
    const q = searchAdd.trim().toLowerCase()
    if (!q) return availableStudents
    return availableStudents.filter(
      (st) =>
        st.name?.toLowerCase().includes(q) ||
        st.email?.toLowerCase().includes(q) ||
        (st.studentCode && st.studentCode.toLowerCase().includes(q)) ||
        (st.phone && st.phone.toLowerCase().includes(q))
    )
  }, [availableStudents, searchAdd])

  if (!schedule) return null

  const current = detailSchedule || schedule
  const scheduleState = resolveScheduleState(current)
  const stateMeta = SCHEDULE_STATE_META[scheduleState]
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
    setDrawerToast(null)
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
      setDrawerToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xếp học viên vào lớp.',
      })
    } finally {
      setAssigning(false)
    }
  }

  const handleRemoveStudent = async (userId: string, studentName: string) => {
    setRemovingId(userId)
    setDrawerToast(null)
    try {
      await apiFetch(
        `/api/admin/schedules/${encodeURIComponent(current.id)}/students/${encodeURIComponent(
          userId
        )}`,
        { method: 'DELETE' }
      )
      setDrawerToast({
        tone: 'success',
        text: `Đã gỡ học viên ${studentName} khỏi lớp ${current.code || current.name}.`,
      })
      invalidateAllScheduleCaches()
      await loadStudents(current.id)
      onMutated()
    } catch (err) {
      setDrawerToast({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Không thể gỡ học viên ${studentName} khỏi lớp.`,
      })
    } finally {
      setRemovingId(null)
    }
  }

  const openTransferModal = (st: ScheduleStudent) => {
    setTransferStudent(st)
    setTransferTargetId(coursePeerSchedules[0]?.id || '')
    setTransferReason('')
    setTransferNotify(true)
    setTransferError(null)
  }

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transferStudent) return
    const uid = transferStudent.userId || transferStudent.id || ''
    if (!uid || !transferTargetId) {
      setTransferError('Vui lòng chọn lớp đích cùng khóa học.')
      return
    }
    setTransferring(true)
    setTransferError(null)
    try {
      const res = await apiFetch<TransferStudentResponse>(
        '/api/admin/schedules/transfer-student',
        {
          method: 'POST',
          body: {
            userId: uid,
            courseId: current.courseId,
            fromScheduleId: current.id,
            toScheduleId: transferTargetId,
            reason: transferReason.trim() || undefined,
            notifyEmail: transferNotify,
          },
        }
      )
      const targetClass = coursePeerSchedules.find((s) => s.id === transferTargetId)
      setTransferStudent(null)
      setDrawerToast({
        tone: 'success',
        text: `Đã chuyển học viên ${transferStudent.name} sang lớp ${
          targetClass?.code || targetClass?.name || 'mới'
        }.${res.emailSummary ? ` (${formatEmailSummaryText(res.emailSummary)})` : ''}`,
      })
      invalidateAllScheduleCaches()
      await Promise.all([
        loadStudents(current.id),
        loadSameCourseSchedules(current.courseId, current.id),
      ])
      onMutated()
    } catch (err) {
      setTransferError(
        err instanceof Error ? err.message : 'Không thể chuyển lớp cho học viên. Vui lòng thử lại.'
      )
    } finally {
      setTransferring(false)
    }
  }

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    setAsgFormError(null)
    if (!asgTitle.trim()) {
      setAsgFormError('Vui lòng nhập tiêu đề bài tập.')
      return
    }
    if (!asgDueDate) {
      setAsgFormError('Vui lòng chọn ngày hạn nộp.')
      return
    }
    if (asgAttachmentUrl.trim() && !/^https?:\/\//i.test(asgAttachmentUrl.trim())) {
      setAsgFormError('Link tài liệu phải bắt đầu bằng http:// hoặc https://.')
      return
    }

    setAsgSaving(true)
    try {
      await apiFetch(`/api/admin/schedules/${encodeURIComponent(current.id)}/assignments`, {
        method: 'POST',
        body: {
          title: asgTitle.trim(),
          description: asgDescription.trim(),
          attachmentUrl: asgAttachmentUrl.trim(),
          dueAt: buildVnIsoDateTime(asgDueDate, asgDueTime),
          sessionId: asgSessionId || undefined,
          allowLate: asgAllowLate,
          isPublished: true,
        },
      })
      setShowCreateAssignment(false)
      setAsgTitle('')
      setAsgDescription('')
      setAsgAttachmentUrl('')
      setAsgSessionId('')
      setDrawerToast({
        tone: 'success',
        text: `Đã giao bài tập cho lớp ${current.code || current.name}.`,
      })
      invalidateAllScheduleCaches()
      await loadAssignments(current.id)
      onMutated()
    } catch (err) {
      setAsgFormError(
        err instanceof Error ? err.message : 'Không thể giao bài tập. Vui lòng thử lại.'
      )
    } finally {
      setAsgSaving(false)
    }
  }

  const startEditDueDate = (asg: ClassAssignmentItem) => {
    setEditingDueId(asg.id)
    setEditDueDate(toVnDateInput(asg.dueAt) || getTodayVnIso())
    setEditDueTime(toVnTimeInput(asg.dueAt) || '23:59')
  }

  const handleUpdateDueDate = async (asg: ClassAssignmentItem) => {
    if (!editDueDate) return
    setUpdatingDueId(asg.id)
    setDrawerToast(null)
    try {
      await apiFetch(`/api/admin/assignments/${encodeURIComponent(asg.id)}`, {
        method: 'PUT',
        body: {
          title: asg.title,
          description: asg.description || '',
          attachmentUrl: asg.attachmentUrl || '',
          dueAt: buildVnIsoDateTime(editDueDate, editDueTime),
          allowLate: asg.allowLate ?? true,
          isPublished: asg.isPublished ?? true,
        },
      })
      setEditingDueId(null)
      setDrawerToast({
        tone: 'success',
        text: `Đã cập nhật hạn nộp mới cho bài "${asg.title}".`,
      })
      invalidateAllScheduleCaches()
      await loadAssignments(current.id)
      if (viewingAssignment?.id === asg.id) {
        void loadSubmissions(asg)
      }
    } catch (err) {
      setDrawerToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật hạn nộp bài tập.',
      })
    } finally {
      setUpdatingDueId(null)
    }
  }

  const handleDeleteAssignment = async (asg: ClassAssignmentItem) => {
    setDeletingAsgId(asg.id)
    setDrawerToast(null)
    try {
      await apiFetch(`/api/admin/assignments/${encodeURIComponent(asg.id)}`, {
        method: 'DELETE',
      })
      setDrawerToast({
        tone: 'success',
        text: `Đã xóa bài tập "${asg.title}".`,
      })
      if (viewingAssignment?.id === asg.id) {
        setViewingAssignment(null)
        setSubmissionsData(null)
      }
      invalidateAllScheduleCaches()
      await loadAssignments(current.id)
    } catch (err) {
      setDrawerToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xóa bài tập.',
      })
    } finally {
      setDeletingAsgId(null)
    }
  }

  const loadSubmissions = async (asg: ClassAssignmentItem) => {
    setViewingAssignment(asg)
    setSubmissionsLoading(true)
    setSubmissionsError(null)
    try {
      const data = await apiFetch<AssignmentSubmissionsResponse>(
        `/api/admin/assignments/${encodeURIComponent(asg.id)}/submissions`
      )
      setSubmissionsData(data)
    } catch (err) {
      setSubmissionsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách nộp bài của lớp.'
      )
    } finally {
      setSubmissionsLoading(false)
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết lớp ${current.code || current.name}`}
      >
        <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
        <div className="relative z-10 flex h-full w-full max-w-3xl flex-col border-l border-outline-variant bg-surface shadow-2xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-[#146B34]/30 dark:border-emerald-500/40 bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-xs font-bold text-[#146B34] dark:text-emerald-300">
                  {current.code || 'LHP'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stateMeta.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${stateMeta.dotClass}`} />
                  {stateMeta.label}
                </span>
                {current.isOverduePublish && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    <span className="material-symbols-outlined text-[13px]">notification_important</span>
                    Quá hạn công bố lịch
                  </span>
                )}
                {current.status !== 'OPEN' && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-on-surface truncate">
                {current.name}
              </h2>
              <p className="text-xs text-on-surface-variant truncate">
                {current.course?.title || 'Khóa học'} · Đợt {current.semester || '—'} · GV:{' '}
                {current.effectiveInstructor ||
                  current.instructorName ||
                  current.course?.instructor ||
                  '—'}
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

          {/* Summary Strip */}
          <div className="border-b border-outline-variant bg-surface-container/35 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-on-surface-variant">
              <span>
                Khai giảng:{' '}
                <strong className="text-on-surface tabular-nums">
                  {formatDateVi(current.startDate)}
                </strong>
              </span>
              <span>
                Khung giờ:{' '}
                <strong className="text-on-surface">
                  {current.days ? `${current.days} · ` : ''}
                  {current.time || 'Chưa lập lịch'}
                </strong>
              </span>
              <span>
                Sĩ số:{' '}
                <strong className="text-on-surface tabular-nums">
                  {current.enrolledCount}/{current.maxStudents}
                </strong>
              </span>
              {current.meetLink && (
                <a
                  href={current.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#146B34] dark:text-emerald-300 hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">videocam</span>
                  Phòng Meet
                </a>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(current)}
                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[15px]">edit</span>
                Sửa lớp
              </button>
              {!current.isPublished && (
                <button
                  type="button"
                  onClick={() => onPublishSingle(current)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">publish</span>
                  Công bố lịch
                </button>
              )}
            </div>
          </div>

          {/* EXACTLY 3 TABS: Lịch học | Học viên | Bài tập */}
          <div className="flex items-center gap-1 border-b border-outline-variant px-5 pt-1.5 bg-surface">
            {(
              [
                {
                  id: 'schedule',
                  label: 'Lịch học',
                  icon: 'calendar_month',
                  count: sessions.length || current.sessionCount || 0,
                },
                {
                  id: 'students',
                  label: 'Học viên',
                  icon: 'groups',
                  count: students.length || current.enrolledCount || 0,
                },
                {
                  id: 'assignments',
                  label: 'Bài tập',
                  icon: 'assignment',
                  count: assignments.length,
                },
              ] as { id: DrawerTab; label: string; icon: string; count: number }[]
            ).map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-colors ${
                    active
                      ? 'border-[#146B34] text-[#146B34] dark:border-emerald-400 dark:text-emerald-300'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-[#E6F5F0] text-[#146B34] dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {drawerToast && (
              <div
                className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  drawerToast.tone === 'success'
                    ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                <span>{drawerToast.text}</span>
                <button
                  type="button"
                  onClick={() => setDrawerToast(null)}
                  className="shrink-0 opacity-70 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
            )}

            {/* ==================== TAB 1: LỊCH HỌC ==================== */}
            {activeTab === 'schedule' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#BBE4D5] dark:border-emerald-800/40 bg-[#E6F5F0]/55 dark:bg-emerald-950/20 p-4">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-[#146B34] dark:text-emerald-300">
                      Lộ trình buổi học cả khóa
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      {sessions.length > 0
                        ? `Hiện có ${sessions.length} buổi học từ ${formatDateVi(
                            sessions[0]?.sessionDate
                          )} đến ${formatDateVi(sessions[sessions.length - 1]?.sessionDate)}.`
                        : 'Lớp chưa được lập lịch cả khóa. Bấm "Lập lịch cả khóa" để sinh đủ Buổi 1..Buổi N.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlanModalOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white transition-colors shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]">event_repeat</span>
                    Lập lịch cả khóa
                  </button>
                </div>

                {sessionsLoading ? (
                  <div className="space-y-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="h-14 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : sessionsError ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-5 text-center space-y-2">
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {sessionsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadSessions(current)}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      Thử lại
                    </button>
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center space-y-2">
                    <span className="material-symbols-outlined text-4xl text-on-surface-variant/60">
                      calendar_add_on
                    </span>
                    <p className="text-sm font-bold text-on-surface">Chưa có buổi học nào</p>
                    <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                      Thiết lập ngày khai giảng, các thứ học, ngày nghỉ bỏ qua và tổng số buổi để tạo toàn bộ lịch học cho lớp {current.code}.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPlanModalOpen(true)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white"
                    >
                      <span className="material-symbols-outlined text-[16px]">event_repeat</span>
                      Lập lịch cả khóa ngay
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface">
                    {sessions.map((sess, idx) => {
                      const timeText =
                        sess.startTime && sess.endTime
                          ? `${sess.startTime} – ${sess.endTime}`
                          : sess.time || '—'
                      const weekday = sess.sessionDate
                        ? getWeekdayViFromIso(sess.sessionDate)
                        : sess.weekday || ''
                      return (
                        <div
                          key={sess.id || `${sess.sessionDate}-${idx}`}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-surface-container/30"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="rounded-lg bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 py-1 text-[11px] font-bold text-[#146B34] dark:text-emerald-300 tabular-nums shrink-0">
                              Buổi {sess.sessionNumber || idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold text-on-surface break-words">
                                {sess.title || `Buổi ${idx + 1}`}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant tabular-nums">
                                <span>
                                  {weekday ? `${weekday}, ` : ''}
                                  {formatDateVi(sess.sessionDate)}
                                </span>
                                <span>·</span>
                                <span className="font-semibold text-[#2B71CC] dark:text-[#7DB1F5]">
                                  {timeText}
                                </span>
                                {sess.isCustomEdited && (
                                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold">
                                    Chỉnh tay
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {sess.meetLink && (
                            <a
                              href={sess.meetLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-[11px] font-semibold text-[#146B34] dark:text-emerald-300 hover:bg-surface-container shrink-0 self-start sm:self-center"
                            >
                              <span className="material-symbols-outlined text-[14px]">videocam</span>
                              Meet
                            </a>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB 2: HỌC VIÊN ==================== */}
            {activeTab === 'students' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">
                      Danh sách học viên trong lớp ({students.length}/{current.maxStudents})
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Hỗ trợ chuyển học viên sang lớp khác cùng khóa và cập nhật tự động sĩ số 2 lớp.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddStudents((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      showAddStudents
                        ? 'border border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                        : 'bg-[#146B34] hover:bg-[#0F5428] text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {showAddStudents ? 'close' : 'person_add'}
                    </span>
                    {showAddStudents
                      ? 'Đóng thêm học viên'
                      : `Thêm học viên (${availableStudents.length})`}
                  </button>
                </div>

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

                {/* Collapsible Add Students Box */}
                {showAddStudents && (
                  <div className="rounded-xl border border-[#BBE4D5] dark:border-emerald-800/40 bg-[#E6F5F0]/35 dark:bg-emerald-950/15 p-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <span className="material-symbols-outlined text-[17px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                          search
                        </span>
                        <input
                          type="search"
                          value={searchAdd}
                          onChange={(e) => setSearchAdd(e.target.value)}
                          placeholder="Tìm theo tên, mã học viên (HV-xxxx), email..."
                          className="w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 py-2 text-xs text-on-surface focus:border-[#146B34]"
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
                      <p className="text-xs text-on-surface-variant text-center py-4">
                        Không còn học viên nào đủ điều kiện thêm vào lớp này.
                      </p>
                    ) : (
                      <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface max-h-56 overflow-y-auto">
                        {filteredAvailable.map((st) => {
                          const uid = st.userId || st.id || ''
                          const checked = selectedIds.has(uid)
                          return (
                            <label
                              key={uid || st.email}
                              className={`flex items-center gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[#E6F5F0]/60 dark:bg-emerald-950/30'
                                  : 'hover:bg-surface-container/40'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSelect(uid)}
                                className="rounded border-outline-variant text-[#146B34] focus:ring-[#146B34]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {st.studentCode && (
                                    <span className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-surface">
                                      {st.studentCode}
                                    </span>
                                  )}
                                  <span className="text-xs sm:text-sm font-semibold text-on-surface truncate">
                                    {st.name}
                                  </span>
                                </div>
                                <div className="text-[11px] text-on-surface-variant truncate">
                                  {st.email}
                                  {st.phone ? ` · ${st.phone}` : ''}
                                </div>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyEmail}
                          onChange={(e) => setNotifyEmail(e.target.checked)}
                          className="rounded border-outline-variant text-[#146B34]"
                        />
                        Gửi email thông báo cho học viên mới xếp
                      </label>
                      <button
                        type="button"
                        disabled={selectedIds.size === 0 || assigning}
                        onClick={handleAssignStudents}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {assigning ? 'Đang xếp...' : `Xếp vào lớp (${selectedIds.size})`}
                      </button>
                    </div>
                  </div>
                )}

                {studentsLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-14 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : studentsError ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-5 text-center space-y-2">
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {studentsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadStudents(current.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      Thử lại
                    </button>
                  </div>
                ) : students.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center space-y-2">
                    <span className="material-symbols-outlined text-3xl text-on-surface-variant">
                      group_add
                    </span>
                    <p className="text-sm font-semibold text-on-surface">
                      Lớp học phần chưa có học viên
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Bấm &ldquo;Thêm học viên&rdquo; ở trên hoặc dùng tab Xếp học viên để kéo thả học viên vào lớp.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface">
                    {students.map((st) => {
                      const uid = st.userId || st.id || ''
                      return (
                        <div
                          key={uid || st.email}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                                {st.studentCode || 'HV-—'}
                              </span>
                              <span className="text-sm font-semibold text-on-surface truncate">
                                {st.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-on-surface-variant truncate">
                              {st.email}
                              {st.phone ? ` · ${st.phone}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openTransferModal(st)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#146B34]/30 dark:border-emerald-500/40 bg-[#E6F5F0] dark:bg-emerald-950/40 px-2.5 py-1.5 text-xs font-semibold text-[#146B34] dark:text-emerald-300 hover:bg-[#d5efe6] dark:hover:bg-emerald-950/60"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                swap_horiz
                              </span>
                              Chuyển lớp
                            </button>
                            <button
                              type="button"
                              disabled={removingId === uid}
                              onClick={() => handleRemoveStudent(uid, st.name)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                person_remove
                              </span>
                              {removingId === uid ? 'Đang gỡ...' : 'Gỡ'}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB 3: BÀI TẬP ==================== */}
            {activeTab === 'assignments' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">
                      Bài tập của lớp {current.code || current.name}
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Bài tập giao tại đây chỉ hiển thị cho học viên thuộc đúng mã lớp{' '}
                      <strong>{current.code || current.name}</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateAssignment((prev) => !prev)
                      setAsgFormError(null)
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      showCreateAssignment
                        ? 'border border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                        : 'bg-[#146B34] hover:bg-[#0F5428] text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {showCreateAssignment ? 'close' : 'assignment_add'}
                    </span>
                    {showCreateAssignment ? 'Đóng form giao bài' : 'Giao bài'}
                  </button>
                </div>

                {/* Create Assignment Form */}
                {showCreateAssignment && (
                  <form
                    onSubmit={handleCreateAssignment}
                    className="rounded-2xl border border-[#BBE4D5] dark:border-emerald-800/40 bg-[#E6F5F0]/35 dark:bg-emerald-950/15 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#146B34]/25 bg-white dark:bg-[#111822] px-3 py-2 text-xs">
                      <span className="font-semibold text-on-surface-variant">
                        Mã lớp nhận bài (tự động khóa đúng lớp hiện tại):
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#146B34] dark:text-emerald-300">
                        <span className="size-1.5 rounded-full bg-[#099F69]" />
                        {current.code || current.name} · {current.course?.title || ''}
                      </span>
                    </div>

                    {asgFormError && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                        {asgFormError}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Tiêu đề bài tập <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={asgTitle}
                        onChange={(e) => setAsgTitle(e.target.value)}
                        placeholder="VD: Thực hành thiết lập chiến dịch chuyển đổi Buổi 3"
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Yêu cầu chi tiết
                      </label>
                      <textarea
                        rows={3}
                        value={asgDescription}
                        onChange={(e) => setAsgDescription(e.target.value)}
                        placeholder="Mô tả yêu cầu bài làm, tiêu chí chấm điểm và cách nộp..."
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                          Link tài liệu / Đề bài (tùy chọn)
                        </label>
                        <input
                          type="url"
                          value={asgAttachmentUrl}
                          onChange={(e) => setAsgAttachmentUrl(e.target.value)}
                          placeholder="https://drive.google.com/..."
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-[#146B34]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                          Gắn với buổi học (tùy chọn)
                        </label>
                        <select
                          value={asgSessionId}
                          onChange={(e) => setAsgSessionId(e.target.value)}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-[#146B34]"
                        >
                          <option value="">-- Không gắn buổi cụ thể --</option>
                          {sessions.map((s, idx) =>
                            s.id ? (
                              <option key={s.id} value={s.id}>
                                Buổi {s.sessionNumber || idx + 1} ({formatDateVi(s.sessionDate)}) —{' '}
                                {s.title}
                              </option>
                            ) : null
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                          Ngày hạn nộp <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={asgDueDate}
                          onChange={(e) => setAsgDueDate(e.target.value)}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface focus:border-[#146B34]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                          Giờ hạn nộp (Giờ VN)
                        </label>
                        <input
                          type="time"
                          value={asgDueTime}
                          onChange={(e) => setAsgDueTime(e.target.value)}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface focus:border-[#146B34]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={asgAllowLate}
                          onChange={(e) => setAsgAllowLate(e.target.checked)}
                          className="rounded border-outline-variant text-[#146B34]"
                        />
                        Cho phép học viên nộp muộn (gắn nhãn Nộp muộn)
                      </label>
                      <button
                        type="submit"
                        disabled={asgSaving}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[16px]">send</span>
                        {asgSaving
                          ? 'Đang công bố bài...'
                          : `Công bố cho lớp ${current.code || current.name}`}
                      </button>
                    </div>
                  </form>
                )}

                {/* Viewing Submissions Sub-view */}
                {viewingAssignment && (
                  <div className="rounded-2xl border border-[#BFDCFB] dark:border-[#244E86] bg-[#F7FBFF] dark:bg-[#111D2E] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#2B71CC] dark:text-[#7DB1F5]">
                          Danh sách nộp bài · Lớp {current.code || current.name}
                        </span>
                        <h4 className="text-sm font-bold text-on-surface mt-0.5">
                          {viewingAssignment.title}
                        </h4>
                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                          Hạn nộp: {formatDateTimeVi(viewingAssignment.dueAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setViewingAssignment(null)
                          setSubmissionsData(null)
                        }}
                        className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs font-semibold text-on-surface hover:bg-surface-container"
                      >
                        Đóng
                      </button>
                    </div>

                    {submissionsLoading ? (
                      <div className="space-y-2">
                        {[1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className="h-12 rounded-xl bg-surface-container/60 animate-pulse"
                          />
                        ))}
                      </div>
                    ) : submissionsError ? (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800">
                        {submissionsError}
                      </div>
                    ) : (submissionsData?.submissions?.length ?? 0) === 0 ? (
                      <p className="text-xs text-on-surface-variant py-3 text-center">
                        Lớp chưa có học viên hoặc chưa có dữ liệu nộp bài.
                      </p>
                    ) : (
                      <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface">
                        {submissionsData!.submissions.map((row) => {
                          const stMeta = getAssignmentStatusMeta(row.status)
                          const submittedAt = row.submittedAt || row.submission?.submittedAt
                          const contentText = row.contentText || row.submission?.contentText
                          const submissionUrl = row.submissionUrl || row.submission?.submissionUrl
                          return (
                            <div key={row.userId} className="px-3.5 py-2.5 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-surface">
                                    {row.studentCode || 'HV-—'}
                                  </span>
                                  <span className="text-xs font-bold text-on-surface">
                                    {row.name || row.studentName || 'Học viên'}
                                  </span>
                                  <span className="text-[11px] text-on-surface-variant">
                                    {row.email || row.studentEmail || ''}
                                  </span>
                                </div>
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${stMeta.badgeClass}`}
                                >
                                  {stMeta.label}
                                </span>
                              </div>
                              {submittedAt && (
                                <div className="text-[11px] text-on-surface-variant tabular-nums">
                                  Nộp lúc: {formatDateTimeVi(submittedAt)}
                                </div>
                              )}
                              {contentText && (
                                <p className="rounded-lg bg-surface-container/50 px-2.5 py-1.5 text-xs text-on-surface whitespace-pre-wrap break-words">
                                  {contentText}
                                </p>
                              )}
                              {submissionUrl && (
                                <a
                                  href={submissionUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#3385F0] hover:underline break-all"
                                >
                                  <span className="material-symbols-outlined text-[14px]">link</span>
                                  {submissionUrl}
                                </a>
                              )}
                              {submittedAt && viewingAssignment && (
                                <SubmissionGradeEditor key={`${viewingAssignment.id}:${row.userId}`}
                                  assignmentId={viewingAssignment.id} userId={row.userId}
                                  initialGrade={row.grade} initialFeedback={row.feedback}
                                  onSaved={() => loadSubmissions(viewingAssignment)} />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Assignments List */}
                {assignmentsLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-20 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : assignmentsError ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-5 text-center space-y-2">
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {assignmentsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadAssignments(current.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      Thử lại
                    </button>
                  </div>
                ) : assignments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center space-y-2">
                    <span className="material-symbols-outlined text-4xl text-on-surface-variant/60">
                      assignment
                    </span>
                    <p className="text-sm font-bold text-on-surface">Chưa có bài tập nào</p>
                    <p className="text-xs text-on-surface-variant">
                      Bấm <strong>Giao bài</strong> để tạo bài tập mới riêng cho lớp{' '}
                      {current.code || current.name}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {assignments.map((asg) => {
                      const submittedCount = asg.submittedCount ?? asg.submissionCount ?? 0
                      const totalCount =
                        asg.totalStudents ?? asg.studentCount ?? students.length ?? current.enrolledCount
                      const isEditingDue = editingDueId === asg.id
                      return (
                        <div
                          key={asg.id}
                          className="rounded-xl border border-outline-variant bg-surface p-4 space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-[#E6F5F0] dark:bg-emerald-950/50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                                  {current.code || 'LHP'}
                                </span>
                                {asg.sessionNumber && (
                                  <span className="rounded bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                                    Buổi {asg.sessionNumber}
                                  </span>
                                )}
                                <h4 className="text-sm font-bold text-on-surface break-words">
                                  {asg.title}
                                </h4>
                              </div>
                              {asg.description && (
                                <p className="text-xs text-on-surface-variant line-clamp-2">
                                  {asg.description}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant tabular-nums">
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                                  <span className="material-symbols-outlined text-[14px]">
                                    schedule
                                  </span>
                                  Hạn nộp: {formatDateTimeVi(asg.dueAt)}
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-[#146B34] dark:text-emerald-300">
                                  <span className="material-symbols-outlined text-[14px]">
                                    fact_check
                                  </span>
                                  Đã nộp: {submittedCount}/{totalCount}
                                </span>
                                {asg.attachmentUrl && (
                                  <a
                                    href={asg.attachmentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-[#3385F0] hover:underline"
                                  >
                                    <span className="material-symbols-outlined text-[14px]">
                                      attach_file
                                    </span>
                                    Tài liệu
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void loadSubmissions(asg)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#EAF3FD] dark:bg-[#143560] px-2.5 py-1.5 text-xs font-semibold text-[#2B71CC] dark:text-[#7DB1F5] hover:brightness-95"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  visibility
                                </span>
                                Danh sách nộp
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  isEditingDue ? setEditingDueId(null) : startEditDueDate(asg)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  edit_calendar
                                </span>
                                Sửa hạn
                              </button>
                              <button
                                type="button"
                                disabled={deletingAsgId === asg.id}
                                onClick={() => void handleDeleteAssignment(asg)}
                                title="Xóa bài tập"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  delete
                                </span>
                              </button>
                            </div>
                          </div>

                          {/* Inline Deadline Editor */}
                          {isEditingDue && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-outline-variant bg-surface-container/40 p-2.5 text-xs">
                              <span className="font-semibold text-on-surface">Hạn nộp mới:</span>
                              <input
                                type="date"
                                value={editDueDate}
                                onChange={(e) => setEditDueDate(e.target.value)}
                                className="rounded-lg border border-outline-variant bg-surface px-2 py-1 text-xs tabular-nums"
                              />
                              <input
                                type="time"
                                value={editDueTime}
                                onChange={(e) => setEditDueTime(e.target.value)}
                                className="rounded-lg border border-outline-variant bg-surface px-2 py-1 text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                disabled={updatingDueId === asg.id}
                                onClick={() => void handleUpdateDueDate(asg)}
                                className="rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                              >
                                {updatingDueId === asg.id ? 'Đang lưu...' : 'Lưu hạn nộp'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDueId(null)}
                                className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs font-semibold"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transfer Student Modal */}
      {transferStudent && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Chuyển lớp học viên"
        >
          <div
            className="fixed inset-0"
            onClick={() => !transferring && setTransferStudent(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleTransferSubmit}
            className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-on-surface">Chuyển lớp học viên</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {transferStudent.studentCode ? `[${transferStudent.studentCode}] ` : ''}
                  <strong>{transferStudent.name}</strong> · Từ lớp{' '}
                  <strong>{current.code || current.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferStudent(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {transferError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-800 dark:text-rose-200">
                {transferError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Chọn lớp đích (cùng khóa {current.course?.title || ''})
              </label>
              {coursePeerSchedules.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  Khóa học này chưa có lớp học phần nào khác đang mở để chuyển sang.
                </div>
              ) : (
                <select
                  value={transferTargetId}
                  onChange={(e) => setTransferTargetId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs text-on-surface focus:border-[#146B34]"
                >
                  <option value="">-- Chọn mã lớp muốn chuyển tới --</option>
                  {coursePeerSchedules.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.code ? `[${sc.code}] ` : ''}
                      {sc.name} ({sc.days || 'Chưa lập lịch'} · {sc.time || '—'}) —{' '}
                      {sc.enrolledCount}/{sc.maxStudents} HV
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Lý do chuyển lớp (tùy chọn)
              </label>
              <input
                type="text"
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="VD: Học viên đổi lịch làm việc sang buổi tối"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-[#146B34]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={transferNotify}
                onChange={(e) => setTransferNotify(e.target.checked)}
                className="rounded border-outline-variant text-[#146B34]"
              />
              Gửi email thông báo lịch lớp mới cho học viên
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                disabled={transferring}
                onClick={() => setTransferStudent(null)}
                className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={transferring || !transferTargetId || coursePeerSchedules.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {transferring ? 'Đang chuyển...' : 'Xác nhận chuyển lớp'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Course Plan Modal */}
      <FullCoursePlanModal
        open={planModalOpen}
        schedule={current}
        onClose={() => setPlanModalOpen(false)}
        onSaved={(res, msg) => {
          if (res.schedule) {
            setDetailSchedule((prev) => ({ ...(prev || {}), ...res.schedule! }))
          }
          if (Array.isArray(res.sessions)) {
            setSessions(res.sessions)
          } else {
            void loadSessions(current)
          }
          setDrawerToast({ tone: 'success', text: msg })
          onMutated()
        }}
      />
    </>
  )
}
