'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  AdminScheduleItem,
  ApiError,
  CourseBrief,
  QuickSessionConflict,
  QuickSessionPayload,
  QuickSessionResponse,
  TIME_PRESETS,
  TIME_SLOTS_15M,
  WEEKDAY_CHIPS,
  addDaysIso,
  apiFetch,
  formatDateVi,
  formatEmailSummaryText,
  generatePreviewSessions,
  getTodayVnIso,
  getWeekdayViFromIso,
  invalidateAllScheduleCaches,
  parseDaysToJsWeekdays,
  parseTimeRange,
} from './types'
import ScheduleFormDrawer from './ScheduleFormDrawer'

export interface QuickAddSessionModalProps {
  open: boolean
  schedules: AdminScheduleItem[]
  courses: CourseBrief[]
  defaultCourseId?: string
  defaultSemester?: string
  initialScheduleId?: string
  initialDate?: string
  initialStartTime?: string
  initialEndTime?: string
  onClose: () => void
  onSaved: (
    result: QuickSessionResponse,
    message: string,
    targetDateIso: string
  ) => void
  onClassCreated?: (created: AdminScheduleItem | null, message: string) => void
}

function formatConflictText(conflict?: QuickSessionConflict | string | null): string | null {
  if (!conflict) return null
  if (typeof conflict === 'string') return conflict
  const parts: string[] = []
  const classLabel = `${conflict.code ? `[${conflict.code}] ` : ''}${conflict.name || ''}`.trim()
  if (classLabel) parts.push(`Lớp ${classLabel}`)
  if (conflict.date) parts.push(`Ngày ${formatDateVi(conflict.date)}`)
  if (conflict.time) parts.push(conflict.time)
  return parts.length > 0 ? parts.join(' · ') : null
}

export default function QuickAddSessionModal({
  open,
  schedules,
  courses,
  defaultCourseId = '',
  defaultSemester = 'HK1-2026',
  initialScheduleId = '',
  initialDate = '',
  initialStartTime = '',
  initialEndTime = '',
  onClose,
  onSaved,
  onClassCreated,
}: QuickAddSessionModalProps) {
  // Local buffer so a class created via the inline "+ Tạo lớp mới" flow is selectable immediately
  const [localCreatedSchedules, setLocalCreatedSchedules] = useState<AdminScheduleItem[]>([])
  const [createClassDrawerOpen, setCreateClassDrawerOpen] = useState(false)
  const [createdClassNotice, setCreatedClassNotice] = useState<string | null>(null)

  const [scheduleId, setScheduleId] = useState('')
  const [sessionDate, setSessionDate] = useState('')
  const [startTime, setStartTime] = useState('19:30')
  const [endTime, setEndTime] = useState('21:30')
  const [meetLink, setMeetLink] = useState('')
  const [sessionTitle, setSessionTitle] = useState('')
  const [notifyEmail, setNotifyEmail] = useState(true)

  // Recurring mode state
  const [isRecurring, setIsRecurring] = useState(false)
  const [recurringDays, setRecurringDays] = useState('')
  const [endDate, setEndDate] = useState('')
  const [showAllPreview, setShowAllPreview] = useState(false)

  // Track manual edits so changing class auto-suggests without overwriting user input
  const [timeManuallyEdited, setTimeManuallyEdited] = useState(false)
  const [meetLinkManuallyEdited, setMeetLinkManuallyEdited] = useState(false)

  // Submission feedback
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [conflictError, setConflictError] = useState<string | null>(null)
  const [conflictDetail, setConflictDetail] = useState<string | null>(null)

  // Merge schedules from parent + any class just created in this modal
  const mergedActiveSchedules = useMemo(() => {
    const map = new Map<string, AdminScheduleItem>()
    for (const item of schedules) {
      if (item.status !== 'CANCELLED' && item.status !== 'COMPLETED') {
        map.set(item.id, item)
      }
    }
    for (const item of localCreatedSchedules) {
      if (item.status !== 'CANCELLED' && item.status !== 'COMPLETED') {
        map.set(item.id, item)
      }
    }
    return Array.from(map.values())
  }, [schedules, localCreatedSchedules])

  const filteredCourse = useMemo(
    () =>
      defaultCourseId && defaultCourseId !== 'ALL'
        ? courses.find((c) => c.id === defaultCourseId) || null
        : null,
    [courses, defaultCourseId]
  )

  const availableSchedules = useMemo(() => {
    if (defaultCourseId && defaultCourseId !== 'ALL') {
      return mergedActiveSchedules.filter((sc) => sc.courseId === defaultCourseId)
    }
    return mergedActiveSchedules
  }, [mergedActiveSchedules, defaultCourseId])

  const selectedSchedule = useMemo(
    () =>
      availableSchedules.find((sc) => sc.id === scheduleId) ||
      mergedActiveSchedules.find((sc) => sc.id === scheduleId) ||
      null,
    [availableSchedules, mergedActiveSchedules, scheduleId]
  )

  // Reset form each time modal opens
  useEffect(() => {
    if (!open) {
      setCreateClassDrawerOpen(false)
      return
    }
    setErrorMsg(null)
    setConflictError(null)
    setConflictDetail(null)
    setCreatedClassNotice(null)
    setShowAllPreview(false)
    setIsRecurring(false)
    setSessionTitle('')
    setNotifyEmail(true)

    const targetDate = (initialDate || getTodayVnIso()).slice(0, 10)
    setSessionDate(targetDate)
    const weekday = getWeekdayViFromIso(targetDate) || 'Thứ 2'
    setRecurringDays(weekday)
    setEndDate(addDaysIso(targetDate, 28))

    // Pick initial class
    const preferredSchedule =
      (initialScheduleId &&
        (availableSchedules.find((sc) => sc.id === initialScheduleId) ||
          mergedActiveSchedules.find((sc) => sc.id === initialScheduleId))) ||
      (defaultCourseId && defaultCourseId !== 'ALL' && availableSchedules[0]) ||
      (availableSchedules.length === 1 ? availableSchedules[0] : null)

    const resolvedId = preferredSchedule?.id || ''
    setScheduleId(resolvedId)

    // Pick initial time
    const hasExplicitTime = Boolean(initialStartTime && initialEndTime)
    if (hasExplicitTime) {
      setStartTime(initialStartTime)
      setEndTime(initialEndTime)
      setTimeManuallyEdited(true)
    } else if (preferredSchedule?.time) {
      const parsed = parseTimeRange(preferredSchedule.time)
      setStartTime(parsed.start)
      setEndTime(parsed.end)
      setTimeManuallyEdited(false)
    } else {
      setStartTime('19:30')
      setEndTime('21:30')
      setTimeManuallyEdited(false)
    }

    // Suggest Meet link from selected class
    setMeetLink(preferredSchedule?.meetLink || '')
    setMeetLinkManuallyEdited(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDate, initialScheduleId, initialStartTime, initialEndTime, defaultCourseId])

  // Ensure custom HH:mm values from a class stay selectable in <select>
  const startTimeOptions = useMemo(() => {
    if (startTime && !TIME_SLOTS_15M.includes(startTime)) {
      return [...TIME_SLOTS_15M, startTime].sort()
    }
    return TIME_SLOTS_15M
  }, [startTime])

  const endTimeOptions = useMemo(() => {
    if (endTime && !TIME_SLOTS_15M.includes(endTime)) {
      return [...TIME_SLOTS_15M, endTime].sort()
    }
    return TIME_SLOTS_15M
  }, [endTime])

  const composedTime = useMemo(
    () => (startTime && endTime ? `${startTime} - ${endTime}` : ''),
    [startTime, endTime]
  )

  const selectedDayTokens = useMemo(
    () =>
      recurringDays
        .split(/[,/·;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [recurringDays]
  )

  const previewResult = useMemo(() => {
    if (!isRecurring) return { sessions: [], totalCount: 0, truncated: false }
    return generatePreviewSessions(recurringDays, composedTime, sessionDate, endDate, 120)
  }, [isRecurring, recurringDays, composedTime, sessionDate, endDate])

  const handleScheduleChange = (nextId: string) => {
    setScheduleId(nextId)
    setErrorMsg(null)
    setConflictError(null)
    setConflictDetail(null)

    const picked =
      availableSchedules.find((sc) => sc.id === nextId) ||
      mergedActiveSchedules.find((sc) => sc.id === nextId) ||
      null

    if (!picked) return
    if (!meetLinkManuallyEdited) {
      setMeetLink(picked.meetLink || '')
    }
    if (!timeManuallyEdited && picked.time) {
      const parsed = parseTimeRange(picked.time)
      setStartTime(parsed.start)
      setEndTime(parsed.end)
    }
    if (picked.endDate && picked.endDate.slice(0, 10) >= sessionDate) {
      setEndDate(picked.endDate.slice(0, 10))
    }
  }

  const handleToggleRecurring = () => {
    setIsRecurring((prev) => {
      const next = !prev
      if (next) {
        if (!recurringDays.trim()) {
          const wd = getWeekdayViFromIso(sessionDate) || 'Thứ 2'
          setRecurringDays(wd)
        }
        if (!endDate || endDate < sessionDate) {
          const classEnd = selectedSchedule?.endDate?.slice(0, 10)
          setEndDate(classEnd && classEnd >= sessionDate ? classEnd : addDaysIso(sessionDate, 28))
        }
      }
      return next
    })
    setErrorMsg(null)
    setConflictError(null)
    setConflictDetail(null)
  }

  const toggleDayChip = (chip: string) => {
    const exists = selectedDayTokens.includes(chip)
    const next = exists
      ? selectedDayTokens.filter((t) => t !== chip)
      : [...selectedDayTokens, chip]
    const allChips = next.every((t) => (WEEKDAY_CHIPS as readonly string[]).includes(t))
    if (allChips) {
      next.sort(
        (a, b) =>
          (WEEKDAY_CHIPS as readonly string[]).indexOf(a) -
          (WEEKDAY_CHIPS as readonly string[]).indexOf(b)
      )
    }
    setRecurringDays(next.join(', '))
  }

  const handleUseClassDays = () => {
    if (!selectedSchedule?.days) return
    const jsDays = parseDaysToJsWeekdays(selectedSchedule.days)
    if (jsDays.length === 0) return
    const jsToChip: Record<number, string> = {
      1: 'Thứ 2',
      2: 'Thứ 3',
      3: 'Thứ 4',
      4: 'Thứ 5',
      5: 'Thứ 6',
      6: 'Thứ 7',
      0: 'Chủ nhật',
    }
    const ordered = [1, 2, 3, 4, 5, 6, 0]
      .filter((d) => jsDays.includes(d))
      .map((d) => jsToChip[d])
    setRecurringDays(ordered.join(', '))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setConflictError(null)
    setConflictDetail(null)

    if (!scheduleId) {
      setErrorMsg('Vui lòng chọn lớp học phần (hoặc tạo lớp mới).')
      return
    }
    if (!sessionDate || !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
      setErrorMsg('Vui lòng chọn ngày học hợp lệ (YYYY-MM-DD).')
      return
    }
    if (!startTime || !endTime || endTime <= startTime) {
      setErrorMsg('Giờ kết thúc phải lớn hơn giờ bắt đầu.')
      return
    }
    if (meetLink.trim() && !/^https?:\/\//i.test(meetLink.trim())) {
      setErrorMsg('Link Google Meet / phòng học phải bắt đầu bằng http:// hoặc https://.')
      return
    }

    if (isRecurring) {
      if (selectedDayTokens.length === 0) {
        setErrorMsg('Vui lòng chọn ít nhất 1 thứ trong tuần để lặp hằng tuần.')
        return
      }
      if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        setErrorMsg('Vui lòng chọn ngày kết thúc hợp lệ.')
        return
      }
      if (endDate < sessionDate) {
        setErrorMsg('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.')
        return
      }
      if (previewResult.totalCount === 0) {
        setErrorMsg('Không có buổi học nào khớp thứ đã chọn trong khoảng ngày này.')
        return
      }
    }

    setSubmitting(true)
    try {
      const trimmedMeet = meetLink.trim()
      const trimmedTitle = sessionTitle.trim()

      const payload: QuickSessionPayload = isRecurring
        ? {
            mode: 'recurring',
            days: selectedDayTokens.join(', '),
            startDate: sessionDate,
            endDate,
            startTime,
            endTime,
            time: composedTime,
            ...(trimmedMeet ? { meetLink: trimmedMeet } : {}),
            ...(trimmedTitle ? { note: trimmedTitle } : {}),
          }
        : {
            mode: 'single',
            sessionDate,
            startTime,
            endTime,
            time: composedTime,
            ...(trimmedMeet ? { meetLink: trimmedMeet } : {}),
            ...(trimmedTitle ? { title: trimmedTitle } : {}),
            notifyEmail,
          }

      const res = await apiFetch<QuickSessionResponse>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/quick-sessions`,
        {
          method: 'POST',
          body: payload,
        }
      )

      invalidateAllScheduleCaches()

      const classLabel = selectedSchedule
        ? `${selectedSchedule.code ? `[${selectedSchedule.code}] ` : ''}${selectedSchedule.name}`
        : 'lớp học phần'
      const mailNote =
        res.emailSummary && res.emailSummary.total > 0
          ? ` (${formatEmailSummaryText(res.emailSummary)})`
          : ''
      const successMsg = isRecurring
        ? `Đã tạo lịch lặp ${res.createdCount || previewResult.totalCount} buổi cho ${classLabel} (${formatDateVi(sessionDate)} – ${formatDateVi(endDate)}).`
        : `Đã thêm nhanh buổi học ngày ${formatDateVi(sessionDate)} (${composedTime}) cho ${classLabel}.${mailNote}`

      onSaved(res, successMsg, sessionDate)
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictError(err.message || 'Trùng giờ giảng viên với một buổi học khác.')
        setConflictDetail(formatConflictText(err.data?.conflict))
      } else if (err instanceof Error) {
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Không thể thêm buổi học. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  const visiblePreview = showAllPreview
    ? previewResult.sessions
    : previewResult.sessions.slice(0, 8)

  const classHasReusableDays =
    Boolean(selectedSchedule?.days) &&
    parseDaysToJsWeekdays(selectedSchedule?.days || '').length > 0

  return (
    <>
      <div
        className={
          createClassDrawerOpen
            ? 'hidden'
            : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-[1px]'
        }
        role="dialog"
        aria-modal="true"
        aria-label="Thêm buổi học nhanh"
      >
        <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

        <div className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                  <span className="material-symbols-outlined text-[18px]">event_available</span>
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-on-surface leading-tight">
                    Thêm buổi học nhanh
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {filteredCourse
                      ? `Đang lọc khóa: ${filteredCourse.title}`
                      : 'Tạo nhanh một buổi học hoặc thiết lập lịch lặp hằng tuần (UTC+7).'}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Form Body */}
          <form
            id="quick-add-session-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
          >
            {/* Notice when returning from "+ Tạo lớp mới" */}
            {createdClassNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                <span className="material-symbols-outlined text-[17px] shrink-0 text-emerald-600 dark:text-emerald-400">
                  check_circle
                </span>
                <span>{createdClassNotice}</span>
              </div>
            )}

            {/* 409 Instructor Conflict Banner */}
            {conflictError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-rose-800 dark:text-rose-200"
              >
                <span className="material-symbols-outlined text-[20px] shrink-0 text-rose-600 dark:text-rose-400">
                  event_busy
                </span>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-sm">Trùng giờ giảng viên (409)</p>
                  <p className="leading-relaxed">{conflictError}</p>
                  {conflictDetail && (
                    <p className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white/80 dark:bg-rose-950/60 px-2.5 py-1 font-semibold tabular-nums">
                      <span className="material-symbols-outlined text-[14px]">schedule</span>
                      <span>{conflictDetail}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Generic Validation / API Error */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs font-medium text-amber-900 dark:text-amber-200"
              >
                <span className="material-symbols-outlined text-[17px] shrink-0">error</span>
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. Lớp học phần */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="quick-session-schedule"
                  className="text-xs font-semibold text-on-surface"
                >
                  Lớp học phần <span className="text-rose-600">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setCreateClassDrawerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary-container/50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">add_circle</span>
                  Tạo lớp mới
                </button>
              </div>

              {availableSchedules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-2.5">
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    {filteredCourse ? (
                      <>
                        Khóa học <strong>{filteredCourse.title}</strong> hiện chưa có lớp học phần nào đang mở để gắn buổi học.
                      </>
                    ) : (
                      'Hiện chưa có lớp học phần nào đang mở. Tạo nhanh lớp mới để gắn buổi học này.'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateClassDrawerOpen(true)}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    + Tạo lớp mới
                  </button>
                </div>
              ) : (
                <>
                  <select
                    id="quick-session-schedule"
                    value={scheduleId}
                    onChange={(e) => handleScheduleChange(e.target.value)}
                    required
                    className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="">-- Chọn lớp học phần --</option>
                    {availableSchedules.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.code ? `[${sc.code}] ` : ''}
                        {sc.name}
                        {!filteredCourse && sc.course?.title ? ` — ${sc.course.title}` : ''}
                        {sc.time ? ` (${sc.time})` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedSchedule && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant px-0.5">
                      <span>
                        GV:{' '}
                        <strong className="text-on-surface">
                          {selectedSchedule.effectiveInstructor ||
                            selectedSchedule.instructorName ||
                            selectedSchedule.course?.instructor ||
                            'Chưa gán'}
                        </strong>
                      </span>
                      {selectedSchedule.days && <span>Lịch lớp: {selectedSchedule.days}</span>}
                      <span>
                        Trạng thái:{' '}
                        <strong
                          className={
                            selectedSchedule.isPublished
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {selectedSchedule.isPublished ? 'Đã công bố' : 'Bản nháp'}
                        </strong>
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 2. Ngày học + Giờ bắt đầu - Giờ kết thúc */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="quick-session-date"
                  className="block text-xs font-semibold text-on-surface mb-1.5"
                >
                  {isRecurring ? 'Ngày bắt đầu' : 'Ngày học'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="quick-session-date"
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setSessionDate(nextDate)
                    if (isRecurring && endDate && endDate < nextDate) {
                      setEndDate(addDaysIso(nextDate, 28))
                    }
                  }}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-session-start"
                  className="block text-xs font-semibold text-on-surface mb-1.5"
                >
                  Giờ bắt đầu <span className="text-rose-600">*</span>
                </label>
                <select
                  id="quick-session-start"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value)
                    setTimeManuallyEdited(true)
                  }}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {startTimeOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quick-session-end"
                  className="block text-xs font-semibold text-on-surface mb-1.5"
                >
                  Giờ kết thúc <span className="text-rose-600">*</span>
                </label>
                <select
                  id="quick-session-end"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value)
                    setTimeManuallyEdited(true)
                  }}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {endTimeOptions.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Time Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-on-surface-variant mr-0.5">
                Khung nhanh:
              </span>
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setStartTime(p.start)
                    setEndTime(p.end)
                    setTimeManuallyEdited(true)
                  }}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                    composedTime === p.label
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* 3. Link Meet & Tên buổi (tùy chọn) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <label
                    htmlFor="quick-session-meet"
                    className="text-xs font-semibold text-on-surface"
                  >
                    Link Google Meet
                  </label>
                  {selectedSchedule?.meetLink && meetLink !== selectedSchedule.meetLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setMeetLink(selectedSchedule.meetLink || '')
                        setMeetLinkManuallyEdited(false)
                      }}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Dùng link của lớp
                    </button>
                  )}
                </div>
                <input
                  id="quick-session-meet"
                  type="url"
                  value={meetLink}
                  onChange={(e) => {
                    setMeetLink(e.target.value)
                    setMeetLinkManuallyEdited(true)
                  }}
                  placeholder={selectedSchedule?.meetLink || 'https://meet.google.com/...'}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-session-title"
                  className="block text-xs font-semibold text-on-surface mb-1.5"
                >
                  Tên buổi <span className="font-normal text-on-surface-variant">(tùy chọn)</span>
                </label>
                <input
                  id="quick-session-title"
                  type="text"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="VD: Buổi 1 — Khai giảng & phát âm"
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* 4. Lặp hằng tuần Toggle Switch */}
            <div className="rounded-xl border border-outline-variant bg-surface-container/40 p-3.5 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-on-surface">
                    Lặp hằng tuần
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    {isRecurring
                      ? 'Tự động sinh chuỗi buổi học theo các thứ đã chọn đến ngày kết thúc.'
                      : 'Chỉ thêm 1 buổi học lẻ cho ngày đã chọn.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isRecurring}
                  aria-label="Lặp hằng tuần"
                  onClick={handleToggleRecurring}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    isRecurring ? 'bg-primary' : 'bg-on-surface-variant/30'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      isRecurring ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {!isRecurring && (
                <label className="flex items-center gap-2 pt-1 border-t border-outline-variant/60 text-xs font-medium text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.checked)}
                    className="rounded border-outline-variant text-primary focus:ring-primary"
                  />
                  <span>
                    Gửi email thông báo cho học viên
                    {selectedSchedule && !selectedSchedule.isPublished
                      ? ' (chỉ gửi khi lớp đã công bố)'
                      : ''}
                  </span>
                </label>
              )}

              {isRecurring && (
                <div className="space-y-3.5 pt-2 border-t border-outline-variant/70">
                  {/* Weekday Chips */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-semibold text-on-surface">
                        Chọn thứ trong tuần <span className="text-rose-600">*</span>
                      </label>
                      {classHasReusableDays && (
                        <button
                          type="button"
                          onClick={handleUseClassDays}
                          className="text-[11px] font-semibold text-primary hover:underline"
                        >
                          Dùng lịch lớp ({selectedSchedule?.days})
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_CHIPS.map((day) => {
                        const active = selectedDayTokens.includes(day)
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => toggleDayChip(day)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-[#086fb5] bg-[#086fb5] !text-white'
                                : 'border-outline-variant bg-surface text-on-surface-variant hover:border-primary/50 hover:text-on-surface'
                            }`}
                          >
                            {day}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* End Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="quick-session-end-date"
                        className="block text-xs font-semibold text-on-surface mb-1.5"
                      >
                        Ngày kết thúc <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="quick-session-end-date"
                        type="date"
                        required={isRecurring}
                        min={sessionDate || undefined}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '+4 tuần', days: 28 },
                          { label: '+8 tuần', days: 56 },
                          { label: '+12 tuần', days: 84 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setEndDate(addDaysIso(sessionDate || getTodayVnIso(), preset.days))}
                            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-on-surface-variant hover:border-primary/50 hover:text-on-surface"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Live Preview Sessions */}
                  <div className="rounded-xl border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD]/60 dark:bg-[#143560]/40 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                        <span className="material-symbols-outlined text-[16px]">event_note</span>
                        <span>
                          Xem trước buổi học sẽ tạo ({previewResult.totalCount} buổi)
                        </span>
                      </div>
                      {previewResult.sessions.length > 8 && (
                        <button
                          type="button"
                          onClick={() => setShowAllPreview((v) => !v)}
                          className="text-xs font-semibold text-[#2B71CC] dark:text-[#7DB1F5] hover:underline"
                        >
                          {showAllPreview
                            ? 'Thu gọn'
                            : `Xem tất cả ${previewResult.totalCount} buổi`}
                        </button>
                      )}
                    </div>

                    {previewResult.totalCount === 0 ? (
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Chưa có buổi học nào khớp thứ đã chọn trong khoảng {formatDateVi(sessionDate)} –{' '}
                        {formatDateVi(endDate)}. Hãy điều chỉnh thứ hoặc ngày kết thúc.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                        {visiblePreview.map((s, idx) => (
                          <div
                            key={s.date}
                            className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/80 bg-surface px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-semibold text-on-surface tabular-nums truncate">
                              #{idx + 1} · {s.weekday}, {s.displayDate}
                            </span>
                            <span className="shrink-0 text-[11px] tabular-nums text-on-surface-variant">
                              {s.time}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </form>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container/30 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs sm:text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="quick-add-session-form"
              disabled={submitting || !scheduleId || (isRecurring && previewResult.totalCount === 0)}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">
                    progress_activity
                  </span>
                  <span>Đang lưu...</span>
                </>
              ) : isRecurring ? (
                <>
                  <span className="material-symbols-outlined text-[16px]">event_repeat</span>
                  <span>Lưu {previewResult.totalCount} buổi học</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Lưu buổi học</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Inline Create Class Drawer so creating a new class returns straight to this modal */}
      <ScheduleFormDrawer
        open={createClassDrawerOpen}
        mode="create"
        initialSchedule={null}
        courses={courses}
        defaultCourseId={defaultCourseId && defaultCourseId !== 'ALL' ? defaultCourseId : ''}
        defaultSemester={defaultSemester}
        onClose={() => setCreateClassDrawerOpen(false)}
        onSaved={(saved, msg) => {
          setCreateClassDrawerOpen(false)
          if (saved) {
            setLocalCreatedSchedules((prev) => [
              saved,
              ...prev.filter((item) => item.id !== saved.id),
            ])
            setScheduleId(saved.id)
            if (!meetLinkManuallyEdited && saved.meetLink) {
              setMeetLink(saved.meetLink)
            }
            if (!timeManuallyEdited && saved.time) {
              const parsed = parseTimeRange(saved.time)
              setStartTime(parsed.start)
              setEndTime(parsed.end)
            }
            setCreatedClassNotice(
              `Đã tạo và tự động chọn lớp ${saved.code ? `[${saved.code}] ` : ''}${saved.name}.`
            )
          }
          onClassCreated?.(saved, msg)
        }}
      />
    </>
  )
}
