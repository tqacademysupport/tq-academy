'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/lib/constants'
import {
  StudentTimetableCourse,
  StudentTimetableResponse,
  TimetableSession,
  addDaysIso,
  apiFetch,
  formatDateVi,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  getTodayVnIso,
  getWeekdayViFromIso,
  parseIsoDateUtc,
  parseTimeRange,
} from './types'

type TimelineRangeDays = 7 | 30

interface MonthCell {
  iso: string
  day: number
  inMonth: boolean
}

const WEEKDAY_SHORT_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const
const TIMELINE_INITIAL_LIMIT = 4
const MAX_API_SPAN_DAYS = 119

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function getYearMonthFromIso(iso: string): { year: number; month: number } {
  const [y, m] = iso.slice(0, 10).split('-').map((part) => parseInt(part, 10))
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : 1,
  }
}

function getMonthBoundsIso(year: number, month: number): { monthStart: string; monthEnd: string } {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    monthStart: `${year}-${pad2(month)}-01`,
    monthEnd: `${year}-${pad2(month)}-${pad2(lastDay)}`,
  }
}

function diffDaysIso(startIso: string, endIso: string): number {
  const startMs = parseIsoDateUtc(startIso).getTime()
  const endMs = parseIsoDateUtc(endIso).getTime()
  return Math.round((endMs - startMs) / 86_400_000)
}

function buildMonthGrid(year: number, month: number): MonthCell[] {
  const { monthStart } = getMonthBoundsIso(year, month)
  const firstDate = parseIsoDateUtc(monthStart)
  const jsDay = firstDate.getUTCDay() // 0 = Sun, 1 = Mon, ... 6 = Sat
  const leadingDays = jsDay === 0 ? 6 : jsDay - 1
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7
  const gridStartIso = addDaysIso(monthStart, -leadingDays)

  const cells: MonthCell[] = []
  for (let i = 0; i < totalCells; i += 1) {
    const iso = addDaysIso(gridStartIso, i)
    const { year: cy, month: cm } = getYearMonthFromIso(iso)
    const dayNum = parseInt(iso.slice(8, 10), 10)
    cells.push({
      iso,
      day: dayNum,
      inMonth: cy === year && cm === month,
    })
  }
  return cells
}

function getSessionKey(sess: TimetableSession, fallbackIdx?: number): string {
  return (
    sess.id ||
    sess.key ||
    sess.sessionId ||
    `${sess.scheduleId}_${getSessionDateIso(sess)}_${sess.time || ''}_${fallbackIdx ?? 0}`
  )
}

function formatSessionTimeRange(sess: TimetableSession): string {
  if (sess.startTime && sess.endTime) {
    return `${sess.startTime}–${sess.endTime}`
  }
  if (sess.time) {
    const cleaned = sess.time.replace(/\s*[-–]\s*/g, '–').trim()
    return cleaned
  }
  return '—'
}

function getSessionSortTime(sess: TimetableSession): string {
  if (sess.startTime) return sess.startTime
  if (sess.time) return parseTimeRange(sess.time).start
  return '99:99'
}

function compareSessions(a: TimetableSession, b: TimetableSession): number {
  const dateDiff = getSessionDateIso(a).localeCompare(getSessionDateIso(b))
  if (dateDiff !== 0) return dateDiff
  const timeDiff = getSessionSortTime(a).localeCompare(getSessionSortTime(b))
  if (timeDiff !== 0) return timeDiff
  return getSessionKey(a).localeCompare(getSessionKey(b))
}

function mergeUniqueSessions(lists: TimetableSession[][]): TimetableSession[] {
  const seen = new Map<string, TimetableSession>()
  for (const list of lists) {
    for (const item of list) {
      const key = getSessionKey(item)
      if (!seen.has(key)) {
        seen.set(key, item)
      }
    }
  }
  return Array.from(seen.values()).sort(compareSessions)
}

function isStatusBadgeVisible(kind: ReturnType<typeof getSessionBadgeInfo>['kind']): boolean {
  return kind === 'RESCHEDULED' || kind === 'MAKEUP' || kind === 'CANCELLED'
}

export default function StudentDashboardSchedule() {
  const initialToday = useMemo(() => getTodayVnIso(), [])
  const initialYm = useMemo(() => getYearMonthFromIso(initialToday), [initialToday])

  const [todayIso, setTodayIso] = useState<string>(initialToday)
  const [rangeDays, setRangeDays] = useState<TimelineRangeDays>(7)
  const [selectedCourseId, setSelectedCourseId] = useState<string>('ALL')
  const [viewYear, setViewYear] = useState<number>(initialYm.year)
  const [viewMonth, setViewMonth] = useState<number>(initialYm.month)
  const [selectedDate, setSelectedDate] = useState<string>(initialToday)
  const [showAllTimeline, setShowAllTimeline] = useState<boolean>(false)
  const [detailSession, setDetailSession] = useState<TimetableSession | null>(null)

  const [data, setData] = useState<StudentTimetableResponse | null>(null)
  const [courseNextSession, setCourseNextSession] = useState<{
    courseId: string
    session: TimetableSession | null
  } | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loaded, setLoaded] = useState<boolean>(false)
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const requestSeqRef = useRef<number>(0)
  const loadedRef = useRef<boolean>(false)

  const timelineStart = todayIso
  const timelineEnd = useMemo(() => addDaysIso(todayIso, rangeDays), [todayIso, rangeDays])
  const { monthStart, monthEnd } = useMemo(
    () => getMonthBoundsIso(viewYear, viewMonth),
    [viewYear, viewMonth]
  )

  const fetchTimetable = useCallback(async () => {
    const seq = ++requestSeqRef.current
    if (!loadedRef.current) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }
    setError(null)

    try {
      const unionStart = timelineStart < monthStart ? timelineStart : monthStart
      const unionEnd = timelineEnd > monthEnd ? timelineEnd : monthEnd
      const spanDays = diffDaysIso(unionStart, unionEnd)

      let mergedResponse: StudentTimetableResponse

      if (spanDays <= MAX_API_SPAN_DAYS) {
        mergedResponse = await apiFetch<StudentTimetableResponse>(
          `/api/academic/my-timetable?startDate=${encodeURIComponent(unionStart)}&endDate=${encodeURIComponent(unionEnd)}`
        )
      } else {
        const [timelineRes, monthRes] = await Promise.all([
          apiFetch<StudentTimetableResponse>(
            `/api/academic/my-timetable?startDate=${encodeURIComponent(timelineStart)}&endDate=${encodeURIComponent(timelineEnd)}`
          ),
          apiFetch<StudentTimetableResponse>(
            `/api/academic/my-timetable?startDate=${encodeURIComponent(monthStart)}&endDate=${encodeURIComponent(monthEnd)}`
          ),
        ])
        mergedResponse = {
          ...timelineRes,
          sessions: mergeUniqueSessions([timelineRes.sessions || [], monthRes.sessions || []]),
        }
      }

      if (seq !== requestSeqRef.current) return

      setData(mergedResponse)
      loadedRef.current = true
      setLoaded(true)

      if (mergedResponse.today && mergedResponse.today !== todayIso) {
        const serverToday = mergedResponse.today.slice(0, 10)
        setTodayIso(serverToday)
        setSelectedDate((prev) => (prev === todayIso ? serverToday : prev))
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải lịch học của bạn. Vui lòng thử lại.'
      )
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [timelineStart, timelineEnd, monthStart, monthEnd, todayIso])

  useEffect(() => {
    void fetchTimetable()
  }, [fetchTimetable])

  // Keep course-filtered nextSession accurate only when student picks a specific course with 0 sessions in the current window
  useEffect(() => {
    if (selectedCourseId === 'ALL' || !loaded) {
      setCourseNextSession(null)
      return
    }
    const hasSessionInRange = (data?.sessions || []).some((s) => {
      const dateIso = getSessionDateIso(s)
      return s.courseId === selectedCourseId && dateIso >= timelineStart && dateIso <= timelineEnd
    })
    if (hasSessionInRange) {
      setCourseNextSession(null)
      return
    }
    if (data?.nextSession && data.nextSession.courseId === selectedCourseId) {
      setCourseNextSession({ courseId: selectedCourseId, session: data.nextSession })
      return
    }

    let cancelled = false
    const checkCourseNext = async () => {
      try {
        const res = await apiFetch<StudentTimetableResponse>(
          `/api/academic/my-timetable?startDate=${encodeURIComponent(timelineStart)}&endDate=${encodeURIComponent(timelineEnd)}&courseId=${encodeURIComponent(selectedCourseId)}`
        )
        if (!cancelled) {
          setCourseNextSession({
            courseId: selectedCourseId,
            session: res.nextSession || null,
          })
        }
      } catch {
        // Silent fallback: client-side filtered sessions already cover the loaded window
      }
    }
    void checkCourseNext()
    return () => {
      cancelled = true
    }
  }, [selectedCourseId, loaded, data?.sessions, data?.nextSession, timelineStart, timelineEnd])

  // Reset expanded timeline when changing filter scope
  useEffect(() => {
    setShowAllTimeline(false)
  }, [rangeDays, selectedCourseId])

  // Close session detail modal on Escape
  useEffect(() => {
    if (!detailSession) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailSession(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [detailSession])

  // Course filter options (server `courses` + fallback derived from notices/sessions)
  const courseOptions = useMemo<StudentTimetableCourse[]>(() => {
    const map = new Map<string, StudentTimetableCourse>()
    for (const c of data?.courses || []) {
      if (c.courseId && !map.has(c.courseId)) {
        map.set(c.courseId, c)
      }
    }
    for (const s of data?.sessions || []) {
      if (s.courseId && !map.has(s.courseId)) {
        map.set(s.courseId, {
          courseId: s.courseId,
          courseTitle: s.courseTitle,
          instructor: getSessionInstructor(s),
        })
      }
    }
    for (const u of data?.unassignedCourses || []) {
      if (u.courseId && !map.has(u.courseId)) {
        map.set(u.courseId, {
          courseId: u.courseId,
          courseTitle: u.courseTitle,
          instructor: u.instructor,
        })
      }
    }
    for (const u of data?.unpublishedCourses || []) {
      if (u.courseId && !map.has(u.courseId)) {
        map.set(u.courseId, {
          courseId: u.courseId,
          courseTitle: u.courseTitle,
          instructor: u.instructor,
        })
      }
    }
    return Array.from(map.values())
  }, [data])

  // Shared filtered sessions for BOTH Timeline and Monthly Calendar
  const filteredSessions = useMemo(() => {
    const all = data?.sessions || []
    const list =
      selectedCourseId === 'ALL'
        ? all
        : all.filter((s) => s.courseId === selectedCourseId)
    return [...list].sort(compareSessions)
  }, [data?.sessions, selectedCourseId])

  const filteredUnassigned = useMemo(() => {
    const list = data?.unassignedCourses || []
    if (selectedCourseId === 'ALL') return list
    return list.filter((c) => c.courseId === selectedCourseId)
  }, [data?.unassignedCourses, selectedCourseId])

  const filteredUnpublished = useMemo(() => {
    const list = data?.unpublishedCourses || []
    if (selectedCourseId === 'ALL') return list
    return list.filter((c) => c.courseId === selectedCourseId)
  }, [data?.unpublishedCourses, selectedCourseId])

  // Timeline sessions within [todayIso, todayIso + rangeDays]
  const timelineSessions = useMemo(() => {
    return filteredSessions.filter((sess) => {
      const dateIso = getSessionDateIso(sess)
      return dateIso >= timelineStart && dateIso <= timelineEnd
    })
  }, [filteredSessions, timelineStart, timelineEnd])

  const visibleTimelineSessions = useMemo(() => {
    if (showAllTimeline) return timelineSessions
    return timelineSessions.slice(0, TIMELINE_INITIAL_LIMIT)
  }, [timelineSessions, showAllTimeline])

  const remainingTimelineCount = Math.max(
    0,
    timelineSessions.length - visibleTimelineSessions.length
  )

  const groupedTimeline = useMemo(() => {
    const groups: { dateIso: string; label: string; isToday: boolean; items: TimetableSession[] }[] =
      []
    const byDate = new Map<string, TimetableSession[]>()
    for (const sess of visibleTimelineSessions) {
      const dateIso = getSessionDateIso(sess)
      const existing = byDate.get(dateIso)
      if (existing) {
        existing.push(sess)
      } else {
        byDate.set(dateIso, [sess])
      }
    }
    for (const [dateIso, items] of byDate.entries()) {
      groups.push({
        dateIso,
        label: `${getWeekdayViFromIso(dateIso)}, ${formatDateVi(dateIso)}`,
        isToday: dateIso === todayIso,
        items,
      })
    }
    return groups
  }, [visibleTimelineSessions, todayIso])

  // Next session respecting course filter
  const effectiveNextSession = useMemo<TimetableSession | null>(() => {
    if (selectedCourseId === 'ALL') {
      return data?.nextSession || null
    }
    if (courseNextSession && courseNextSession.courseId === selectedCourseId) {
      return courseNextSession.session
    }
    if (data?.nextSession && data.nextSession.courseId === selectedCourseId) {
      return data.nextSession
    }
    const candidate = filteredSessions.find((sess) => {
      const dateIso = getSessionDateIso(sess)
      const badge = getSessionBadgeInfo(sess)
      return dateIso >= todayIso && badge.kind !== 'CANCELLED'
    })
    return candidate || null
  }, [selectedCourseId, data?.nextSession, courseNextSession, filteredSessions, todayIso])

  // Calendar grid & per-day map (applies shared course filter)
  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const sessionsByDateMap = useMemo(() => {
    const map = new Map<string, TimetableSession[]>()
    for (const sess of filteredSessions) {
      const dateIso = getSessionDateIso(sess)
      if (!dateIso) continue
      const arr = map.get(dateIso)
      if (arr) {
        arr.push(sess)
      } else {
        map.set(dateIso, [sess])
      }
    }
    return map
  }, [filteredSessions])

  const selectedDaySessions = useMemo(
    () => sessionsByDateMap.get(selectedDate) || [],
    [sessionsByDateMap, selectedDate]
  )

  const handleShiftMonth = (delta: number) => {
    let nextMonth = viewMonth + delta
    let nextYear = viewYear
    while (nextMonth > 12) {
      nextMonth -= 12
      nextYear += 1
    }
    while (nextMonth < 1) {
      nextMonth += 12
      nextYear -= 1
    }
    setViewYear(nextYear)
    setViewMonth(nextMonth)
  }

  const handleGoToday = () => {
    const ym = getYearMonthFromIso(todayIso)
    setViewYear(ym.year)
    setViewMonth(ym.month)
    setSelectedDate(todayIso)
  }

  const handleSelectDay = (cell: MonthCell) => {
    setSelectedDate(cell.iso)
    if (!cell.inMonth) {
      const ym = getYearMonthFromIso(cell.iso)
      setViewYear(ym.year)
      setViewMonth(ym.month)
    }
  }

  // Determine empty state kind for Timeline (5 distinct states: loading, error, waiting class, unpublished, empty window)
  const timelineEmptyKind = useMemo<
    'NONE' | 'WAITING_CLASS' | 'UNPUBLISHED_SCHEDULE' | 'EMPTY_WINDOW'
  >(() => {
    if (timelineSessions.length > 0) return 'NONE'
    const hasAnyPublished = filteredSessions.length > 0 || Boolean(effectiveNextSession)
    if (!hasAnyPublished && filteredUnassigned.length > 0) return 'WAITING_CLASS'
    if (!hasAnyPublished && filteredUnpublished.length > 0) return 'UNPUBLISHED_SCHEDULE'
    return 'EMPTY_WINDOW'
  }, [
    timelineSessions.length,
    filteredSessions.length,
    effectiveNextSession,
    filteredUnassigned.length,
    filteredUnpublished.length,
  ])

  // Initial loading state — render clean skeletons, never flash empty messages
  if (loading && !loaded) {
    return (
      <section
        aria-label="Lịch học học viên"
        aria-busy="true"
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,360px)] gap-5 items-start"
      >
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="h-5 w-36 rounded-md bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
            <div className="flex items-center gap-2">
              <div className="h-8 w-36 rounded-lg bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
              <div className="h-8 w-40 rounded-lg bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
            </div>
          </div>
          <div className="space-y-3 border-t border-[#DBE6EB] dark:border-white/10 pt-4">
            <div className="h-4 w-32 rounded bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-11 rounded-lg bg-[#F4F8FB] dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="h-5 w-36 rounded-md bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
            <div className="h-4 w-28 rounded bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 rounded-lg bg-[#F4F8FB] dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
          <div className="h-12 rounded-lg bg-[#F4F8FB] dark:bg-white/5 animate-pulse" />
        </div>
      </section>
    )
  }

  // Error state (only blocks view when initial load failed)
  if (error && !loaded) {
    return (
      <section
        aria-label="Lịch học học viên"
        className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-6 sm:p-8 text-center space-y-3"
      >
        <div className="mx-auto inline-flex size-10 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
          <span className="material-symbols-outlined text-[22px]">error_outline</span>
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
            Tải lịch thất bại
          </h2>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 max-w-md mx-auto">
            {error}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchTimetable()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#3385F0] hover:bg-[#2B71CC] px-4 py-2 text-xs font-semibold text-white transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Thử lại
        </button>
      </section>
    )
  }

  return (
    <>
      <section
        aria-label="Lịch học học viên"
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,360px)] gap-5 items-start"
      >
        {/* KHỐI 1: MỐC THỜI GIAN */}
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5">
          {/* Header & Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#DBE6EB] dark:border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-bold text-[#1B2124] dark:text-white truncate">
                Mốc thời gian
              </h2>
              {refreshing && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3385F0] dark:text-[#7DB1F5]"
                  role="status"
                >
                  <span className="material-symbols-outlined text-[14px] animate-spin">
                    progress_activity
                  </span>
                  Đang cập nhật
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Range filter: 7 / 30 days */}
              <div
                className="inline-flex rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-[#F4F8FB] dark:bg-white/5 p-0.5 text-xs shrink-0"
                role="group"
                aria-label="Phạm vi mốc thời gian"
              >
                {([7, 30] as TimelineRangeDays[]).map((days) => {
                  const active = rangeDays === days
                  return (
                    <button
                      key={days}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setRangeDays(days)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#3385F0] text-white shadow-sm'
                          : 'text-[#4D595E] dark:text-slate-300 hover:text-[#1B2124] dark:hover:text-white'
                      }`}
                    >
                      {days} ngày tới
                    </button>
                  )
                })}
              </div>

              {/* Shared Course filter */}
              <select
                aria-label="Lọc theo khóa học"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="h-8 min-w-0 max-w-full flex-1 sm:flex-initial sm:max-w-[210px] rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-2.5 text-xs font-medium text-[#1B2124] dark:text-slate-100 focus:border-[#3385F0] focus:outline-none"
              >
                <option value="ALL">Tất cả khóa học</option>
                {courseOptions.map((c) => (
                  <option key={c.courseId} value={c.courseId}>
                    {c.courseTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Inline refresh error banner if previous load succeeded */}
          {error && loaded && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              <span>Tải lịch thất bại: {error}</span>
              <button
                type="button"
                onClick={() => void fetchTimetable()}
                className="font-semibold underline hover:no-underline"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Body */}
          <div className="pt-3.5">
            {groupedTimeline.length > 0 ? (
              <div className="space-y-4">
                {groupedTimeline.map((group) => (
                  <div key={group.dateIso} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold text-[#4D595E] dark:text-slate-300">
                        {group.label}
                      </h3>
                      {group.isToday && (
                        <span className="rounded-full bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                          Hôm nay
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[#EBF2F5] dark:divide-white/10 rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02]">
                      {group.items.map((sess, idx) => {
                        const badge = getSessionBadgeInfo(sess)
                        const isCancelled = badge.kind === 'CANCELLED'
                        const showBadge = isStatusBadgeVisible(badge.kind)
                        const code = getSessionCode(sess)
                        const timeLabel = formatSessionTimeRange(sess)

                        return (
                          <div
                            key={getSessionKey(sess, idx)}
                            className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 transition-colors hover:bg-[#F1F7FE]/70 dark:hover:bg-white/[0.04] ${
                              isCancelled ? 'opacity-75' : ''
                            }`}
                          >
                            {/* Time */}
                            <div className="flex items-center justify-between gap-2 sm:contents">
                              <span className="text-xs font-bold tabular-nums text-[#1B2124] dark:text-white shrink-0 sm:w-[88px]">
                                {timeLabel}
                              </span>

                              {/* Mobile meta cluster (code + status) */}
                              <div className="flex items-center gap-1.5 sm:hidden">
                                <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                                  {code}
                                </span>
                                {showBadge && (
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.badgeClass}`}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Course title button (opens detail modal) */}
                            <button
                              type="button"
                              onClick={() => setDetailSession(sess)}
                              className={`min-w-0 flex-1 text-left text-xs sm:text-[13px] font-semibold text-[#1B2124] dark:text-slate-100 hover:text-[#3385F0] dark:hover:text-[#7DB1F5] transition-colors break-words sm:truncate ${
                                isCancelled ? 'line-through' : ''
                              }`}
                              title={sess.courseTitle}
                            >
                              {sess.courseTitle}
                            </button>

                            {/* Desktop code + status + Meet button */}
                            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                                <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                                  {code}
                                </span>
                                {showBadge && (
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${badge.badgeClass}`}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                              </div>

                              {sess.meetLink && !isCancelled && (
                                <a
                                  href={sess.meetLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md bg-[#3385F0] hover:bg-[#2B71CC] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
                                >
                                  <span className="material-symbols-outlined text-[14px]">
                                    videocam
                                  </span>
                                  Vào Meet
                                </a>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}

                {/* Expand / Collapse button when > 4 sessions */}
                {timelineSessions.length > TIMELINE_INITIAL_LIMIT && (
                  <div className="pt-1 flex justify-center sm:justify-start">
                    <button
                      type="button"
                      onClick={() => setShowAllTimeline((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#3385F0] dark:text-[#7DB1F5] hover:bg-[#EAF3FD]/60 dark:hover:bg-white/10 transition-colors"
                    >
                      {showAllTimeline ? (
                        <>
                          Thu gọn
                          <span className="material-symbols-outlined text-[16px]">
                            expand_less
                          </span>
                        </>
                      ) : (
                        <>
                          Xem thêm ({remainingTimelineCount} buổi)
                          <span className="material-symbols-outlined text-[16px]">
                            expand_more
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Compact notice if other enrolled courses are still waiting or unpublished */}
                {(filteredUnassigned.length > 0 || filteredUnpublished.length > 0) && (
                  <div className="pt-2 border-t border-[#EBF2F5] dark:border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#77878F] dark:text-slate-400">
                    {filteredUnassigned.length > 0 && (
                      <span>
                        Đang chờ xếp lớp:{' '}
                        <strong className="text-[#4D595E] dark:text-slate-300">
                          {filteredUnassigned.map((c) => c.courseTitle).join(', ')}
                        </strong>
                      </span>
                    )}
                    {filteredUnpublished.length > 0 && (
                      <span>
                        Chưa công bố lịch:{' '}
                        <strong className="text-[#4D595E] dark:text-slate-300">
                          {filteredUnpublished.map((c) => c.courseTitle).join(', ')}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {/* Explicit state: Waiting for class assignment */}
                {timelineEmptyKind === 'WAITING_CLASS' ? (
                  <div className="rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400">
                        hourglass_top
                      </span>
                      <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">
                        Đang chờ xếp lớp
                      </h3>
                    </div>
                    <p className="text-xs text-[#4D595E] dark:text-slate-300 leading-relaxed">
                      Khóa học{' '}
                      <strong>
                        {filteredUnassigned.map((c) => c.courseTitle).join(', ')}
                      </strong>{' '}
                      đang được trung tâm xếp ca học phù hợp. Lịch học sẽ tự động hiển thị tại đây ngay khi hoàn tất.
                    </p>
                  </div>
                ) : timelineEmptyKind === 'UNPUBLISHED_SCHEDULE' ? (
                  <div className="rounded-lg border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD]/55 dark:bg-[#143560]/30 p-4 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-[#3385F0] dark:text-[#7DB1F5]">
                        schedule
                      </span>
                      <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">
                        Lớp chưa công bố lịch
                      </h3>
                    </div>
                    <p className="text-xs text-[#4D595E] dark:text-slate-300 leading-relaxed">
                      Bạn đã được xếp lớp cho{' '}
                      <strong>
                        {filteredUnpublished
                          .map((c) =>
                            c.scheduleCode
                              ? `${c.courseTitle} (${c.scheduleCode})`
                              : c.courseTitle
                          )
                          .join(', ')}
                      </strong>
                      . Thời khóa biểu sẽ xuất hiện ngay khi giảng viên công bố lịch học.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02] px-4 py-5 text-center space-y-1">
                    <p className="text-sm font-semibold text-[#1B2124] dark:text-white">
                      Không có buổi học trong khoảng đang xem
                    </p>
                    <p className="text-xs text-[#77878F] dark:text-slate-400">
                      Không có buổi học nào được công bố trong {rangeDays} ngày tới.
                    </p>
                  </div>
                )}

                {/* Compact Next Session card when window has 0 sessions but nextSession exists */}
                {effectiveNextSession && (() => {
                  const nextDate = getSessionDateIso(effectiveNextSession)
                  const nextBadge = getSessionBadgeInfo(effectiveNextSession)
                  const nextCancelled = nextBadge.kind === 'CANCELLED'
                  return (
                    <div className="rounded-lg border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD]/60 dark:bg-[#143560]/35 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                            Buổi học sắp tới
                          </span>
                          <span className="text-[11px] text-[#77878F]">·</span>
                          <span className="text-xs font-semibold tabular-nums text-[#1B2124] dark:text-white">
                            {nextDate
                              ? `${getWeekdayViFromIso(nextDate)}, ${formatDateVi(nextDate)}`
                              : ''}{' '}
                            · {formatSessionTimeRange(effectiveNextSession)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailSession(effectiveNextSession)}
                            className="text-left text-xs sm:text-[13px] font-bold text-[#1B2124] dark:text-white hover:text-[#3385F0] dark:hover:text-[#7DB1F5] break-words"
                          >
                            {effectiveNextSession.courseTitle}
                          </button>
                          <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-white/80 dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5] shrink-0">
                            {getSessionCode(effectiveNextSession)}
                          </span>
                        </div>
                      </div>

                      {effectiveNextSession.meetLink && !nextCancelled && (
                        <a
                          href={effectiveNextSession.meetLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-md bg-[#3385F0] hover:bg-[#2B71CC] px-3 py-1.5 text-xs font-semibold text-white transition-colors shrink-0"
                        >
                          <span className="material-symbols-outlined text-[15px]">videocam</span>
                          Vào Meet
                        </a>
                      )}
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
        </div>

        {/* KHỐI 2: LỊCH HỌC THEO THÁNG */}
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-3.5 sm:p-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DBE6EB] dark:border-white/10">
            <h2 className="text-base font-bold text-[#1B2124] dark:text-white truncate">
              Lịch học theo tháng
            </h2>
            <Link
              href={ROUTES.schedule}
              className="text-xs font-semibold text-[#3385F0] dark:text-[#7DB1F5] hover:underline shrink-0"
            >
              Xem toàn bộ thời khóa biểu
            </Link>
          </div>

          {/* Month navigation */}
          <div className="flex items-center justify-between gap-2 py-2.5">
            <span className="text-xs sm:text-[13px] font-bold text-[#1B2124] dark:text-white tabular-nums">
              Tháng {viewMonth}, {viewYear}
            </span>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Tháng trước"
                title="Tháng trước"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 text-[#4D595E] dark:text-slate-300 hover:bg-[#EAF3FD]/60 hover:text-[#2B71CC] transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={handleGoToday}
                className="h-7 rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5] hover:bg-[#DCEBFC] dark:hover:bg-[#1B4275] transition-colors"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Tháng sau"
                title="Tháng sau"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 text-[#4D595E] dark:text-slate-300 hover:bg-[#EAF3FD]/60 hover:text-[#2B71CC] transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          </div>

          {/* 7-column weekday header (Mon -> Sun) */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {WEEKDAY_SHORT_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-1 text-[11px] font-bold text-[#77878F] dark:text-slate-400"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* 7-column compact day grid (40px cells, zero horizontal scroll) */}
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Lịch tháng ${viewMonth} năm ${viewYear}`}>
            {monthCells.map((cell) => {
              const isToday = cell.iso === todayIso
              const isSelected = cell.iso === selectedDate
              const dayList = sessionsByDateMap.get(cell.iso) || []
              const hasSessions = dayList.length > 0

              let cellStyle =
                'text-[#1B2124] dark:text-slate-200 hover:bg-[#F1F7FE] dark:hover:bg-white/5 border border-transparent'
              let dotClass = 'bg-[#3385F0] dark:bg-[#7DB1F5]'

              if (!cell.inMonth) {
                cellStyle =
                  'text-[#9CAAB1] dark:text-slate-600 hover:bg-[#F4F8FB] dark:hover:bg-white/[0.03] border border-transparent'
                dotClass = 'bg-[#3385F0]/40 dark:bg-[#7DB1F5]/40'
              }

              if (isSelected && isToday) {
                cellStyle =
                  'bg-[#3385F0] text-white font-bold border border-[#3385F0] ring-2 ring-[#3385F0]/30'
                dotClass = 'bg-white'
              } else if (isSelected) {
                cellStyle =
                  'bg-[#EAF3FD] dark:bg-[#143560] text-[#1D5DB8] dark:text-[#93C2FA] font-bold border-2 border-[#3385F0]'
                dotClass = 'bg-[#3385F0] dark:bg-[#7DB1F5]'
              } else if (isToday) {
                cellStyle =
                  'bg-[#F3F8FF] dark:bg-[#143560]/60 text-[#2B71CC] dark:text-[#7DB1F5] font-bold border border-[#3385F0]/75'
                dotClass = 'bg-[#3385F0] dark:bg-[#7DB1F5]'
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDay(cell)}
                  aria-label={`${getWeekdayViFromIso(cell.iso)}, ${formatDateVi(cell.iso)}${
                    hasSessions ? `, có ${dayList.length} buổi học` : ''
                  }`}
                  aria-pressed={isSelected}
                  className={`h-10 w-full min-w-0 rounded-lg flex flex-col items-center justify-center gap-0.5 text-xs tabular-nums transition-colors ${cellStyle}`}
                >
                  <span className="leading-none">{cell.day}</span>
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${hasSessions ? dotClass : 'opacity-0'}`}
                  />
                </button>
              )
            })}
          </div>

          {/* Selected date sessions list below grid */}
          <div className="mt-3 pt-3 border-t border-[#DBE6EB] dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#1B2124] dark:text-white truncate">
                  {getWeekdayViFromIso(selectedDate)}, {formatDateVi(selectedDate)}
                </span>
                {selectedDate === todayIso && (
                  <span className="rounded-full bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5] shrink-0">
                    Hôm nay
                  </span>
                )}
              </div>
              {selectedDaySessions.length > 0 && (
                <span className="text-[11px] font-semibold tabular-nums text-[#77878F] dark:text-slate-400 shrink-0">
                  {selectedDaySessions.length} buổi
                </span>
              )}
            </div>

            {selectedDaySessions.length === 0 ? (
              <p className="text-xs text-[#77878F] dark:text-slate-400">
                Không có buổi học trong ngày này.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDaySessions.map((sess, idx) => {
                  const badge = getSessionBadgeInfo(sess)
                  const isCancelled = badge.kind === 'CANCELLED'
                  const showBadge = isStatusBadgeVisible(badge.kind)
                  const code = getSessionCode(sess)

                  return (
                    <div
                      key={getSessionKey(sess, idx)}
                      className={`rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02] p-2.5 space-y-1.5 ${
                        isCancelled ? 'opacity-75' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold tabular-nums text-[#2B71CC] dark:text-[#7DB1F5]">
                          {formatSessionTimeRange(sess)}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                            {code}
                          </span>
                          {showBadge && (
                            <span
                              className={`inline-flex rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${badge.badgeClass}`}
                            >
                              {badge.label}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailSession(sess)}
                          className={`min-w-0 flex-1 text-left text-xs font-semibold text-[#1B2124] dark:text-slate-100 hover:text-[#3385F0] dark:hover:text-[#7DB1F5] leading-snug break-words ${
                            isCancelled ? 'line-through' : ''
                          }`}
                        >
                          {sess.courseTitle}
                        </button>

                        {sess.meetLink && !isCancelled && (
                          <a
                            href={sess.meetLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#3385F0] hover:bg-[#2B71CC] px-2 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
                          >
                            <span className="material-symbols-outlined text-[13px]">videocam</span>
                            Vào Meet
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SESSION DETAIL MODAL */}
      {detailSession && (() => {
        const badge = getSessionBadgeInfo(detailSession)
        const isCancelled = badge.kind === 'CANCELLED'
        const showBadge = isStatusBadgeVisible(badge.kind)
        const dateIso = getSessionDateIso(detailSession)
        const code = getSessionCode(detailSession)
        const instructor = getSessionInstructor(detailSession)
        const noteText = detailSession.changeNote || detailSession.note || ''
        const recordingsHref = detailSession.courseId
          ? `${ROUTES.recordings}?courseId=${encodeURIComponent(detailSession.courseId)}`
          : ROUTES.recordings
        const attendanceHref = detailSession.courseId
          ? `${ROUTES.attendance}?courseId=${encodeURIComponent(detailSession.courseId)}`
          : ROUTES.attendance

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-session-detail-title"
          >
            <div
              className="fixed inset-0"
              onClick={() => setDetailSession(null)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-md rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] shadow-xl overflow-hidden">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#DBE6EB] dark:border-white/10 px-5 py-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                      {code}
                    </span>
                    {showBadge && (
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                  <h3
                    id="student-session-detail-title"
                    className={`text-base font-bold text-[#1B2124] dark:text-white leading-snug ${
                      isCancelled ? 'line-through opacity-75' : ''
                    }`}
                  >
                    {detailSession.courseTitle}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailSession(null)}
                  aria-label="Đóng chi tiết buổi học"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#DBE6EB] dark:border-white/15 text-[#4D595E] dark:text-slate-300 hover:bg-[#F4F8FB] dark:hover:bg-white/10"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              {/* Modal Body */}
              <div className="px-5 py-4 space-y-3 text-xs sm:text-[13px]">
                <dl className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[17px] text-[#3385F0] mt-0.5">
                      schedule
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-[#77878F] dark:text-slate-400">Thời gian</dt>
                      <dd className="font-semibold text-[#1B2124] dark:text-white tabular-nums">
                        {dateIso ? `${getWeekdayViFromIso(dateIso)}, ${formatDateVi(dateIso)}` : '—'}{' '}
                        · {formatSessionTimeRange(detailSession)} (Giờ VN)
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[17px] text-[#3385F0] mt-0.5">
                      person
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-[#77878F] dark:text-slate-400">Giảng viên</dt>
                      <dd className="font-semibold text-[#1B2124] dark:text-white">
                        {instructor}
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[17px] text-[#3385F0] mt-0.5">
                      meeting_room
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-[#77878F] dark:text-slate-400">
                        Lớp &amp; Phòng học
                      </dt>
                      <dd className="font-semibold text-[#1B2124] dark:text-white break-words">
                        {detailSession.scheduleName || detailSession.name || code} ·{' '}
                        {detailSession.room || 'Online · Google Meet'}
                      </dd>
                    </div>
                  </div>
                </dl>

                {detailSession.originalDate && detailSession.originalDate !== dateIso && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    <strong>Thay đổi lịch:</strong> Dời từ ngày{' '}
                    {formatDateVi(detailSession.originalDate)}
                    {detailSession.changeLabel ? ` (${detailSession.changeLabel})` : ''}.
                  </div>
                )}

                {noteText && (
                  <div className="rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] px-3 py-2 text-xs text-[#4D595E] dark:text-slate-300">
                    <span className="font-semibold text-[#1B2124] dark:text-white">Ghi chú: </span>
                    {noteText}
                  </div>
                )}

                {isCancelled && (
                  <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    Buổi học này đã được thông báo hủy.
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DBE6EB] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02] px-5 py-3">
                <div className="flex items-center gap-3 text-xs">
                  <Link
                    href={recordingsHref}
                    onClick={() => setDetailSession(null)}
                    className="inline-flex items-center gap-1 font-semibold text-[#3385F0] dark:text-[#7DB1F5] hover:underline"
                  >
                    <span className="material-symbols-outlined text-[15px]">smart_display</span>
                    Video buổi học
                  </Link>
                  <Link
                    href={attendanceHref}
                    onClick={() => setDetailSession(null)}
                    className="inline-flex items-center gap-1 font-semibold text-[#4D595E] dark:text-slate-300 hover:underline"
                  >
                    <span className="material-symbols-outlined text-[15px]">event_busy</span>
                    Xin vắng
                  </Link>
                </div>

                {detailSession.meetLink && !isCancelled ? (
                  <a
                    href={detailSession.meetLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3385F0] hover:bg-[#2B71CC] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">videocam</span>
                    Vào Meet
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDetailSession(null)}
                    className="rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/10"
                  >
                    Đóng
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </>
  )
}
