'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/lib/constants'
import {
  AssignmentDeadlineItem,
  StudentTimetableCourse,
  StudentTimetableResponse,
  TimetableSession,
  addDaysIso,
  apiFetch,
  formatDateVi,
  getAssignmentStatusMeta,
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

type UnifiedTimelineItem =
  | {
      kind: 'SESSION'
      key: string
      dateIso: string
      sortTime: string
      session: TimetableSession
    }
  | {
      kind: 'DEADLINE'
      key: string
      dateIso: string
      sortTime: string
      deadline: AssignmentDeadlineItem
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
  const jsDay = firstDate.getUTCDay()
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
    return sess.time.replace(/\s*[-–]\s*/g, '–').trim()
  }
  return '—'
}

function getSessionSortTime(sess: TimetableSession): string {
  if (sess.startTime) return sess.startTime
  if (sess.time) return parseTimeRange(sess.time).start
  return '99:99'
}

function getDeadlineDateIso(d: AssignmentDeadlineItem): string {
  if (d.dueDate) return d.dueDate.slice(0, 10)
  if (d.dueAt) {
    const dt = new Date(d.dueAt)
    if (!Number.isNaN(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(dt)
      const y = parts.find((p) => p.type === 'year')?.value || '2026'
      const m = parts.find((p) => p.type === 'month')?.value || '01'
      const day = parts.find((p) => p.type === 'day')?.value || '01'
      return `${y}-${m}-${day}`
    }
    return d.dueAt.slice(0, 10)
  }
  return ''
}

function getDeadlineTimeText(d: AssignmentDeadlineItem): string {
  if (d.dueTime) return d.dueTime.slice(0, 5)
  if (d.dueAt) {
    const dt = new Date(d.dueAt)
    if (!Number.isNaN(dt.getTime())) {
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
  }
  return '23:59'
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
      if (!seen.has(key)) seen.set(key, item)
    }
  }
  return Array.from(seen.values()).sort(compareSessions)
}

function mergeUniqueDeadlines(lists: AssignmentDeadlineItem[][]): AssignmentDeadlineItem[] {
  const seen = new Map<string, AssignmentDeadlineItem>()
  for (const list of lists) {
    for (const item of list) {
      const key = item.assignmentId || item.id
      if (key && !seen.has(key)) seen.set(key, item)
    }
  }
  return Array.from(seen.values())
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
          assignmentDeadlines: mergeUniqueDeadlines([
            timelineRes.assignmentDeadlines || [],
            monthRes.assignmentDeadlines || [],
          ]),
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

  useEffect(() => {
    setShowAllTimeline(false)
  }, [rangeDays, selectedCourseId])

  useEffect(() => {
    if (!detailSession) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailSession(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [detailSession])

  // Course filter options
  const courseOptions = useMemo<StudentTimetableCourse[]>(() => {
    const map = new Map<string, StudentTimetableCourse>()
    for (const c of data?.courses || []) {
      if (c.courseId && !map.has(c.courseId)) map.set(c.courseId, c)
    }
    for (const mc of data?.myClasses || []) {
      if (mc.courseId && !map.has(mc.courseId)) {
        map.set(mc.courseId, {
          courseId: mc.courseId,
          courseTitle: mc.courseTitle,
          instructor: mc.instructor,
        })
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
    for (const u of [...(data?.unassignedCourses || []), ...(data?.unpublishedCourses || [])]) {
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

  const selectedCourseTitle = useMemo(() => {
    if (selectedCourseId === 'ALL') return ''
    return courseOptions.find((c) => c.courseId === selectedCourseId)?.courseTitle || ''
  }, [courseOptions, selectedCourseId])

  const filteredSessions = useMemo(() => {
    const all = data?.sessions || []
    const list =
      selectedCourseId === 'ALL' ? all : all.filter((s) => s.courseId === selectedCourseId)
    return [...list].sort(compareSessions)
  }, [data?.sessions, selectedCourseId])

  const filteredDeadlines = useMemo(() => {
    const all = data?.assignmentDeadlines || []
    if (selectedCourseId === 'ALL') return all
    return all.filter((d) => {
      if (d.courseId) return d.courseId === selectedCourseId
      if (selectedCourseTitle && d.courseTitle) return d.courseTitle === selectedCourseTitle
      return true
    })
  }, [data?.assignmentDeadlines, selectedCourseId, selectedCourseTitle])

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

  // Unified timeline items (Sessions + Assignment Deadlines) within [todayIso, todayIso + rangeDays]
  const timelineItems = useMemo<UnifiedTimelineItem[]>(() => {
    const merged: UnifiedTimelineItem[] = []
    for (let i = 0; i < filteredSessions.length; i += 1) {
      const sess = filteredSessions[i]
      const dateIso = getSessionDateIso(sess)
      if (dateIso >= timelineStart && dateIso <= timelineEnd) {
        merged.push({
          kind: 'SESSION',
          key: `sess-${getSessionKey(sess, i)}`,
          dateIso,
          sortTime: getSessionSortTime(sess),
          session: sess,
        })
      }
    }
    for (const dl of filteredDeadlines) {
      const dateIso = getDeadlineDateIso(dl)
      if (dateIso >= timelineStart && dateIso <= timelineEnd) {
        merged.push({
          kind: 'DEADLINE',
          key: `dl-${dl.assignmentId || dl.id}`,
          dateIso,
          sortTime: getDeadlineTimeText(dl),
          deadline: dl,
        })
      }
    }
    merged.sort((a, b) => {
      const d = a.dateIso.localeCompare(b.dateIso)
      if (d !== 0) return d
      const t = a.sortTime.localeCompare(b.sortTime)
      if (t !== 0) return t
      return a.kind === 'SESSION' ? -1 : 1
    })
    return merged
  }, [filteredSessions, filteredDeadlines, timelineStart, timelineEnd])

  const visibleTimelineItems = useMemo(() => {
    if (showAllTimeline) return timelineItems
    return timelineItems.slice(0, TIMELINE_INITIAL_LIMIT)
  }, [timelineItems, showAllTimeline])

  const remainingTimelineCount = Math.max(0, timelineItems.length - visibleTimelineItems.length)

  const groupedTimeline = useMemo(() => {
    const groups: {
      dateIso: string
      label: string
      isToday: boolean
      items: UnifiedTimelineItem[]
    }[] = []
    const byDate = new Map<string, UnifiedTimelineItem[]>()
    for (const item of visibleTimelineItems) {
      const existing = byDate.get(item.dateIso)
      if (existing) existing.push(item)
      else byDate.set(item.dateIso, [item])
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
  }, [visibleTimelineItems, todayIso])

  // Month calendar grid & per-day maps (sessions + deadlines)
  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const sessionsByDateMap = useMemo(() => {
    const map = new Map<string, TimetableSession[]>()
    for (const sess of filteredSessions) {
      const dateIso = getSessionDateIso(sess)
      if (!dateIso) continue
      const arr = map.get(dateIso)
      if (arr) arr.push(sess)
      else map.set(dateIso, [sess])
    }
    return map
  }, [filteredSessions])

  const deadlinesByDateMap = useMemo(() => {
    const map = new Map<string, AssignmentDeadlineItem[]>()
    for (const dl of filteredDeadlines) {
      const dateIso = getDeadlineDateIso(dl)
      if (!dateIso) continue
      const arr = map.get(dateIso)
      if (arr) arr.push(dl)
      else map.set(dateIso, [dl])
    }
    return map
  }, [filteredDeadlines])

  const selectedDaySessions = useMemo(
    () => sessionsByDateMap.get(selectedDate) || [],
    [sessionsByDateMap, selectedDate]
  )
  const selectedDayDeadlines = useMemo(
    () => deadlinesByDateMap.get(selectedDate) || [],
    [deadlinesByDateMap, selectedDate]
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

  const hasPendingNotices = filteredUnassigned.length > 0 || filteredUnpublished.length > 0

  if (loading && !loaded) {
    return (
      <section
        aria-label="Lịch học học viên"
        aria-busy="true"
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,360px)] gap-5 items-start"
      >
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="h-5 w-36 rounded-md bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
            <div className="h-8 w-44 rounded-lg bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
          </div>
          <div className="space-y-3 border-t border-[#DBE6EB] dark:border-white/10 pt-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-11 rounded-lg bg-[#F4F8FB] dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-4">
          <div className="h-5 w-36 rounded-md bg-[#EBF2F5] dark:bg-white/10 animate-pulse" />
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 rounded-lg bg-[#F4F8FB] dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        </div>
      </section>
    )
  }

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
            Tải lịch học thất bại
          </h2>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 max-w-md mx-auto">
            {error}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchTimetable()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-semibold text-white transition-colors"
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
        aria-label="Mốc thời gian và lịch học"
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,360px)] gap-5 items-start"
      >
        {/* KHỐI 1: MỐC THỜI GIAN (Buổi học + Hạn nộp bài tập) */}
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#DBE6EB] dark:border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-bold text-[#1B2124] dark:text-white truncate">
                Mốc thời gian
              </h2>
              {data?.studentCode && (
                <span className="rounded bg-[#E6F5F0] dark:bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300 shrink-0">
                  {data.studentCode}
                </span>
              )}
              {refreshing && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#146B34] dark:text-emerald-300"
                  role="status"
                >
                  <span className="material-symbols-outlined text-[14px] animate-spin">
                    progress_activity
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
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
                          ? 'bg-[#146B34] text-white shadow-sm'
                          : 'text-[#4D595E] dark:text-slate-300 hover:text-[#1B2124] dark:hover:text-white'
                      }`}
                    >
                      {days} ngày tới
                    </button>
                  )
                })}
              </div>

              {courseOptions.length > 1 && (
                <select
                  aria-label="Lọc theo khóa học"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="h-8 min-w-0 max-w-full flex-1 sm:flex-initial sm:max-w-[200px] rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-2.5 text-xs font-medium text-[#1B2124] dark:text-slate-100 focus:border-[#146B34] focus:outline-none"
                >
                  <option value="ALL">Tất cả khóa học</option>
                  {courseOptions.map((c) => (
                    <option key={c.courseId} value={c.courseId}>
                      {c.courseTitle}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {error && loaded && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              <span>Tải lịch thất bại: {error}</span>
              <button
                type="button"
                onClick={() => void fetchTimetable()}
                className="font-semibold underline"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Consolidated compact notice for waiting / unpublished classes */}
          {hasPendingNotices && (
            <div className="mt-3 rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 px-3.5 py-2.5 text-xs text-[#4D595E] dark:text-slate-300 space-y-1">
              {filteredUnassigned.length > 0 && (
                <p>
                  <strong className="text-amber-800 dark:text-amber-300">Đang chờ xếp lớp:</strong>{' '}
                  {filteredUnassigned.map((c) => c.courseTitle).join(', ')}.
                </p>
              )}
              {filteredUnpublished.length > 0 && (
                <p>
                  <strong className="text-[#146B34] dark:text-emerald-300">
                    Chưa công bố lịch:
                  </strong>{' '}
                  {filteredUnpublished
                    .map((c) =>
                      c.scheduleCode ? `${c.courseTitle} (${c.scheduleCode})` : c.courseTitle
                    )
                    .join(', ')}
                  .
                </p>
              )}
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
                        <span className="rounded-full bg-[#E6F5F0] dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                          Hôm nay
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[#EBF2F5] dark:divide-white/10 rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02]">
                      {group.items.map((item) => {
                        if (item.kind === 'DEADLINE') {
                          const dl = item.deadline
                          const stMeta = getAssignmentStatusMeta(dl.submissionStatus)
                          const targetHref = `${ROUTES.assignments}?id=${encodeURIComponent(
                            dl.assignmentId || dl.id
                          )}`
                          return (
                            <Link
                              key={item.key}
                              href={targetHref}
                              className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 transition-colors hover:bg-amber-50/55 dark:hover:bg-amber-950/20 no-underline"
                            >
                              <div className="flex items-center justify-between gap-2 sm:contents">
                                <span className="text-xs font-bold tabular-nums text-[#1B2124] dark:text-white shrink-0 sm:w-[88px]">
                                  {getDeadlineTimeText(dl)}
                                </span>
                                <span className="inline-flex items-center rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                                  Hạn nộp
                                </span>
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="text-xs sm:text-[13px] font-semibold text-[#1B2124] dark:text-slate-100 truncate">
                                  {dl.title}
                                </div>
                                {(dl.courseTitle || dl.scheduleCode) && (
                                  <div className="text-[11px] text-[#77878F] dark:text-slate-400 truncate">
                                    {dl.scheduleCode ? `[${dl.scheduleCode}] ` : ''}
                                    {dl.courseTitle || ''}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${stMeta.badgeClass}`}
                                >
                                  {stMeta.label}
                                </span>
                                <span className="material-symbols-outlined text-[16px] text-[#77878F]">
                                  chevron_right
                                </span>
                              </div>
                            </Link>
                          )
                        }

                        // SESSION ITEM
                        const sess = item.session
                        const badge = getSessionBadgeInfo(sess)
                        const isCancelled = badge.kind === 'CANCELLED'
                        const showBadge = isStatusBadgeVisible(badge.kind)
                        const code = getSessionCode(sess)
                        const timeLabel = formatSessionTimeRange(sess)

                        return (
                          <div
                            key={item.key}
                            className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 transition-colors hover:bg-[#E6F5F0]/45 dark:hover:bg-white/[0.04] ${
                              isCancelled ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 sm:contents">
                              <span className="text-xs font-bold tabular-nums text-[#1B2124] dark:text-white shrink-0 sm:w-[88px]">
                                {timeLabel}
                              </span>
                              <span className="inline-flex items-center rounded-full border border-[#BBE4D5] dark:border-emerald-600/40 bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-bold text-[#146B34] dark:text-emerald-300 shrink-0">
                                Buổi học
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setDetailSession(sess)}
                              className={`min-w-0 flex-1 text-left text-xs sm:text-[13px] font-semibold text-[#1B2124] dark:text-slate-100 hover:text-[#146B34] dark:hover:text-emerald-300 transition-colors break-words sm:truncate ${
                                isCancelled ? 'line-through' : ''
                              }`}
                              title={sess.title || sess.courseTitle}
                            >
                              {sess.title ? `${sess.courseTitle} — ${sess.title}` : sess.courseTitle}
                            </button>

                            <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                              <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0]/70 dark:bg-emerald-950/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                                {code}
                              </span>
                              {showBadge && (
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${badge.badgeClass}`}
                                >
                                  {badge.label}
                                </span>
                              )}
                              {sess.meetLink && !isCancelled && (
                                <a
                                  href={sess.meetLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md bg-[#146B34] hover:bg-[#0F5428] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors shrink-0"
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

                {timelineItems.length > TIMELINE_INITIAL_LIMIT && (
                  <div className="pt-1 flex justify-center sm:justify-start">
                    <button
                      type="button"
                      onClick={() => setShowAllTimeline((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#146B34] dark:text-emerald-300 hover:bg-[#E6F5F0]/60 dark:hover:bg-white/10 transition-colors"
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
                          Xem thêm ({remainingTimelineCount} mục)
                          <span className="material-symbols-outlined text-[16px]">
                            expand_more
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="py-3 text-xs sm:text-sm text-[#77878F] dark:text-slate-400">
                Không có buổi học hay hạn nộp bài tập nào trong {rangeDays} ngày tới.
              </p>
            )}
          </div>
        </div>

        {/* KHỐI 2: LỊCH THÁNG (320-360px, ô 40px, chấm báo buổi học + hạn nộp) */}
        <div className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DBE6EB] dark:border-white/10">
            <h2 className="text-base font-bold text-[#1B2124] dark:text-white truncate">
              Lịch tháng
            </h2>
            <div className="flex items-center gap-2 text-[10px] font-semibold text-[#77878F] dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-[#099F69]" />
                Buổi học
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-[#F68D2A]" />
                Hạn nộp
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 py-2.5">
            <span className="text-xs sm:text-[13px] font-bold text-[#1B2124] dark:text-white tabular-nums">
              Tháng {viewMonth}, {viewYear}
            </span>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Tháng trước"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 text-[#4D595E] dark:text-slate-300 hover:bg-[#E6F5F0]/60 hover:text-[#146B34]"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={handleGoToday}
                className="h-7 rounded-md border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 text-[11px] font-bold text-[#146B34] dark:text-emerald-300"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Tháng sau"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 text-[#4D595E] dark:text-slate-300 hover:bg-[#E6F5F0]/60 hover:text-[#146B34]"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          </div>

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

          {/* Compact 40px cells */}
          <div
            className="grid grid-cols-7 gap-1"
            role="grid"
            aria-label={`Lịch tháng ${viewMonth} năm ${viewYear}`}
          >
            {monthCells.map((cell) => {
              const isToday = cell.iso === todayIso
              const isSelected = cell.iso === selectedDate
              const daySessions = sessionsByDateMap.get(cell.iso) || []
              const dayDeadlines = deadlinesByDateMap.get(cell.iso) || []
              const hasSessions = daySessions.length > 0
              const hasDeadlines = dayDeadlines.length > 0

              let cellStyle =
                'text-[#1B2124] dark:text-slate-200 hover:bg-[#E6F5F0]/55 dark:hover:bg-white/5 border border-transparent'
              let sessDot = 'bg-[#099F69]'
              let dlDot = 'bg-[#F68D2A]'

              if (!cell.inMonth) {
                cellStyle =
                  'text-[#9CAAB1] dark:text-slate-600 hover:bg-[#F4F8FB] dark:hover:bg-white/[0.03] border border-transparent'
                sessDot = 'bg-[#099F69]/40'
                dlDot = 'bg-[#F68D2A]/40'
              }

              if (isSelected && isToday) {
                cellStyle =
                  'bg-[#146B34] text-white font-bold border border-[#146B34] ring-2 ring-[#146B34]/30'
                sessDot = 'bg-white'
                dlDot = 'bg-amber-300'
              } else if (isSelected) {
                cellStyle =
                  'bg-[#E6F5F0] dark:bg-emerald-950/60 text-[#146B34] dark:text-emerald-300 font-bold border-2 border-[#146B34]'
              } else if (isToday) {
                cellStyle =
                  'bg-[#E6F5F0]/50 dark:bg-emerald-950/35 text-[#146B34] dark:text-emerald-300 font-bold border border-[#146B34]/60'
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDay(cell)}
                  aria-label={`${getWeekdayViFromIso(cell.iso)}, ${formatDateVi(cell.iso)}${
                    hasSessions ? `, ${daySessions.length} buổi học` : ''
                  }${hasDeadlines ? `, ${dayDeadlines.length} hạn nộp bài` : ''}`}
                  aria-pressed={isSelected}
                  className={`h-10 w-full min-w-0 rounded-lg flex flex-col items-center justify-center gap-0.5 text-xs tabular-nums transition-colors ${cellStyle}`}
                >
                  <span className="leading-none">{cell.day}</span>
                  <span className="flex items-center justify-center gap-0.5 h-1.5" aria-hidden="true">
                    {hasSessions && <span className={`size-1.5 rounded-full ${sessDot}`} />}
                    {hasDeadlines && <span className={`size-1.5 rounded-full ${dlDot}`} />}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Selected date details: Sessions + Deadlines */}
          <div className="mt-3 pt-3 border-t border-[#DBE6EB] dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#1B2124] dark:text-white truncate">
                  {getWeekdayViFromIso(selectedDate)}, {formatDateVi(selectedDate)}
                </span>
                {selectedDate === todayIso && (
                  <span className="rounded-full bg-[#E6F5F0] dark:bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-[#146B34] dark:text-emerald-300 shrink-0">
                    Hôm nay
                  </span>
                )}
              </div>
              {selectedDaySessions.length + selectedDayDeadlines.length > 0 && (
                <span className="text-[11px] font-semibold tabular-nums text-[#77878F] dark:text-slate-400 shrink-0">
                  {selectedDaySessions.length + selectedDayDeadlines.length} mục
                </span>
              )}
            </div>

            {selectedDaySessions.length === 0 && selectedDayDeadlines.length === 0 ? (
              <p className="text-xs text-[#77878F] dark:text-slate-400">
                Không có buổi học hay hạn nộp bài trong ngày này.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDaySessions.map((sess, idx) => {
                  const badge = getSessionBadgeInfo(sess)
                  const isCancelled = badge.kind === 'CANCELLED'
                  const code = getSessionCode(sess)
                  return (
                    <div
                      key={getSessionKey(sess, idx)}
                      className={`rounded-lg border border-[#BBE4D5]/70 dark:border-emerald-800/40 bg-[#F7FCFA] dark:bg-emerald-950/15 p-2.5 space-y-1.5 ${
                        isCancelled ? 'opacity-75' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold tabular-nums text-[#146B34] dark:text-emerald-300">
                          {formatSessionTimeRange(sess)}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded-full bg-[#E6F5F0] dark:bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                            Buổi học
                          </span>
                          <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                            {code}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailSession(sess)}
                          className={`min-w-0 flex-1 text-left text-xs font-semibold text-[#1B2124] dark:text-slate-100 hover:text-[#146B34] leading-snug break-words ${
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
                            className="inline-flex items-center gap-1 rounded-md bg-[#146B34] hover:bg-[#0F5428] px-2 py-1 text-[11px] font-semibold text-white shrink-0"
                          >
                            Vào Meet
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}

                {selectedDayDeadlines.map((dl) => {
                  const stMeta = getAssignmentStatusMeta(dl.submissionStatus)
                  return (
                    <Link
                      key={dl.assignmentId || dl.id}
                      href={`${ROUTES.assignments}?id=${encodeURIComponent(
                        dl.assignmentId || dl.id
                      )}`}
                      className="block rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/55 dark:bg-amber-950/20 p-2.5 space-y-1 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors no-underline"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-bold tabular-nums text-amber-800 dark:text-amber-300">
                          Hạn {getDeadlineTimeText(dl)}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded-full border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
                            Hạn nộp
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-[#1B2124] dark:text-slate-100 leading-snug break-words">
                        {dl.title}
                      </div>
                      {dl.scheduleCode && (
                        <div className="text-[10px] font-mono font-semibold text-[#77878F] dark:text-slate-400">
                          Lớp {dl.scheduleCode}
                        </div>
                      )}
                    </Link>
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
              <div className="flex items-start justify-between gap-3 border-b border-[#DBE6EB] dark:border-white/10 px-5 py-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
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
                  {detailSession.title && (
                    <p className="text-xs font-medium text-[#146B34] dark:text-emerald-300">
                      {detailSession.title}
                    </p>
                  )}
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

              <div className="px-5 py-4 space-y-3 text-xs sm:text-[13px]">
                <dl className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[17px] text-[#146B34] mt-0.5">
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
                    <span className="material-symbols-outlined text-[17px] text-[#146B34] mt-0.5">
                      person
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-[#77878F] dark:text-slate-400">Giảng viên</dt>
                      <dd className="font-semibold text-[#1B2124] dark:text-white">{instructor}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[17px] text-[#146B34] mt-0.5">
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

                {noteText && (
                  <div className="rounded-lg border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] px-3 py-2 text-xs text-[#4D595E] dark:text-slate-300">
                    <span className="font-semibold text-[#1B2124] dark:text-white">Ghi chú: </span>
                    {noteText}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#DBE6EB] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setDetailSession(null)}
                  className="rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-[#1B2124] dark:text-white"
                >
                  Đóng
                </button>
                {detailSession.meetLink && !isCancelled && (
                  <a
                    href={detailSession.meetLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">videocam</span>
                    Vào Meet
                  </a>
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </>
  )
}
