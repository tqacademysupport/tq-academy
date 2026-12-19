'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { teachableCourses } from '@/lib/teachableCourses'
import {
  AdminScheduleItem,
  BatchCreateClassesResponse,
  CourseBrief,
  PreviewCodesResponse,
  SEMESTER_SUGGESTIONS,
  SHIFT_META,
  ShiftType,
  apiFetch,
  getTodayVnIso,
  invalidateAllScheduleCaches,
} from './types'
import ClassTeacherSelect from './ClassTeacherSelect'

interface BatchCreateClassesModalProps {
  open: boolean
  courses: CourseBrief[]
  defaultCourseId?: string
  defaultSemester?: string
  onClose: () => void
  onCreated: (created: AdminScheduleItem[], message: string) => void
}

const SHIFT_OPTIONS: ShiftType[] = ['TOI', 'SANG', 'CHIEU', 'CUOI_TUAN']

export default function BatchCreateClassesModal({
  open,
  courses,
  defaultCourseId = '',
  defaultSemester = 'HK1-2026',
  onClose,
  onCreated,
}: BatchCreateClassesModalProps) {
  const [coursesLoading, setCoursesLoading] = useState(false)
  const { role, user } = useRole()
  const isAdmin = role === 'ADMIN'
  const ownedCourses = useMemo(
    () => teachableCourses(courses, role, user?.id),
    [courses, role, user?.id]
  )
  const [teacherId, setTeacherId] = useState('')
  const [availableCourses, setAvailableCourses] = useState<CourseBrief[]>(ownedCourses)

  const [courseId, setCourseId] = useState<string>('')
  const [count, setCount] = useState<number>(2)
  const [semester, setSemester] = useState<string>(defaultSemester || 'HK1-2026')
  const [shiftType, setShiftType] = useState<ShiftType>('TOI')
  const [instructorName, setInstructorName] = useState<string>('')
  const [maxStudents, setMaxStudents] = useState<number>(30)
  const [startDate, setStartDate] = useState<string>(() => getTodayVnIso())
  const [room, setRoom] = useState<string>('Online · Google Meet')
  const [meetLink, setMeetLink] = useState<string>('')
  const [note, setNote] = useState<string>('')

  const [preview, setPreview] = useState<PreviewCodesResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Hydrate courses dynamically from DB if parent list is empty
  useEffect(() => {
    if (ownedCourses.length > 0) {
      setAvailableCourses(ownedCourses)
      return
    }
    if (!open) return
    let cancelled = false
    setCoursesLoading(true)
    apiFetch<any>('/api/courses?status=active')
      .then((res) => {
        if (cancelled) return
        const list: any[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
            ? res.items
            : Array.isArray(res?.courses)
              ? res.courses
              : []
        setAvailableCourses(
          teachableCourses(list, role, user?.id).map((c) => ({
            id: c.id,
            title: c.title,
            instructor: c.instructor,
            instructorId: c.instructorId,
            tag: c.tag,
            status: c.status,
          }))
        )
      })
      .catch(() => {
        // Keep existing list on error
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, ownedCourses, role, user?.id])

  // Reset form when modal opens
  useEffect(() => {
    if (!open) return
    const list = ownedCourses.length > 0 ? ownedCourses : availableCourses
    const pickedCourseId =
      (defaultCourseId && defaultCourseId !== 'ALL' && list.some((c) => c.id === defaultCourseId)
        ? defaultCourseId
        : list[0]?.id) || ''
    const pickedCourse = list.find((c) => c.id === pickedCourseId)
    setCourseId(pickedCourseId)
    setCount(2)
    setSemester(defaultSemester && defaultSemester !== 'ALL' ? defaultSemester : 'HK1-2026')
    setShiftType('TOI')
    setInstructorName('')
    setTeacherId('')
    setMaxStudents(30)
    setStartDate(getTodayVnIso())
    setRoom('Online · Google Meet')
    setMeetLink('')
    setNote('')
    setSubmitError(null)
    setPreviewError(null)
  }, [open, defaultCourseId, defaultSemester, ownedCourses]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-select first course if hydrated lazily
  useEffect(() => {
    if (!open || courseId || availableCourses.length === 0) return
    const first = availableCourses[0]
    setCourseId(first.id)
  }, [open, courseId, availableCourses])

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, submitting, onClose])

  const selectedCourse = useMemo(
    () => availableCourses.find((c) => c.id === courseId) || null,
    [availableCourses, courseId]
  )

  const loadPreviewCodes = useCallback(async (targetCourseId: string, targetCount: number) => {
    if (!targetCourseId || targetCount < 1) {
      setPreview(null)
      return
    }
    setPreviewLoading(true)
    setPreviewError(null)
    try {
      const params = new URLSearchParams({
        courseId: targetCourseId,
        count: String(targetCount),
      })
      const data = await apiFetch<PreviewCodesResponse>(
        `/api/admin/schedules/preview-codes?${params.toString()}`
      )
      setPreview(data)
    } catch (err) {
      setPreview(null)
      setPreviewError(
        err instanceof Error ? err.message : 'Không thể xem trước mã lớp nối tiếp.'
      )
    } finally {
      setPreviewLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open || !courseId) return
    const safeCount = Math.min(20, Math.max(1, Number.isFinite(count) ? Math.floor(count) : 1))
    const timer = window.setTimeout(() => {
      void loadPreviewCodes(courseId, safeCount)
    }, 150)
    return () => window.clearTimeout(timer)
  }, [open, courseId, count, loadPreviewCodes])

  if (!open) return null

  const handleCourseChange = (nextId: string) => {
    setCourseId(nextId)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!courseId) {
      setSubmitError('Vui lòng chọn khóa học để tạo lớp học phần.')
      return
    }
    const safeCount = Math.floor(Number(count))
    if (!Number.isInteger(safeCount) || safeCount < 1 || safeCount > 20) {
      setSubmitError('Số lượng lớp tạo mỗi đợt phải từ 1 đến 20 lớp.')
      return
    }
    const safeMax = Math.floor(Number(maxStudents))
    if (!Number.isInteger(safeMax) || safeMax < 1 || safeMax > 500) {
      setSubmitError('Sĩ số tối đa phải là số nguyên từ 1 đến 500 học viên.')
      return
    }
    if (meetLink.trim() && !/^https?:\/\//i.test(meetLink.trim())) {
      setSubmitError('Link phòng học trực tuyến phải bắt đầu bằng http:// hoặc https://.')
      return
    }

    setSubmitting(true)
    try {
      const res = await apiFetch<BatchCreateClassesResponse>('/api/admin/schedules/batch', {
        method: 'POST',
        body: {
          courseId,
          count: safeCount,
          semester: semester.trim() || 'HK1-2026',
          shiftType,
          instructorName: instructorName.trim(),
          ...(isAdmin && teacherId ? { teacherId } : {}),
          maxStudents: safeMax,
          startDate: startDate || undefined,
          room: room.trim() || 'Online · Google Meet',
          meetLink: meetLink.trim(),
          note: note.trim(),
        },
      })
      const createdList = Array.isArray(res?.created) ? res.created : []
      const codesText = createdList
        .map((c) => c.code || c.name)
        .filter(Boolean)
        .join(', ')
      invalidateAllScheduleCaches()
      onCreated(
        createdList,
        `Đã tạo thành công ${createdList.length || safeCount} lớp học phần nối tiếp${
          codesText ? `: ${codesText}` : ''
        }. Mở chi tiết lớp để lập lịch cả khóa.`
      )
      onClose()
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Không thể tạo lớp học phần. Vui lòng thử lại.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-create-classes-title"
    >
      <div
        className="fixed inset-0"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F5F0] dark:bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
              <span className="material-symbols-outlined text-[14px]">layers</span>
              Tạo nhiều lớp nối tiếp
            </div>
            <h2
              id="batch-create-classes-title"
              className="mt-1.5 text-lg font-bold text-on-surface"
            >
              Tạo lớp học phần
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Hệ thống tự động sinh mã lớp nối tiếp theo từng khóa học. Sau khi tạo, mở chi tiết lớp để lập lịch cả khóa.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {submitError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-3 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">error</span>
              <span>{submitError}</span>
            </div>
          )}

          {/* Course & Count */}
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px] gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Khóa học <span className="text-rose-500">*</span>
              </label>
              <select
                value={courseId}
                onChange={(e) => handleCourseChange(e.target.value)}
                required
                disabled={coursesLoading}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs sm:text-sm font-medium text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              >
                <option value="">
                  {coursesLoading ? 'Đang tải danh sách khóa học...' : '-- Chọn khóa học --'}
                </option>
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Số lớp muốn tạo <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                required
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-xs sm:text-sm font-bold tabular-nums text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
            </div>
          </div>

          {/* Live Code Preview Box */}
          <div className="rounded-xl border border-[#BBE4D5] dark:border-emerald-800/40 bg-[#E6F5F0]/55 dark:bg-emerald-950/25 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#146B34] dark:text-emerald-300">
                <span className="material-symbols-outlined text-[16px]">tag</span>
                <span>Mã lớp dự kiến ({preview?.nextCodes?.length || count} lớp)</span>
              </div>
              {preview?.coursePrefix && (
                <span className="rounded-md border border-[#146B34]/25 bg-white/80 dark:bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
                  Tiền tố: {preview.coursePrefix}
                </span>
              )}
            </div>

            {previewLoading ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: Math.min(count, 6) }).map((_, i) => (
                  <div
                    key={i}
                    className="h-7 w-24 rounded-lg bg-[#146B34]/15 dark:bg-emerald-500/20 animate-pulse"
                  />
                ))}
              </div>
            ) : previewError ? (
              <div className="flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                <span>{previewError}</span>
                <button
                  type="button"
                  onClick={() => void loadPreviewCodes(courseId, count)}
                  className="font-semibold underline hover:no-underline shrink-0"
                >
                  Thử lại
                </button>
              </div>
            ) : preview?.nextCodes && preview.nextCodes.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {preview.nextCodes.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#146B34]/30 dark:border-emerald-500/40 bg-white dark:bg-[#111822] px-2.5 py-1 font-mono text-xs font-bold text-[#146B34] dark:text-emerald-300 shadow-xs"
                  >
                    <span className="size-1.5 rounded-full bg-[#099F69]" />
                    {code}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Chọn khóa học để xem mã lớp nối tiếp dự kiến.
              </p>
            )}
          </div>

          {/* Instructor, Capacity, Start Date, Semester */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Giảng viên phụ trách
              </label>
              {isAdmin && (
                <ClassTeacherSelect
                  value={teacherId}
                  onChange={(id) => {
                    setTeacherId(id)
                    if (id) setInstructorName('')
                  }}
                  courseInstructor={selectedCourse?.instructor}
                  className="mb-2 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
                />
              )}
              {!(isAdmin && teacherId) && (
                <input
                  type="text"
                  value={instructorName}
                  onChange={(e) => setInstructorName(e.target.value)}
                  placeholder={selectedCourse?.instructor || 'Nhập tên giảng viên...'}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Sĩ số tối đa mỗi lớp <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={maxStudents}
                onChange={(e) => setMaxStudents(Number(e.target.value) || 30)}
                required
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm tabular-nums text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Ngày khai giảng dự kiến
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm tabular-nums text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Đợt khai giảng
              </label>
              <input
                type="text"
                list="batch-semester-suggestions"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="VD: HK1-2026"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
              <datalist id="batch-semester-suggestions">
                {SEMESTER_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Shift type */}
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1.5">
              Khung ca dự kiến
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SHIFT_OPTIONS.map((key) => {
                const meta = SHIFT_META[key]
                const active = shiftType === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setShiftType(key)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#146B34] bg-[#E6F5F0] dark:bg-emerald-950/50 text-[#146B34] dark:text-emerald-300'
                        : 'border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <div className="text-xs font-bold">{meta.label}</div>
                    <div className="text-[10px] opacity-80">{meta.timeHint}</div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Room & Meet link */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Phòng học / Hình thức
              </label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Online · Google Meet"
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Link Google Meet mặc định (tùy chọn)
              </label>
              <input
                type="url"
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1.5">
              Ghi chú nội bộ (tùy chọn)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú về lớp học phần, đối tượng học viên..."
              className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant bg-surface-container/30 px-5 py-3.5">
          <span className="text-[11px] text-on-surface-variant">
            Các lớp mới sẽ ở trạng thái <strong>Chưa lập lịch</strong> cho tới khi bạn lập lịch cả khóa.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs sm:text-sm font-semibold text-on-surface hover:bg-surface-container"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !courseId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <span className="material-symbols-outlined text-[16px] animate-spin">
                  progress_activity
                </span>
              ) : (
                <span className="material-symbols-outlined text-[17px]">add_circle</span>
              )}
              {submitting ? 'Đang tạo lớp...' : `Tạo ${count} lớp học phần`}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
