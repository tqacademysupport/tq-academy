'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  AdminScheduleItem,
  ApiError,
  CourseBrief,
  SEMESTER_SUGGESTIONS,
  SHIFT_META,
  ScheduleStatus,
  ShiftType,
  TIME_PRESETS,
  TIME_SLOTS_15M,
  WEEKDAY_CHIPS,
  addDaysIso,
  apiFetch,
  generatePreviewSessions,
  getTodayVnIso,
  invalidateAllScheduleCaches,
  isScheduleNeedingClassAssignment,
  parseTimeRange,
} from './types'
import ClassTeacherSelect from './ClassTeacherSelect'
import { useRole } from '@/context/RoleContext'
import { teachableCourses } from '@/lib/teachableCourses'

interface ScheduleFormDrawerProps {
  open: boolean
  mode: 'create' | 'edit'
  initialSchedule?: AdminScheduleItem | null
  courses: CourseBrief[]
  defaultCourseId?: string
  defaultSemester?: string
  onClose: () => void
  onSaved: (savedSchedule: AdminScheduleItem | null, message: string) => void
}

const SHIFT_OPTIONS: ShiftType[] = ['SANG', 'CHIEU', 'TOI', 'CUOI_TUAN']

const STATUS_SELECT_OPTIONS: { value: ScheduleStatus; label: string }[] = [
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'IN_PROGRESS', label: 'Đang học' },
  { value: 'FULL', label: 'Đã đầy' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
]

export default function ScheduleFormDrawer({
  open,
  mode,
  initialSchedule,
  courses,
  defaultCourseId = '',
  defaultSemester = 'HK1-2026',
  onClose,
  onSaved,
}: ScheduleFormDrawerProps) {
  const [courseId, setCourseId] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [semester, setSemester] = useState('HK1-2026')
  const [shiftType, setShiftType] = useState<ShiftType>('TOI')
  const [days, setDays] = useState('Thứ 2, Thứ 4, Thứ 6')
  const [startTime, setStartTime] = useState('19:30')
  const [endTime, setEndTime] = useState('21:30')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [room, setRoom] = useState('Online · Google Meet')
  const [meetLink, setMeetLink] = useState('')
  const [instructorName, setInstructorName] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const { role, user } = useRole()
  const isAdmin = role === 'ADMIN'
  const initialTeacherId = (mode === 'edit' && initialSchedule?.teacherId) || ''
  // Tạo lớp mới cần quyền phụ trách khóa; sửa lớp giữ đủ danh sách để hiện đúng khóa.
  const courseOptions = useMemo(
    () => (mode === 'create' ? teachableCourses(courses, role, user?.id) : courses),
    [mode, courses, role, user?.id]
  )
  const [maxStudents, setMaxStudents] = useState('30')
  const [status, setStatus] = useState<ScheduleStatus>('OPEN')
  const [note, setNote] = useState('')
  const [showAllPreview, setShowAllPreview] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [conflictError, setConflictError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    setConflictError(null)
    setShowAllPreview(false)

    if (mode === 'edit' && initialSchedule) {
      const parsed = parseTimeRange(initialSchedule.time || '19:30 - 21:30')
      setCourseId(initialSchedule.courseId || '')
      setCode(initialSchedule.code || '')
      setName(initialSchedule.name || '')
      setSemester(initialSchedule.semester || 'HK1-2026')
      setShiftType(
        SHIFT_OPTIONS.includes(initialSchedule.shiftType) ? initialSchedule.shiftType : 'TOI'
      )
      setDays(initialSchedule.days || 'Thứ 2, Thứ 4, Thứ 6')
      setStartTime(parsed.start)
      setEndTime(parsed.end)
      setStartDate((initialSchedule.startDate || '').slice(0, 10))
      setEndDate((initialSchedule.endDate || '').slice(0, 10))
      setRoom(initialSchedule.room || 'Online · Google Meet')
      setMeetLink(initialSchedule.meetLink || '')
      setInstructorName(initialSchedule.instructorName || '')
      setTeacherId(initialSchedule.teacherId || '')
      setMaxStudents(String(initialSchedule.maxStudents || 30))
      setStatus(initialSchedule.status || 'OPEN')
      setNote(initialSchedule.note || '')
    } else {
      const today = getTodayVnIso()
      setCourseId(
        courseOptions.some((c) => c.id === defaultCourseId) ? defaultCourseId : courseOptions[0]?.id || ''
      )
      setCode('')
      setName('')
      setSemester(defaultSemester || 'HK1-2026')
      setShiftType('TOI')
      setDays('Thứ 2, Thứ 4, Thứ 6')
      setStartTime('19:30')
      setEndTime('21:30')
      setStartDate(today)
      setEndDate(addDaysIso(today, 56))
      setRoom('Online · Google Meet')
      setMeetLink('')
      setInstructorName('')
      setTeacherId('')
      setMaxStudents('30')
      setStatus('OPEN')
      setNote('')
    }
  }, [open, mode, initialSchedule, courseOptions, defaultCourseId, defaultSemester])

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === courseId) || null,
    [courses, courseId]
  )

  const composedTime = useMemo(
    () => (startTime && endTime ? `${startTime} - ${endTime}` : ''),
    [startTime, endTime]
  )

  const selectedDayTokens = useMemo(
    () =>
      days
        .split(/[,/·]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [days]
  )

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

  const isLegacyClass = mode === 'edit' && isScheduleNeedingClassAssignment(initialSchedule)

  const previewResult = useMemo(
    () => generatePreviewSessions(days, composedTime, startDate, endDate, 120),
    [days, composedTime, startDate, endDate]
  )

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
    setDays(next.join(', '))
  }

  const handleShiftChange = (nextShift: ShiftType) => {
    setShiftType(nextShift)
    const preset = parseTimeRange(SHIFT_META[nextShift].defaultTime)
    setStartTime(preset.start)
    setEndTime(preset.end)
    if (nextShift === 'CUOI_TUAN' && days === 'Thứ 2, Thứ 4, Thứ 6') {
      setDays('Thứ 7, Chủ nhật')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setConflictError(null)

    if (!courseId) {
      setErrorMsg('Vui lòng chọn khóa học.')
      return
    }
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên lớp học phần.')
      return
    }
    if (!days.trim()) {
      setErrorMsg('Vui lòng chọn ít nhất 1 thứ trong tuần.')
      return
    }
    if (!startTime || !endTime || endTime <= startTime) {
      setErrorMsg('Giờ kết thúc phải lớn hơn giờ bắt đầu.')
      return
    }
    if (startDate && endDate && endDate < startDate) {
      setErrorMsg('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.')
      return
    }
    if (meetLink.trim() && !/^https?:\/\//i.test(meetLink.trim())) {
      setErrorMsg('Link phòng học trực tuyến phải bắt đầu bằng http:// hoặc https://.')
      return
    }
    const maxNum = Number(maxStudents)
    if (!Number.isInteger(maxNum) || maxNum < 1 || maxNum > 500) {
      setErrorMsg('Sĩ số tối đa phải là số nguyên từ 1 đến 500.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        courseId,
        code: code.trim() || undefined,
        name: name.trim(),
        semester: semester.trim() || 'HK1-2026',
        shiftType,
        days: days.trim(),
        time: composedTime,
        startDate: startDate || null,
        endDate: endDate || null,
        room: room.trim() || 'Online · Google Meet',
        meetLink: meetLink.trim(),
        instructorName: instructorName.trim(),
        // Không gửi teacherId khi không đổi để máy chủ giữ nguyên phân công.
        ...(isAdmin && teacherId !== initialTeacherId ? { teacherId: teacherId || null } : {}),
        maxStudents: maxNum,
        status,
        note: note.trim(),
      }

      const url =
        mode === 'create'
          ? '/api/admin/schedules'
          : `/api/admin/schedules/${initialSchedule?.id}`
      const res = await apiFetch<{ schedule?: AdminScheduleItem; item?: AdminScheduleItem }>(
        url,
        {
          method: mode === 'create' ? 'POST' : 'PUT',
          body: payload,
        }
      )

      invalidateAllScheduleCaches()
      const saved = res?.schedule || res?.item || null
      onSaved(
        saved,
        mode === 'create'
          ? `Đã tạo lớp học phần ${saved?.code ? `[${saved.code}] ` : ''}${name.trim()}.`
          : `Đã cập nhật lớp học phần ${saved?.code ? `[${saved.code}] ` : ''}${name.trim()}.`
      )
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictError(err.message)
      } else if (err instanceof Error) {
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Không thể lưu lớp học phần. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  const visiblePreview = showAllPreview
    ? previewResult.sessions
    : previewResult.sessions.slice(0, 10)

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? 'Tạo lớp học phần' : 'Chỉnh sửa lớp học phần'}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-outline-variant bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-on-surface">
              {mode === 'create' ? 'Tạo lớp học phần mới' : 'Chỉnh sửa lớp học phần'}
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Thiết lập lịch học cố định theo tuần và khoảng thời gian (giờ Việt Nam).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <form id="schedule-drawer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {isLegacyClass && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
              <span className="material-symbols-outlined text-[18px] shrink-0 text-amber-600 dark:text-amber-400">
                warning
              </span>
              <div>
                <p className="font-bold">Ca học cũ cần gán mã lớp &amp; lịch chuẩn</p>
                <p className="mt-0.5 leading-relaxed">
                  Ngày giờ, phòng học và Link Meet hiện có đã được giữ nguyên. Hãy bổ sung mã lớp hoặc thứ học rồi lưu lại để đồng bộ lên Thời khóa biểu.
                </p>
              </div>
            </div>
          )}

          {conflictError && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-sm text-rose-800 dark:text-rose-200">
              <span className="material-symbols-outlined text-[20px] shrink-0 text-rose-600 dark:text-rose-400">
                event_busy
              </span>
              <div>
                <p className="font-bold">Trùng lịch hoặc dữ liệu lớp</p>
                <p className="text-xs mt-0.5 leading-relaxed">{conflictError}</p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
              <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Thông tin lớp học phần */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Khóa học <span className="text-rose-600">*</span>
              </label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                disabled={mode === 'edit'}
                required
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
              >
                <option value="">-- Chọn khóa học --</option>
                {courseOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {c.instructor ? `(GV: ${c.instructor})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Mã lớp học phần
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: HSK1-T246-01 (tự sinh nếu trống)"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Tên lớp học phần <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Ca Tối 2-4-6 (Nhóm A)"
                required
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Đợt khai giảng / Học kỳ
              </label>
              <input
                type="text"
                list="semester-suggestions-list"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="VD: HK1-2026"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <datalist id="semester-suggestions-list">
                {SEMESTER_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Giảng viên phụ trách
              </label>
              {isAdmin && (
                <ClassTeacherSelect
                  value={teacherId}
                  onChange={(id) => {
                    setTeacherId(id)
                    if (id !== initialTeacherId) setInstructorName('')
                    else setInstructorName(initialSchedule?.instructorName || '')
                  }}
                  courseInstructor={selectedCourse?.instructor}
                  currentName={initialSchedule?.instructorName}
                  className="mb-2 w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              )}
              {!(isAdmin && teacherId) && (
                <input
                  type="text"
                  value={instructorName}
                  readOnly={!isAdmin && Boolean(teacherId)}
                  onChange={(e) => setInstructorName(e.target.value)}
                  placeholder={
                    selectedCourse?.instructor
                      ? `Mặc định: ${selectedCourse.instructor}`
                      : 'Nhập tên giảng viên'
                  }
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
                />
              )}
            </div>
          </div>

          {/* Section 2: Lịch học & Khung giờ */}
          <div className="rounded-xl border border-outline-variant bg-surface-container/40 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Khung lịch học định kỳ
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SHIFT_OPTIONS.map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => handleShiftChange(sh)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      shiftType === sh
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {SHIFT_META[sh].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Weekdays */}
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-2">
                Chọn thứ trong tuần <span className="text-rose-600">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHIPS.map((day) => {
                  const active = selectedDayTokens.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDayChip(day)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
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

            {/* Start / End Time */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Giờ bắt đầu <span className="text-rose-600">*</span>
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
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
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Giờ kết thúc <span className="text-rose-600">*</span>
                </label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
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

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-on-surface-variant mr-1">
                Khung giờ nhanh:
              </span>
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setStartTime(p.start)
                    setEndTime(p.end)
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

            {/* Start / End Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Ngày khai giảng (từ ngày)
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Ngày kết thúc (đến ngày)
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Live Session Preview */}
            <div className="rounded-xl border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD]/60 dark:bg-[#143560]/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                  <span className="material-symbols-outlined text-[16px]">event_note</span>
                  <span>
                    Xem trước buổi học sẽ tạo ({previewResult.totalCount} buổi · Asia/Ho_Chi_Minh)
                  </span>
                </div>
                {previewResult.sessions.length > 10 && (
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

              {!startDate || !endDate ? (
                <p className="text-xs text-on-surface-variant">
                  Chọn <strong>Từ ngày</strong> và <strong>Đến ngày</strong> để xem trước danh sách các buổi học sẽ được sinh tự động.
                </p>
              ) : previewResult.totalCount === 0 ? (
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Không có buổi học nào khớp thứ đã chọn trong khoảng ngày này. Vui lòng kiểm tra lại ngày và thứ học.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {visiblePreview.map((s, idx) => (
                    <div
                      key={s.date}
                      className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/80 bg-surface px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-on-surface tabular-nums">
                        #{idx + 1} · {s.weekday}, {s.displayDate}
                      </span>
                      <span className="text-[11px] tabular-nums text-on-surface-variant">
                        {s.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Phòng học, Sĩ số, Trạng thái */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Phòng học / Hình thức
              </label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="VD: Online · Google Meet hoặc Phòng A201"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Link Google Meet / Zoom
              </label>
              <input
                type="url"
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Sĩ số tối đa
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={maxStudents}
                onChange={(e) => setMaxStudents(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Trạng thái vận hành
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ScheduleStatus)}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {STATUS_SELECT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Ghi chú học vụ
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Thông tin bổ sung về giáo trình, yêu cầu đầu vào hoặc lưu ý cho học viên..."
                className="w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container/30 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="schedule-drawer-form"
            disabled={submitting}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {submitting && (
              <span className="material-symbols-outlined text-[16px] animate-spin">
                progress_activity
              </span>
            )}
            {mode === 'create' ? 'Tạo lớp học phần' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>
  )
}
