'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  AdminScheduleItem,
  ApiError,
  PlanSessionsPreviewResponse,
  PlanSessionsSaveResponse,
  PlanSessionsWeekdayInput,
  PlannedSessionItem,
  QuickSessionConflict,
  TIME_PRESETS,
  apiFetch,
  formatDateVi,
  getTodayVnIso,
  getWeekdayViFromIso,
  invalidateAllScheduleCaches,
  parseDaysToJsWeekdays,
  parseTimeRange,
} from './types'

interface FullCoursePlanModalProps {
  open: boolean
  schedule: AdminScheduleItem
  onClose: () => void
  onSaved: (result: PlanSessionsSaveResponse, message: string) => void
}

const WEEKDAY_ITEMS: { day: number; label: string; short: string }[] = [
  { day: 1, label: 'Thứ 2', short: 'T2' },
  { day: 2, label: 'Thứ 3', short: 'T3' },
  { day: 3, label: 'Thứ 4', short: 'T4' },
  { day: 4, label: 'Thứ 5', short: 'T5' },
  { day: 5, label: 'Thứ 6', short: 'T6' },
  { day: 6, label: 'Thứ 7', short: 'T7' },
  { day: 0, label: 'Chủ nhật', short: 'CN' },
]

interface WeekdaySlotConfig {
  enabled: boolean
  startTime: string
  endTime: string
}

function buildInitialSlots(schedule: AdminScheduleItem): Record<number, WeekdaySlotConfig> {
  const { start, end } = parseTimeRange(schedule.time || '19:30 - 21:30')
  const parsedDays = parseDaysToJsWeekdays(schedule.days || '')
  const activeSet = new Set<number>(parsedDays.length > 0 ? parsedDays : [1, 3, 5])

  // Check if scheduleConfig JSON has saved per-weekday times
  const savedByDay = new Map<number, { startTime: string; endTime: string }>()
  if (schedule.scheduleConfig) {
    try {
      const cfg = JSON.parse(schedule.scheduleConfig)
      if (Array.isArray(cfg?.weekdays) && cfg.weekdays.length > 0) {
        activeSet.clear()
        for (const w of cfg.weekdays) {
          const d = Number(w.day)
          if (Number.isInteger(d) && d >= 0 && d <= 6) {
            activeSet.add(d)
            savedByDay.set(d, {
              startTime: w.startTime || start,
              endTime: w.endTime || end,
            })
          }
        }
      }
    } catch {
      // Ignore malformed scheduleConfig
    }
  }

  const result: Record<number, WeekdaySlotConfig> = {}
  for (const item of WEEKDAY_ITEMS) {
    const saved = savedByDay.get(item.day)
    result[item.day] = {
      enabled: activeSet.has(item.day),
      startTime: saved?.startTime || start,
      endTime: saved?.endTime || end,
    }
  }
  return result
}

export default function FullCoursePlanModal({
  open,
  schedule,
  onClose,
  onSaved,
}: FullCoursePlanModalProps) {
  const [startDate, setStartDate] = useState<string>(() => schedule.startDate || getTodayVnIso())
  const [totalSessions, setTotalSessions] = useState<number>(() =>
    schedule.totalSessions && schedule.totalSessions > 0 ? schedule.totalSessions : 15
  )
  const [meetLink, setMeetLink] = useState<string>(() => schedule.meetLink || '')
  const [room, setRoom] = useState<string>(() => schedule.room || 'Online · Google Meet')
  const [weekdaySlots, setWeekdaySlots] = useState<Record<number, WeekdaySlotConfig>>(() =>
    buildInitialSlots(schedule)
  )
  const [holidays, setHolidays] = useState<string[]>([])
  const [holidayInput, setHolidayInput] = useState<string>('')

  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [sessions, setSessions] = useState<PlannedSessionItem[]>([])
  const [hasPreviewed, setHasPreviewed] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<QuickSessionConflict[]>([])

  // Reset whenever modal opens for a schedule
  useEffect(() => {
    if (!open) return
    setStartDate(schedule.startDate || getTodayVnIso())
    setTotalSessions(
      schedule.totalSessions && schedule.totalSessions > 0
        ? schedule.totalSessions
        : schedule.sessionCount && schedule.sessionCount > 0
          ? schedule.sessionCount
          : 15
    )
    setMeetLink(schedule.meetLink || '')
    setRoom(schedule.room || 'Online · Google Meet')
    setWeekdaySlots(buildInitialSlots(schedule))

    let initialHolidays: string[] = []
    if (schedule.scheduleConfig) {
      try {
        const cfg = JSON.parse(schedule.scheduleConfig)
        if (Array.isArray(cfg?.holidays)) {
          initialHolidays = cfg.holidays.filter((h: any) => typeof h === 'string' && h.length >= 10)
        }
      } catch {
        // ignore
      }
    }
    setHolidays(initialHolidays)
    setHolidayInput('')
    setSessions([])
    setHasPreviewed(false)
    setPreviewError(null)
    setSaveError(null)
    setConflicts([])
  }, [open, schedule])

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, saving, onClose])

  const selectedWeekdays = useMemo<PlanSessionsWeekdayInput[]>(() => {
    return WEEKDAY_ITEMS.filter((item) => weekdaySlots[item.day]?.enabled).map((item) => ({
      day: item.day,
      startTime: weekdaySlots[item.day].startTime,
      endTime: weekdaySlots[item.day].endTime,
    }))
  }, [weekdaySlots])

  if (!open) return null

  const toggleDay = (day: number) => {
    setWeekdaySlots((prev) => ({
      ...prev,
      [day]: { ...prev[day], enabled: !prev[day].enabled },
    }))
  }

  const updateDayTime = (day: number, field: 'startTime' | 'endTime', value: string) => {
    setWeekdaySlots((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }))
  }

  const applyPresetToAllEnabled = (start: string, end: string) => {
    setWeekdaySlots((prev) => {
      const next = { ...prev }
      for (const item of WEEKDAY_ITEMS) {
        if (next[item.day].enabled) {
          next[item.day] = { ...next[item.day], startTime: start, endTime: end }
        }
      }
      return next
    })
  }

  const addHoliday = () => {
    const clean = holidayInput.trim().slice(0, 10)
    if (!clean) return
    if (!holidays.includes(clean)) {
      setHolidays((prev) => [...prev, clean].sort())
    }
    setHolidayInput('')
  }

  const removeHoliday = (iso: string) => {
    setHolidays((prev) => prev.filter((h) => h !== iso))
  }

  const validatePlanConfig = (): string | null => {
    if (!startDate) return 'Vui lòng chọn ngày bắt đầu.'
    if (!Number.isInteger(totalSessions) || totalSessions < 1 || totalSessions > 120) {
      return 'Tổng số buổi học phải từ 1 đến 120 buổi.'
    }
    if (selectedWeekdays.length === 0) {
      return 'Vui lòng chọn ít nhất 1 thứ học trong tuần.'
    }
    for (const w of selectedWeekdays) {
      if (!w.startTime || !w.endTime || w.endTime <= w.startTime) {
        const label = WEEKDAY_ITEMS.find((i) => i.day === w.day)?.label || `Thứ ${w.day + 1}`
        return `Giờ kết thúc của ${label} phải lớn hơn giờ bắt đầu.`
      }
    }
    if (meetLink.trim() && !/^https?:\/\//i.test(meetLink.trim())) {
      return 'Link Google Meet phải bắt đầu bằng http:// hoặc https://.'
    }
    return null
  }

  const handleGeneratePreview = async () => {
    setPreviewError(null)
    setSaveError(null)
    setConflicts([])

    const validationError = validatePlanConfig()
    if (validationError) {
      setPreviewError(validationError)
      return
    }

    setPreviewLoading(true)
    try {
      const data = await apiFetch<PlanSessionsPreviewResponse>(
        `/api/admin/schedules/${encodeURIComponent(schedule.id)}/plan-sessions/preview`,
        {
          method: 'POST',
          body: {
            startDate,
            weekdays: selectedWeekdays,
            totalSessions,
            holidays,
            meetLink: meetLink.trim(),
            room: room.trim() || 'Online · Google Meet',
          },
        }
      )
      const list = Array.isArray(data?.sessions) ? data.sessions : []
      setSessions(
        list.map((s, idx) => ({
          ...s,
          sessionNumber: s.sessionNumber ?? idx + 1,
          title: s.title || `Buổi ${idx + 1}`,
          sessionDate: (s.sessionDate || '').slice(0, 10),
          startTime: s.startTime || parseTimeRange(s.time || '').start,
          endTime: s.endTime || parseTimeRange(s.time || '').end,
          meetLink: s.meetLink ?? meetLink.trim(),
          room: s.room ?? (room.trim() || 'Online · Google Meet'),
          isCustomEdited: Boolean(s.isCustomEdited),
        }))
      )
      setConflicts(Array.isArray(data?.conflicts) ? data.conflicts : [])
      setHasPreviewed(true)
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Không thể tạo bản xem trước lộ trình buổi học.'
      )
    } finally {
      setPreviewLoading(false)
    }
  }

  const updateSessionField = (
    idx: number,
    field: 'sessionDate' | 'startTime' | 'endTime' | 'title' | 'meetLink',
    value: string
  ) => {
    setSessions((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              [field]: value,
              weekday:
                field === 'sessionDate' && value ? getWeekdayViFromIso(value) : item.weekday,
              isCustomEdited: true,
            }
          : item
      )
    )
  }

  const handleSaveSessions = async () => {
    setSaveError(null)
    setConflicts([])

    if (sessions.length === 0) {
      setSaveError('Vui lòng bấm "Xem trước lộ trình" để tạo danh sách buổi học trước khi lưu.')
      return
    }
    for (let i = 0; i < sessions.length; i += 1) {
      const s = sessions[i]
      if (!s.sessionDate) {
        setSaveError(`Buổi ${s.sessionNumber || i + 1} chưa có ngày học.`)
        return
      }
      if (!s.startTime || !s.endTime || s.endTime <= s.startTime) {
        setSaveError(`Buổi ${s.sessionNumber || i + 1} có khung giờ không hợp lệ.`)
        return
      }
    }

    setSaving(true)
    try {
      const normalizedSessions = sessions.map((s, idx) => ({
        sessionNumber: s.sessionNumber || idx + 1,
        title: s.title.trim() || `Buổi ${idx + 1}`,
        sessionDate: s.sessionDate.slice(0, 10),
        startTime: s.startTime,
        endTime: s.endTime,
        meetLink: (s.meetLink ?? meetLink).trim(),
        room: (s.room ?? room).trim() || 'Online · Google Meet',
        note: s.note || '',
        isCustomEdited: Boolean(s.isCustomEdited),
      }))

      const res = await apiFetch<PlanSessionsSaveResponse>(
        `/api/admin/schedules/${encodeURIComponent(schedule.id)}/plan-sessions`,
        {
          method: 'POST',
          body: {
            startDate: normalizedSessions[0]?.sessionDate || startDate,
            weekdays: selectedWeekdays,
            totalSessions: normalizedSessions.length,
            holidays,
            meetLink: meetLink.trim(),
            room: room.trim() || 'Online · Google Meet',
            sessions: normalizedSessions,
          },
        }
      )

      invalidateAllScheduleCaches()
      onSaved(
        res,
        `Đã lưu lịch cả khóa (${normalizedSessions.length} buổi) cho lớp ${
          schedule.code || schedule.name
        }.`
      )
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const conflictList: QuickSessionConflict[] = Array.isArray(err.data?.conflicts)
          ? err.data.conflicts
          : err.data?.conflict
            ? [err.data.conflict]
            : []
        setConflicts(conflictList)
        setSaveError(
          err.message ||
            'Phát hiện trùng lịch với lớp khác cùng giảng viên hoặc phòng học. Vui lòng điều chỉnh buổi bị trùng.'
        )
      } else {
        setSaveError(
          err instanceof Error ? err.message : 'Không thể lưu lịch cả khóa. Vui lòng thử lại.'
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const firstDate = sessions[0]?.sessionDate
  const lastDate = sessions[sessions.length - 1]?.sessionDate

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="full-course-plan-title"
    >
      <div
        className="fixed inset-0"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#146B34]/30 bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-xs font-bold text-[#146B34] dark:text-emerald-300">
                {schedule.code || 'LHP'}
              </span>
              <span className="text-xs font-semibold text-on-surface-variant truncate">
                {schedule.course?.title || schedule.name}
              </span>
            </div>
            <h2
              id="full-course-plan-title"
              className="mt-1 text-lg font-bold text-on-surface"
            >
              Lập lịch cả khóa ({totalSessions} buổi)
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Chọn ngày khai giảng, các thứ học kèm khung giờ riêng từng thứ, ngày nghỉ bỏ qua, xem trước đủ Buổi 1..Buổi N và sửa trực tiếp từng buổi trước khi lưu.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Step 1: Configuration Card */}
          <div className="rounded-2xl border border-outline-variant bg-surface-container/30 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#146B34] dark:text-emerald-300">
                1. Cấu hình khung lịch tự động
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-on-surface-variant">Áp nhanh giờ:</span>
                {TIME_PRESETS.slice(0, 4).map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPresetToAllEnabled(p.start, p.end)}
                    className="rounded-md border border-outline-variant bg-surface px-2 py-0.5 text-[11px] font-semibold text-on-surface hover:border-[#146B34] hover:text-[#146B34] transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Ngày bắt đầu <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm tabular-nums text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Tổng số buổi học <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={totalSessions}
                  onChange={(e) =>
                    setTotalSessions(Math.max(1, Math.min(120, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs sm:text-sm font-bold tabular-nums text-on-surface focus:border-[#146B34] focus:ring-1 focus:ring-[#146B34]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Link Google Meet chung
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

            {/* Weekdays picker + per-weekday start/end times */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-on-surface">
                Chọn các thứ học &amp; giờ bắt đầu – kết thúc riêng từng thứ{' '}
                <span className="text-rose-500">*</span>
              </label>

              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_ITEMS.map((item) => {
                  const active = weekdaySlots[item.day]?.enabled
                  return (
                    <button
                      key={item.day}
                      type="button"
                      onClick={() => toggleDay(item.day)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[#146B34] bg-[#146B34] text-white'
                          : 'border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  )
                })}
              </div>

              {selectedWeekdays.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                  {WEEKDAY_ITEMS.filter((item) => weekdaySlots[item.day]?.enabled).map((item) => {
                    const slot = weekdaySlots[item.day]
                    return (
                      <div
                        key={item.day}
                        className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface px-3 py-2"
                      >
                        <span className="text-xs font-bold text-[#146B34] dark:text-emerald-300 shrink-0 w-16">
                          {item.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            aria-label={`Giờ bắt đầu ${item.label}`}
                            value={slot.startTime}
                            onChange={(e) => updateDayTime(item.day, 'startTime', e.target.value)}
                            className="rounded-lg border border-outline-variant bg-surface-container/40 px-2 py-1 text-xs font-semibold tabular-nums text-on-surface"
                          />
                          <span className="text-xs text-on-surface-variant">–</span>
                          <input
                            type="time"
                            aria-label={`Giờ kết thúc ${item.label}`}
                            value={slot.endTime}
                            onChange={(e) => updateDayTime(item.day, 'endTime', e.target.value)}
                            className="rounded-lg border border-outline-variant bg-surface-container/40 px-2 py-1 text-xs font-semibold tabular-nums text-on-surface"
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Holidays skip list */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-on-surface">
                Ngày nghỉ bỏ qua (lễ, nghỉ đột xuất — tự động lùi để đủ {totalSessions} buổi)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={holidayInput}
                  onChange={(e) => setHolidayInput(e.target.value)}
                  className="rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs tabular-nums text-on-surface"
                />
                <button
                  type="button"
                  onClick={addHoliday}
                  disabled={!holidayInput}
                  className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]">event_busy</span>
                  Thêm ngày nghỉ
                </button>

                {holidays.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {holidays.map((iso) => (
                      <span
                        key={iso}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 tabular-nums"
                      >
                        {formatDateVi(iso)}
                        <button
                          type="button"
                          onClick={() => removeHoliday(iso)}
                          aria-label={`Xóa ngày nghỉ ${formatDateVi(iso)}`}
                          className="ml-0.5 hover:text-rose-600"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {previewError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                {previewError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-on-surface-variant">
                Bấm xem trước để sinh đủ Buổi 1..Buổi {totalSessions} kèm chủ đề giáo trình của khóa học.
              </span>
              <button
                type="button"
                disabled={previewLoading}
                onClick={handleGeneratePreview}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3385F0] hover:bg-[#2B71CC] px-4 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
              >
                {previewLoading ? (
                  <span className="material-symbols-outlined text-[16px] animate-spin">
                    progress_activity
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                )}
                {previewLoading
                  ? 'Đang tạo xem trước...'
                  : hasPreviewed
                    ? `Tạo lại xem trước (${totalSessions} buổi)`
                    : `Xem trước đủ ${totalSessions} buổi`}
              </button>
            </div>
          </div>

          {/* Conflict / Save Error Alert */}
          {(saveError || conflicts.length > 0) && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 space-y-2 text-xs text-rose-800 dark:text-rose-200">
              <div className="flex items-start gap-2 font-bold">
                <span className="material-symbols-outlined text-[18px] shrink-0 text-rose-600 dark:text-rose-400">
                  warning
                </span>
                <span>{saveError || 'Phát hiện xung đột lịch học'}</span>
              </div>
              {conflicts.length > 0 && (
                <ul className="list-disc pl-6 space-y-1 text-rose-700 dark:text-rose-300">
                  {conflicts.map((c, idx) => (
                    <li key={idx}>
                      {c.date ? <strong>{formatDateVi(c.date)}</strong> : null}
                      {c.time ? ` (${c.time})` : ''} — trùng với lớp{' '}
                      <strong>
                        {c.code ? `[${c.code}] ` : ''}
                        {c.name || c.scheduleId}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Step 2: Editable Preview List */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  2. Danh sách buổi học ({sessions.length} buổi) — Có thể sửa trực tiếp từng buổi
                </h3>
                {firstDate && lastDate && (
                  <p className="text-[11px] text-on-surface-variant mt-0.5 tabular-nums">
                    Dự kiến từ <strong>{formatDateVi(firstDate)}</strong> đến{' '}
                    <strong>{formatDateVi(lastDate)}</strong>
                  </p>
                )}
              </div>
            </div>

            {previewLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-xl border border-outline-variant bg-surface-container/50 animate-pulse"
                  />
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container/20 p-8 text-center space-y-1.5">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant/60">
                  event_note
                </span>
                <p className="text-sm font-semibold text-on-surface">
                  Chưa có danh sách buổi học xem trước
                </p>
                <p className="text-xs text-on-surface-variant">
                  Thiết lập ngày bắt đầu, các thứ học và số buổi ở trên, sau đó bấm{' '}
                  <strong>Xem trước đủ {totalSessions} buổi</strong>.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline-variant bg-surface-container/60 text-[11px] font-bold uppercase text-on-surface-variant">
                    <tr>
                      <th className="px-3 py-2.5 w-20">Buổi</th>
                      <th className="px-3 py-2.5 w-44">Ngày học</th>
                      <th className="px-3 py-2.5 w-48">Giờ bắt đầu – kết thúc</th>
                      <th className="px-3 py-2.5">Chủ đề lộ trình</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {sessions.map((sess, idx) => {
                      const weekday = sess.sessionDate
                        ? getWeekdayViFromIso(sess.sessionDate)
                        : sess.weekday || ''
                      return (
                        <tr
                          key={sess.id || `session-${idx}`}
                          className={
                            sess.isCustomEdited
                              ? 'bg-[#E6F5F0]/35 dark:bg-emerald-950/15'
                              : 'hover:bg-surface-container/30'
                          }
                        >
                          <td className="px-3 py-2 align-middle">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-[#146B34] dark:text-emerald-300 tabular-nums">
                                Buổi {sess.sessionNumber || idx + 1}
                              </span>
                              {sess.isCustomEdited && (
                                <span className="text-[10px] font-semibold text-[#2B71CC] dark:text-[#7DB1F5]">
                                  Đã chỉnh
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="date"
                                value={sess.sessionDate}
                                onChange={(e) =>
                                  updateSessionField(idx, 'sessionDate', e.target.value)
                                }
                                className="w-[132px] rounded-lg border border-outline-variant bg-surface px-2 py-1 text-xs tabular-nums text-on-surface focus:border-[#146B34]"
                              />
                              <span className="text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
                                {weekday}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <div className="flex items-center gap-1">
                              <input
                                type="time"
                                value={sess.startTime}
                                onChange={(e) =>
                                  updateSessionField(idx, 'startTime', e.target.value)
                                }
                                className="rounded-lg border border-outline-variant bg-surface px-2 py-1 text-xs tabular-nums text-on-surface focus:border-[#146B34]"
                              />
                              <span className="text-on-surface-variant">–</span>
                              <input
                                type="time"
                                value={sess.endTime}
                                onChange={(e) =>
                                  updateSessionField(idx, 'endTime', e.target.value)
                                }
                                className="rounded-lg border border-outline-variant bg-surface px-2 py-1 text-xs tabular-nums text-on-surface focus:border-[#146B34]"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            <input
                              type="text"
                              value={sess.title}
                              onChange={(e) => updateSessionField(idx, 'title', e.target.value)}
                              placeholder={`Chủ đề buổi ${sess.sessionNumber || idx + 1}`}
                              className="w-full min-w-[200px] rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs text-on-surface focus:border-[#146B34]"
                            />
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

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant bg-surface-container/30 px-5 py-3.5">
          <span className="text-[11px] text-on-surface-variant">
            Lưu lịch cả khóa sẽ cập nhật lớp sang trạng thái <strong>Lịch nháp</strong> (hoặc giữ <strong>Đã công bố</strong> nếu lớp đã công bố).
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs sm:text-sm font-semibold text-on-surface hover:bg-surface-container"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || sessions.length === 0}
              onClick={handleSaveSessions}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {saving ? (
                <span className="material-symbols-outlined text-[16px] animate-spin">
                  progress_activity
                </span>
              ) : (
                <span className="material-symbols-outlined text-[17px]">save</span>
              )}
              {saving ? 'Đang lưu lịch...' : `Lưu lịch ${sessions.length} buổi`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
