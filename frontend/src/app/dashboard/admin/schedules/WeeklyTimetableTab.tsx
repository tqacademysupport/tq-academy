'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { invalidateClientCache } from '@/lib/clientCache'
import { readQuery, writeQuery } from '@/lib/urlQuery'
import type {
  AdminScheduleItem,
  OverrideType,
  ScheduleStudent,
  TimetableResponse,
  TimetableSession,
} from './types'
import {
  TIME_PRESETS,
  TIME_SLOTS_15M,
  formatDateVi,
  getChangeBadgeStyle,
  getCurrentWeekStartIso,
  getTodayIsoLocal,
  parseTimeRange,
  shiftWeekStartIso,
} from './types'

const MySwal = withReactContent(Swal)

type OverrideActionMode = 'same_day' | 'move_date' | 'makeup' | 'cancel'

interface WeeklyTimetableTabProps {
  semesterFilter: string
  courseFilter: string
  scheduleFilter: string
  allSchedules: AdminScheduleItem[]
  refreshKey: number
  onDataMutated: () => Promise<void> | void
  onOpenStudentsForSchedule: (scheduleId: string) => void
}

function invalidateTimetableCaches() {
  invalidateClientCache('/api/academic/students')
  invalidateClientCache('/api/academic/my-schedule')
  invalidateClientCache('/api/academic/my-timetable')
  invalidateClientCache('/api/courses')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tq_local_sync'))
  }
}

export default function WeeklyTimetableTab({
  semesterFilter,
  courseFilter,
  scheduleFilter,
  allSchedules,
  refreshKey,
  onDataMutated,
  onOpenStudentsForSchedule,
}: WeeklyTimetableTabProps) {
  const [weekStart, setWeekStart] = useState<string>(() => {
    const fromUrl = readQuery('week')
    return fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : getCurrentWeekStartIso()
  })

  useEffect(() => {
    writeQuery({ week: weekStart === getCurrentWeekStartIso() ? null : weekStart })
  }, [weekStart])
  const [timetable, setTimetable] = useState<TimetableResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Session detail modal state
  const [activeSession, setActiveSession] = useState<TimetableSession | null>(null)
  const [sessionStudents, setSessionStudents] = useState<ScheduleStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError, setStudentsError] = useState<string | null>(null)

  // Override form state inside session detail modal
  const [overrideMode, setOverrideMode] = useState<OverrideActionMode>('same_day')
  const [overrideDate, setOverrideDate] = useState('')
  const [overrideTime, setOverrideTime] = useState('')
  const [overrideRoom, setOverrideRoom] = useState('')
  const [overrideMeetLink, setOverrideMeetLink] = useState('')
  const [overrideNote, setOverrideNote] = useState('')
  const [overrideNotifyEmail, setOverrideNotifyEmail] = useState(true)
  const [isSavingOverride, setIsSavingOverride] = useState(false)
  const [isRestoringOverride, setIsRestoringOverride] = useState(false)
  const [overrideFeedback, setOverrideFeedback] = useState<{
    tone: 'success' | 'warning' | 'error'
    text: string
  } | null>(null)

  // Standalone Makeup modal state (+ Xếp buổi học bù)
  const [makeupModalOpen, setMakeupModalOpen] = useState(false)
  const [makeupScheduleId, setMakeupScheduleId] = useState('')
  const [makeupDate, setMakeupDate] = useState(() => getTodayIsoLocal())
  const [makeupTime, setMakeupTime] = useState('19:30 - 21:30')
  const [makeupRoom, setMakeupRoom] = useState('')
  const [makeupMeetLink, setMakeupMeetLink] = useState('')
  const [makeupNote, setMakeupNote] = useState('')
  const [makeupNotifyEmail, setMakeupNotifyEmail] = useState(true)
  const [isSavingMakeup, setIsSavingMakeup] = useState(false)
  const [makeupError, setMakeupError] = useState<string | null>(null)

  const todayIso = useMemo(() => getTodayIsoLocal(), [])

  const activeNonCancelledSchedules = useMemo(
    () => allSchedules.filter((s) => s.status !== 'CANCELLED'),
    [allSchedules]
  )

  const loadTimetable = useCallback(async () => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (weekStart) params.set('weekStart', weekStart)
      if (semesterFilter && semesterFilter !== 'ALL') params.set('semester', semesterFilter)
      if (courseFilter && courseFilter !== 'ALL') params.set('courseId', courseFilter)
      if (scheduleFilter && scheduleFilter !== 'ALL') params.set('scheduleId', scheduleFilter)

      const res = await fetch(`/api/admin/schedules/timetable?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể tải thời khóa biểu tuần.')
      }
      setTimetable(data as TimetableResponse)
    } catch (err: any) {
      console.error('Load admin timetable error:', err)
      setError(err?.message || 'Không thể tải thời khóa biểu tuần.')
    } finally {
      setLoading(false)
    }
  }, [weekStart, semesterFilter, courseFilter, scheduleFilter])

  useEffect(() => {
    void loadTimetable()
  }, [loadTimetable, refreshKey])

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, TimetableSession[]>()
    for (const day of timetable?.days || []) {
      map.set(day.date, [])
    }
    for (const session of timetable?.sessions || []) {
      const list = map.get(session.date) || []
      list.push(session)
      map.set(session.date, list)
    }
    return map
  }, [timetable])

  const loadSessionStudents = useCallback(async (scheduleId: string) => {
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
        throw new Error(data?.error || 'Không thể tải danh sách học viên của lớp.')
      }
      setSessionStudents(Array.isArray(data.students) ? data.students : [])
    } catch (err: any) {
      setStudentsError(err?.message || 'Không thể tải danh sách học viên.')
    } finally {
      setStudentsLoading(false)
    }
  }, [])

  const openSessionDetail = (session: TimetableSession) => {
    setActiveSession(session)
    setSessionStudents([])
    setOverrideFeedback(null)

    if (session.changeType === 'CANCELLED') {
      setOverrideMode('cancel')
    } else if (session.changeType === 'MAKEUP') {
      setOverrideMode('makeup')
    } else if (session.originalDate && session.originalDate !== session.date) {
      setOverrideMode('move_date')
    } else {
      setOverrideMode('same_day')
    }

    setOverrideDate(session.date)
    setOverrideTime(session.time || '')
    setOverrideRoom(session.room || '')
    setOverrideMeetLink(session.meetLink || '')
    setOverrideNote(session.changeNote || '')
    setOverrideNotifyEmail(Boolean(session.isPublished))
    void loadSessionStudents(session.scheduleId)
  }

  const parsedOverrideTime = useMemo(() => parseTimeRange(overrideTime), [overrideTime])
  const parsedMakeupTime = useMemo(() => parseTimeRange(makeupTime), [makeupTime])

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession) return
    const token = localStorage.getItem('tq_token')
    if (!token) return

    setOverrideFeedback(null)

    if (overrideMode === 'move_date' && !overrideDate) {
      setOverrideFeedback({ tone: 'error', text: 'Vui lòng chọn ngày học mới khi dời buổi.' })
      return
    }
    if (overrideMode === 'makeup' && !overrideDate) {
      setOverrideFeedback({ tone: 'error', text: 'Vui lòng chọn ngày cho buổi học bù.' })
      return
    }
    if (overrideMode !== 'cancel' && !overrideTime.trim()) {
      setOverrideFeedback({ tone: 'error', text: 'Vui lòng nhập khung giờ buổi học.' })
      return
    }
    if (overrideMeetLink.trim() && !/^https?:\/\//i.test(overrideMeetLink.trim())) {
      setOverrideFeedback({
        tone: 'error',
        text: 'Link phòng học phải bắt đầu bằng http:// hoặc https://.',
      })
      return
    }

    let type: OverrideType = 'RESCHEDULED'
    let sessionDate = activeSession.date
    let originalDate: string | undefined = activeSession.originalDate || activeSession.date

    if (overrideMode === 'same_day') {
      type = 'RESCHEDULED'
      sessionDate = activeSession.date
      originalDate = activeSession.originalDate || activeSession.date
    } else if (overrideMode === 'move_date') {
      type = 'RESCHEDULED'
      sessionDate = overrideDate
      originalDate = activeSession.originalDate || activeSession.date
    } else if (overrideMode === 'makeup') {
      type = 'MAKEUP'
      sessionDate = overrideDate
      originalDate = undefined
    } else if (overrideMode === 'cancel') {
      type = 'CANCELLED'
      sessionDate = activeSession.originalDate || activeSession.date
      originalDate = activeSession.originalDate || activeSession.date
    }

    setIsSavingOverride(true)
    try {
      const res = await fetch(`/api/admin/schedules/${activeSession.scheduleId}/overrides`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type,
          originalDate,
          sessionDate,
          time: overrideTime.trim() || activeSession.time,
          room: overrideRoom.trim(),
          meetLink: overrideMeetLink.trim(),
          note: overrideNote.trim(),
          notifyEmail: overrideNotifyEmail,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể lưu điều chỉnh buổi học.')
      }

      invalidateTimetableCaches()
      await Promise.all([loadTimetable(), onDataMutated()])

      const sum = data.emailSummary as { total?: number; sent?: number; reason?: string } | null
      let emailMsg = ''
      let tone: 'success' | 'warning' = 'success'
      if (!activeSession.isPublished) {
        emailMsg = ' (Lớp đang ở Bản nháp nên chưa gửi email tự động cho học viên.)'
      } else if (!overrideNotifyEmail) {
        emailMsg = ' (Đã tắt gửi email thông báo theo lựa chọn.)'
      } else if (sum && Number(sum.total) > 0) {
        if (Number(sum.sent) > 0) {
          emailMsg = ` Đã gửi email báo đổi lịch tới ${sum.sent}/${sum.total} học viên của lớp.`
        } else {
          tone = 'warning'
          emailMsg = sum.reason
            ? ` (${sum.reason})`
            : ` Đã lưu thay đổi nhưng chưa gửi được email tới ${sum.total} học viên.`
        }
      } else {
        emailMsg = ' Lớp chưa có học viên để gửi email.'
      }

      setOverrideFeedback({
        tone,
        text: `Đã lưu điều chỉnh (${data.changeLabel || 'Cập nhật buổi học'}).${emailMsg}`,
      })

      // Update active session preview cleanly
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              date: sessionDate,
              time: overrideTime.trim() || prev.time,
              room: overrideRoom.trim() || prev.room,
              meetLink: overrideMeetLink.trim() || prev.meetLink,
              isCancelled: type === 'CANCELLED',
              overrideId: data.override?.id || prev.overrideId,
              changeType: type,
              changeLabel: data.changeLabel || prev.changeLabel,
              changeNote: overrideNote.trim(),
              originalDate: originalDate || null,
            }
          : null
      )
    } catch (err: any) {
      setOverrideFeedback({
        tone: 'error',
        text: err?.message || 'Lỗi kết nối khi lưu điều chỉnh buổi học.',
      })
    } finally {
      setIsSavingOverride(false)
    }
  }

  const handleRestoreOriginal = async () => {
    if (!activeSession?.overrideId) return
    const confirmRes = await MySwal.fire({
      icon: 'question',
      title: 'Khôi phục lịch gốc?',
      text: `Xóa điều chỉnh "${activeSession.changeLabel || 'đổi lịch'}" và đưa buổi học về đúng lịch gốc ban đầu?`,
      showCancelButton: true,
      confirmButtonText: 'Khôi phục lịch gốc',
      cancelButtonText: 'Hủy',
    })
    if (!confirmRes.isConfirmed) return

    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsRestoringOverride(true)
    try {
      const res = await fetch(
        `/api/admin/schedules/${activeSession.scheduleId}/overrides/${activeSession.overrideId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Không thể khôi phục lịch gốc.')
      }
      invalidateTimetableCaches()
      setActiveSession(null)
      await Promise.all([loadTimetable(), onDataMutated()])
      await MySwal.fire({
        icon: 'success',
        title: 'Đã khôi phục lịch gốc',
        timer: 1500,
        showConfirmButton: false,
      })
    } catch (err: any) {
      setOverrideFeedback({
        tone: 'error',
        text: err?.message || 'Lỗi kết nối khi khôi phục lịch gốc.',
      })
    } finally {
      setIsRestoringOverride(false)
    }
  }

  const openStandaloneMakeupModal = () => {
    const defaultSchedule =
      (scheduleFilter !== 'ALL'
        ? activeNonCancelledSchedules.find((s) => s.id === scheduleFilter)
        : null) || activeNonCancelledSchedules[0]
    setMakeupScheduleId(defaultSchedule?.id || '')
    setMakeupDate(timetable?.weekStart || getTodayIsoLocal())
    setMakeupTime(defaultSchedule?.time || '19:30 - 21:30')
    setMakeupRoom(defaultSchedule?.room || 'Online · Google Meet')
    setMakeupMeetLink(defaultSchedule?.meetLink || '')
    setMakeupNote('')
    setMakeupNotifyEmail(Boolean(defaultSchedule?.isPublished))
    setMakeupError(null)
    setMakeupModalOpen(true)
  }

  const handleMakeupScheduleSelect = (nextId: string) => {
    setMakeupScheduleId(nextId)
    const found = activeNonCancelledSchedules.find((s) => s.id === nextId)
    if (found) {
      setMakeupTime(found.time || '19:30 - 21:30')
      setMakeupRoom(found.room || 'Online · Google Meet')
      setMakeupMeetLink(found.meetLink || '')
      setMakeupNotifyEmail(Boolean(found.isPublished))
    }
  }

  const handleCreateMakeup = async (e: React.FormEvent) => {
    e.preventDefault()
    setMakeupError(null)
    if (!makeupScheduleId) {
      setMakeupError('Vui lòng chọn lớp học phần cần xếp buổi bù.')
      return
    }
    if (!makeupDate) {
      setMakeupError('Vui lòng chọn ngày học bù.')
      return
    }
    if (!makeupTime.trim()) {
      setMakeupError('Vui lòng nhập khung giờ buổi học bù.')
      return
    }
    if (makeupMeetLink.trim() && !/^https?:\/\//i.test(makeupMeetLink.trim())) {
      setMakeupError('Link phòng học phải bắt đầu bằng http:// hoặc https://.')
      return
    }

    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsSavingMakeup(true)
    try {
      const res = await fetch(`/api/admin/schedules/${makeupScheduleId}/overrides`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'MAKEUP',
          sessionDate: makeupDate,
          time: makeupTime.trim(),
          room: makeupRoom.trim(),
          meetLink: makeupMeetLink.trim(),
          note: makeupNote.trim(),
          notifyEmail: makeupNotifyEmail,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể xếp buổi học bù.')
      }

      invalidateTimetableCaches()
      setMakeupModalOpen(false)
      await Promise.all([loadTimetable(), onDataMutated()])

      const sum = data.emailSummary as { total?: number; sent?: number; reason?: string } | null
      const emailText =
        data.notifiedPublishedClass && sum && Number(sum.total) > 0
          ? Number(sum.sent) > 0
            ? `Đã gửi email thông báo buổi học bù tới ${sum.sent}/${sum.total} học viên.`
            : sum.reason || `Đã xếp buổi bù (chưa gửi được email tới ${sum.total} học viên).`
          : 'Buổi học bù đã xuất hiện trên thời khóa biểu.'

      await MySwal.fire({
        icon: 'success',
        title: 'Đã xếp buổi học bù',
        text: emailText,
        timer: 2400,
        showConfirmButton: false,
      })
    } catch (err: any) {
      setMakeupError(err?.message || 'Lỗi kết nối khi xếp buổi học bù.')
    } finally {
      setIsSavingMakeup(false)
    }
  }

  const selectedMakeupScheduleObj = useMemo(
    () => activeNonCancelledSchedules.find((s) => s.id === makeupScheduleId) || null,
    [activeNonCancelledSchedules, makeupScheduleId]
  )

  const renderSessionCard = (session: TimetableSession) => {
    const style = getChangeBadgeStyle(session.changeLabel, session.changeType)
    return (
      <button
        key={session.key}
        type="button"
        onClick={() => openSessionDetail(session)}
        className={`w-full text-left rounded-xl border p-2.5 transition-all shadow-xs hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40 ${style.card} ${
          session.isCancelled ? 'opacity-80' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-1.5">
          <span
            className={`text-xs font-bold tabular-nums ${
              session.isCancelled ? 'line-through text-rose-700 dark:text-rose-300' : 'text-primary'
            }`}
          >
            {session.time}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {session.changeLabel && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none ${style.badge}`}
              >
                {session.changeLabel}
              </span>
            )}
            {!session.isPublished && (
              <span className="inline-flex items-center rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200 leading-none">
                Nháp
              </span>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-1.5">
          {session.code && (
            <span className="shrink-0 rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-surface border border-outline-variant">
              {session.code}
            </span>
          )}
          <span
            className={`text-xs font-semibold text-on-surface truncate ${
              session.isCancelled ? 'line-through' : ''
            }`}
          >
            {session.name}
          </span>
        </div>

        <p className="mt-1 text-[11px] text-on-surface-variant line-clamp-1">
          {session.courseTitle}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-on-surface-variant">
          <span className="truncate max-w-[130px]">{session.effectiveInstructor || 'GV'}</span>
          <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums text-on-surface">
            <span className="material-symbols-outlined text-[13px]">group</span>
            {session.enrolledCount}/{session.maxStudents}
          </span>
        </div>

        {session.originalDate && session.originalDate !== session.date && (
          <p className="mt-1 text-[10px] font-medium text-violet-700 dark:text-violet-300">
            Dời từ {formatDateVi(session.originalDate)}
          </p>
        )}

        {session.changeNote && (
          <p className="mt-1 text-[10px] text-on-surface-variant italic line-clamp-1">
            “{session.changeNote}”
          </p>
        )}
      </button>
    )
  }

  return (
    <div className="space-y-4">
      {/* Week Toolbar */}
      <div className="rounded-2xl border border-outline-variant bg-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-outline-variant bg-surface-container-low p-1">
            <button
              type="button"
              onClick={() => setWeekStart((prev) => shiftWeekStartIso(prev, -1))}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              Tuần trước
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getCurrentWeekStartIso())}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-primary hover:bg-surface transition-colors"
            >
              Tuần này
            </button>
            <button
              type="button"
              onClick={() => setWeekStart((prev) => shiftWeekStartIso(prev, 1))}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface transition-colors"
            >
              Tuần sau
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>

          {timetable && (
            <div className="flex items-center gap-2 px-2">
              <span className="material-symbols-outlined text-[18px] text-primary">date_range</span>
              <span className="text-sm font-semibold text-on-surface tabular-nums">
                {formatDateVi(timetable.weekStart)} – {formatDateVi(timetable.weekEnd)}
              </span>
              <span className="rounded-full bg-surface-container px-2 py-0.5 text-xs font-medium text-on-surface-variant tabular-nums">
                {timetable.sessions.length} buổi học
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTimetable()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Làm mới
          </button>
          <button
            type="button"
            onClick={openStandaloneMakeupModal}
            disabled={activeNonCancelledSchedules.length === 0}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[17px]">add_circle</span>
            + Xếp buổi học bù
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-on-surface-variant">
        <span className="font-medium text-on-surface">Bấm vào một ô buổi học để xem chi tiết, đổi giờ, dời buổi, xếp bù, đăng Recording hoặc duyệt xin vắng.</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/80 dark:bg-amber-500/20 dark:border-amber-500/40 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
            Đổi giờ
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100/80 dark:bg-violet-500/20 dark:border-violet-500/40 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:text-violet-200">
            Dời buổi
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100/80 dark:bg-sky-500/20 dark:border-sky-500/40 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-200">
            Học bù
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100/80 dark:bg-rose-500/20 dark:border-rose-500/40 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200">
            Nghỉ buổi
          </span>
        </div>
      </div>

      {/* Weekly Calendar Body */}
      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-outline-variant bg-surface py-12 px-6 text-center space-y-3"
        >
          <span className="material-symbols-outlined text-4xl text-error">error_outline</span>
          <p className="text-sm font-medium text-on-surface">{error}</p>
          <button
            type="button"
            onClick={() => void loadTimetable()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant px-4 py-2 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-outline-variant bg-surface py-16 text-center space-y-2 text-on-surface-variant">
          <span className="material-symbols-outlined animate-spin text-3xl text-primary">
            progress_activity
          </span>
          <p className="text-sm">Đang tải thời khóa biểu tuần…</p>
        </div>
      ) : !timetable ? null : (
        <>
          {/* Desktop 7-Column Weekly Grid */}
          <div className="hidden lg:grid lg:grid-cols-7 gap-3 items-start">
            {timetable.days.map((day) => {
              const daySessions = sessionsByDate.get(day.date) || []
              const isToday = day.date === todayIso
              return (
                <div
                  key={day.date}
                  className={`rounded-2xl border flex flex-col min-h-[280px] overflow-hidden ${
                    isToday
                      ? 'border-primary bg-primary-container/15 shadow-sm'
                      : 'border-outline-variant bg-surface'
                  }`}
                >
                  <div
                    className={`px-3 py-2.5 border-b flex items-center justify-between ${
                      isToday
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low border-outline-variant text-on-surface'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold leading-tight">{day.weekday}</p>
                      <p
                        className={`text-[11px] tabular-nums ${
                          isToday ? 'text-on-primary/85' : 'text-on-surface-variant'
                        }`}
                      >
                        {day.shortDate}
                      </p>
                    </div>
                    {isToday ? (
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                        Hôm nay
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold tabular-nums text-on-surface-variant">
                        {daySessions.length}
                      </span>
                    )}
                  </div>

                  <div className="p-2 space-y-2 flex-1">
                    {daySessions.length === 0 ? (
                      <div className="h-full min-h-[180px] flex items-center justify-center text-center px-2">
                        <span className="text-[11px] text-on-surface-variant/65">
                          Trống lịch
                        </span>
                      </div>
                    ) : (
                      daySessions.map((session) => renderSessionCard(session))
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Mobile / Tablet Day-by-Day List */}
          <div className="lg:hidden space-y-3">
            {timetable.days.map((day) => {
              const daySessions = sessionsByDate.get(day.date) || []
              const isToday = day.date === todayIso
              return (
                <div
                  key={day.date}
                  className={`rounded-2xl border overflow-hidden ${
                    isToday
                      ? 'border-primary bg-primary-container/10'
                      : 'border-outline-variant bg-surface'
                  }`}
                >
                  <div
                    className={`px-4 py-2.5 flex items-center justify-between border-b ${
                      isToday
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low border-outline-variant text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{day.weekday}</span>
                      <span
                        className={`text-xs tabular-nums ${
                          isToday ? 'text-on-primary/85' : 'text-on-surface-variant'
                        }`}
                      >
                        {day.shortDate}
                      </span>
                      {isToday && (
                        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                          Hôm nay
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isToday ? 'text-on-primary/90' : 'text-on-surface-variant'
                      }`}
                    >
                      {daySessions.length} buổi
                    </span>
                  </div>

                  <div className="p-3 space-y-2.5">
                    {daySessions.length === 0 ? (
                      <p className="text-xs text-on-surface-variant py-1">
                        Không có buổi học trong ngày này.
                      </p>
                    ) : (
                      daySessions.map((session) => renderSessionCard(session))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Session Detail & Override Modal */}
      {activeSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-detail-modal-title"
        >
          <div className="w-full max-w-3xl rounded-2xl border border-outline-variant bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant bg-surface-container-low flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {activeSession.code && (
                    <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-on-surface border border-outline-variant">
                      {activeSession.code}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      activeSession.isPublished
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                    }`}
                  >
                    {activeSession.isPublished ? 'Đã công bố' : 'Bản nháp'}
                  </span>
                  {activeSession.changeLabel && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        getChangeBadgeStyle(activeSession.changeLabel, activeSession.changeType)
                          .badge
                      }`}
                    >
                      {activeSession.changeLabel}
                    </span>
                  )}
                </div>
                <h2
                  id="session-detail-modal-title"
                  className="text-lg font-semibold text-on-surface truncate"
                >
                  {activeSession.name}
                </h2>
                <p className="text-xs text-on-surface-variant truncate">
                  {activeSession.courseTitle} · Đợt {activeSession.semester}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                aria-label="Đóng chi tiết buổi học"
                className="rounded-lg p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
              {/* Session Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">Ngày học</p>
                  <p className="text-sm font-semibold text-on-surface mt-0.5">
                    {activeSession.weekday} · {formatDateVi(activeSession.date)}
                  </p>
                  {activeSession.originalDate &&
                    activeSession.originalDate !== activeSession.date && (
                      <p className="text-[11px] text-violet-700 dark:text-violet-300 mt-0.5">
                        Ngày gốc: {formatDateVi(activeSession.originalDate)}
                      </p>
                    )}
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">Khung giờ</p>
                  <p className="text-sm font-semibold tabular-nums text-on-surface mt-0.5">
                    {activeSession.time}
                  </p>
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">Giảng viên</p>
                  <p className="text-sm font-semibold text-on-surface mt-0.5 truncate">
                    {activeSession.effectiveInstructor || '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3">
                  <p className="text-[11px] text-on-surface-variant">Phòng học / Meet</p>
                  <p className="text-xs font-semibold text-on-surface mt-0.5 truncate">
                    {activeSession.room || 'Online · Google Meet'}
                  </p>
                  {activeSession.meetLink ? (
                    <a
                      href={activeSession.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <span className="material-symbols-outlined text-[14px]">videocam</span>
                      Mở phòng Meet
                    </a>
                  ) : (
                    <span className="text-[11px] text-on-surface-variant">Chưa gắn link Meet</span>
                  )}
                </div>
              </div>

              {/* Quick Actions: Đăng Recording & Duyệt xin vắng right inside session detail */}
              <div className="rounded-xl border border-primary/20 bg-primary-container/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <p className="font-semibold text-on-surface">Thao tác nhanh cho buổi học này</p>
                  <p className="text-on-surface-variant">
                    Chuyển thẳng sang màn hình Recording hoặc duyệt đơn xin vắng đúng lớp &amp; ngày học.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/recordings?courseId=${encodeURIComponent(
                      activeSession.courseId
                    )}&scheduleId=${encodeURIComponent(
                      activeSession.scheduleId
                    )}&date=${encodeURIComponent(activeSession.date)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surface border border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-primary">
                      video_library
                    </span>
                    Đăng Recording
                  </Link>
                  <Link
                    href={`/dashboard/attendance?courseId=${encodeURIComponent(
                      activeSession.courseId
                    )}&scheduleId=${encodeURIComponent(
                      activeSession.scheduleId
                    )}&date=${encodeURIComponent(activeSession.date)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surface border border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400">
                      event_busy
                    </span>
                    Duyệt xin vắng
                  </Link>
                </div>
              </div>

              {/* Override Editor Form */}
              <form
                onSubmit={handleSaveOverride}
                className="rounded-2xl border border-outline-variant bg-surface-container-low/50 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">
                      Điều chỉnh riêng buổi học này
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Không ảnh hưởng lịch lặp hằng tuần của các buổi khác.
                    </p>
                  </div>
                  {activeSession.overrideId && (
                    <button
                      type="button"
                      disabled={isRestoringOverride}
                      onClick={() => void handleRestoreOriginal()}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200 hover:opacity-90 disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        history
                      </span>
                      {isRestoringOverride ? 'Đang khôi phục...' : 'Khôi phục lịch gốc'}
                    </button>
                  )}
                </div>

                {overrideFeedback && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      overrideFeedback.tone === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-200'
                        : overrideFeedback.tone === 'warning'
                          ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200'
                          : 'border-error/30 bg-error-container/60 text-on-error-container'
                    }`}
                  >
                    {overrideFeedback.text}
                  </div>
                )}

                {/* Mode selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { key: 'same_day', label: 'Đổi giờ / Link Meet', icon: 'schedule' },
                      { key: 'move_date', label: 'Dời buổi', icon: 'next_plan' },
                      { key: 'makeup', label: 'Xếp buổi học bù', icon: 'event_repeat' },
                      { key: 'cancel', label: 'Báo nghỉ buổi', icon: 'event_busy' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setOverrideMode(opt.key)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        overrideMode === opt.key
                          ? opt.key === 'cancel'
                            ? 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                            : 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">{opt.icon}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(overrideMode === 'move_date' || overrideMode === 'makeup') && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-on-surface-variant">
                        {overrideMode === 'move_date' ? 'Ngày học mới *' : 'Ngày học bù *'}
                      </label>
                      <input
                        type="date"
                        required
                        value={overrideDate}
                        onChange={(e) => setOverrideDate(e.target.value)}
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                  )}

                  {overrideMode !== 'cancel' && (
                    <div
                      className={`space-y-1.5 ${
                        overrideMode === 'same_day' ? 'md:col-span-2' : ''
                      }`}
                    >
                      <label className="block text-xs font-semibold text-on-surface-variant">
                        Khung giờ buổi học *
                      </label>
                      <div className="grid grid-cols-12 gap-1.5 items-center">
                        <select
                          value={parsedOverrideTime.start}
                          onChange={(e) => {
                            const start = e.target.value
                            const end = parsedOverrideTime.end || ''
                            setOverrideTime(start && end ? `${start} - ${end}` : start)
                          }}
                          aria-label="Giờ bắt đầu buổi học"
                          className="col-span-3 rounded-lg border border-outline-variant bg-surface px-2 py-2 text-xs text-on-surface"
                        >
                          <option value="">Bắt đầu</option>
                          {TIME_SLOTS_15M.map((s) => (
                            <option key={`ov-s-${s}`} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <select
                          value={parsedOverrideTime.end}
                          onChange={(e) => {
                            const end = e.target.value
                            const start = parsedOverrideTime.start || ''
                            setOverrideTime(start && end ? `${start} - ${end}` : end)
                          }}
                          aria-label="Giờ kết thúc buổi học"
                          className="col-span-3 rounded-lg border border-outline-variant bg-surface px-2 py-2 text-xs text-on-surface"
                        >
                          <option value="">Kết thúc</option>
                          {TIME_SLOTS_15M.map((s) => (
                            <option key={`ov-e-${s}`} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={overrideTime}
                          onChange={(e) => setOverrideTime(e.target.value)}
                          placeholder="19:30 - 21:30"
                          className="col-span-6 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  )}

                  {overrideMode !== 'cancel' && (
                    <>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-on-surface-variant">
                          Phòng học / Hình thức
                        </label>
                        <input
                          type="text"
                          value={overrideRoom}
                          onChange={(e) => setOverrideRoom(e.target.value)}
                          placeholder="Online · Google Meet"
                          className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-on-surface-variant">
                          Link Google Meet / Zoom (cập nhật riêng buổi)
                        </label>
                        <input
                          type="url"
                          value={overrideMeetLink}
                          onChange={(e) => setOverrideMeetLink(e.target.value)}
                          placeholder="https://meet.google.com/..."
                          className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                        />
                      </div>
                    </>
                  )}

                  <div className="md:col-span-2 space-y-1">
                    <label className="block text-xs font-semibold text-on-surface-variant">
                      Ghi chú gửi học viên (hiển thị trên thời khóa biểu)
                    </label>
                    <input
                      type="text"
                      value={overrideNote}
                      onChange={(e) => setOverrideNote(e.target.value)}
                      placeholder={
                        overrideMode === 'cancel'
                          ? 'VD: Nghỉ lễ, sẽ học bù vào thứ 7 tuần sau'
                          : 'VD: Đổi sang phòng Meet mới / lùi 30 phút'
                      }
                      className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
                  <label className="inline-flex items-start gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideNotifyEmail}
                      disabled={!activeSession.isPublished}
                      onChange={(e) => setOverrideNotifyEmail(e.target.checked)}
                      className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary disabled:opacity-50"
                    />
                    <span>
                      <strong className="font-semibold">
                        Gửi email riêng cho học viên lớp bị ảnh hưởng
                      </strong>
                      {!activeSession.isPublished && (
                        <span className="block text-[11px] text-amber-700 dark:text-amber-300">
                          Lớp đang ở trạng thái Bản nháp — chỉ gửi email tự động sau khi Công bố lịch.
                        </span>
                      )}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSavingOverride}
                    className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    {isSavingOverride && (
                      <span className="material-symbols-outlined animate-spin text-[15px]">
                        progress_activity
                      </span>
                    )}
                    {overrideMode === 'cancel'
                      ? 'Xác nhận báo nghỉ buổi'
                      : overrideMode === 'makeup'
                        ? 'Lưu buổi học bù'
                        : overrideMode === 'move_date'
                          ? 'Lưu dời buổi'
                          : 'Lưu đổi giờ / link Meet'}
                  </button>
                </div>
              </form>

              {/* Class Student List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-on-surface">
                    Danh sách học viên của lớp ({sessionStudents.length} / {activeSession.maxStudents})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const sid = activeSession.scheduleId
                      setActiveSession(null)
                      onOpenStudentsForSchedule(sid)
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span className="material-symbols-outlined text-[15px]">person_add</span>
                    Thêm / quản lý học viên
                  </button>
                </div>

                {studentsLoading ? (
                  <div className="py-6 text-center text-xs text-on-surface-variant">
                    Đang tải danh sách học viên…
                  </div>
                ) : studentsError ? (
                  <p className="text-xs text-error">{studentsError}</p>
                ) : sessionStudents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant p-5 text-center text-xs text-on-surface-variant">
                    Lớp học phần này chưa có học viên được xếp.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-outline-variant divide-y divide-outline-variant/60">
                    {sessionStudents.map((st) => (
                      <div
                        key={st.id}
                        className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-on-surface truncate">{st.name}</p>
                          <p className="text-on-surface-variant truncate">{st.email}</p>
                        </div>
                        <span className="text-on-surface-variant tabular-nums shrink-0">
                          {st.phone || '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant bg-surface-container-low flex justify-end">
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Makeup Session Modal (+ Xếp buổi học bù) */}
      {makeupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="makeup-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
              <div>
                <h2 id="makeup-modal-title" className="text-base font-semibold text-on-surface">
                  Xếp buổi học bù
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Thêm một buổi học bù độc lập cho bất kỳ lớp học phần nào.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMakeupModalOpen(false)}
                aria-label="Đóng hộp thoại xếp buổi bù"
                className="rounded-lg p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form
              id="standalone-makeup-form"
              onSubmit={handleCreateMakeup}
              className="p-6 overflow-y-auto space-y-4 flex-1"
            >
              {makeupError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/30 bg-error-container/60 px-3.5 py-2.5 text-xs text-on-error-container"
                >
                  {makeupError}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Chọn lớp học phần *
                </label>
                <select
                  required
                  value={makeupScheduleId}
                  onChange={(e) => handleMakeupScheduleSelect(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="" disabled>
                    -- Chọn lớp học phần --
                  </option>
                  {activeNonCancelledSchedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `[${s.code}] ` : ''}
                      {s.name} — {s.course?.title} ({s.semester})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    Ngày học bù *
                  </label>
                  <input
                    type="date"
                    required
                    value={makeupDate}
                    onChange={(e) => setMakeupDate(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    Phòng học / Hình thức
                  </label>
                  <input
                    type="text"
                    value={makeupRoom}
                    onChange={(e) => setMakeupRoom(e.target.value)}
                    placeholder="Online · Google Meet"
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Khung giờ học bù *
                </label>
                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    value={parsedMakeupTime.start}
                    onChange={(e) => {
                      const start = e.target.value
                      const end = parsedMakeupTime.end || ''
                      setMakeupTime(start && end ? `${start} - ${end}` : start)
                    }}
                    className="col-span-3 rounded-lg border border-outline-variant bg-surface-container-low px-2 py-2 text-xs text-on-surface"
                  >
                    <option value="">Bắt đầu</option>
                    {TIME_SLOTS_15M.map((slot) => (
                      <option key={`mk-s-${slot}`} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                  <select
                    value={parsedMakeupTime.end}
                    onChange={(e) => {
                      const end = e.target.value
                      const start = parsedMakeupTime.start || ''
                      setMakeupTime(start && end ? `${start} - ${end}` : end)
                    }}
                    className="col-span-3 rounded-lg border border-outline-variant bg-surface-container-low px-2 py-2 text-xs text-on-surface"
                  >
                    <option value="">Kết thúc</option>
                    {TIME_SLOTS_15M.map((slot) => (
                      <option key={`mk-e-${slot}`} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={makeupTime}
                    onChange={(e) => setMakeupTime(e.target.value)}
                    placeholder="19:30 - 21:30"
                    className="col-span-6 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMakeupTime(preset)}
                      className="rounded-md border border-outline-variant bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface-variant hover:text-on-surface"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Link Google Meet / Zoom
                </label>
                <input
                  type="url"
                  value={makeupMeetLink}
                  onChange={(e) => setMakeupMeetLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Ghi chú buổi học bù
                </label>
                <input
                  type="text"
                  value={makeupNote}
                  onChange={(e) => setMakeupNote(e.target.value)}
                  placeholder="VD: Bù buổi nghỉ ngày lễ, ôn tập thực hành"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <label className="inline-flex items-start gap-2 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={makeupNotifyEmail}
                  disabled={!selectedMakeupScheduleObj?.isPublished}
                  onChange={(e) => setMakeupNotifyEmail(e.target.checked)}
                  className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary disabled:opacity-50"
                />
                <span>
                  Gửi email thông báo buổi học bù cho học viên lớp này
                  {selectedMakeupScheduleObj && !selectedMakeupScheduleObj.isPublished && (
                    <span className="block text-[11px] text-amber-700 dark:text-amber-300">
                      Lớp này đang là Bản nháp nên email sẽ chưa gửi cho đến khi công bố lịch.
                    </span>
                  )}
                </span>
              </label>
            </form>

            <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setMakeupModalOpen(false)}
                disabled={isSavingMakeup}
                className="rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="standalone-makeup-form"
                disabled={isSavingMakeup}
                className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {isSavingMakeup && (
                  <span className="material-symbols-outlined animate-spin text-[16px]">
                    progress_activity
                  </span>
                )}
                Xếp buổi học bù
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
