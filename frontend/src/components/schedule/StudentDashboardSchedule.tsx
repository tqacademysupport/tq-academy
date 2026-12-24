'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import StudentLiveSessionCard from '@/components/cockpit/StudentLiveSessionCard'
import PlacementCards, { type CourseProgressHint } from './PlacementCards'
import {
  addDaysIso,
  apiFetch,
  formatDateVi,
  formatIsoUtc,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  getWeekdayViFromIso,
  parseIsoDateUtc,
  parseTimeRange,
  invalidateAllScheduleCaches,
  type AssignmentDeadlineItem,
  type StudentPlacement,
  type StudentTimetableCourse,
  type StudentTimetableResponse,
  type TimetableSession,
  getAssignmentStatusMeta,
} from './types'

const timeZone = 'Asia/Ho_Chi_Minh'
const weekdayHeaders = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#086fb5] dark:focus-visible:outline-[#7dc1ff]'
const accent = 'text-primary'
const action = 'inline-flex min-h-10 items-center rounded-lg px-3 text-[13px] font-semibold hover:bg-surface-container'
const panel = 'tq-card min-w-0'
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })

type TimelineItem = {
  key: string
  date: string
  start: string
} & ({ session: TimetableSession; deadline?: never } | { deadline: AssignmentDeadlineItem; session?: never })

type RequestState = {
  key: string
  data?: StudentTimetableResponse
  error?: string
}

function monthStart(date: string, offset = 0) {
  const month = parseIsoDateUtc(date)
  month.setUTCDate(1)
  month.setUTCMonth(month.getUTCMonth() + offset)
  return formatIsoUtc(month)
}

function readableDate(date: string) {
  return `${getWeekdayViFromIso(date)}, ${formatDateVi(date)}`
}

function titleOf(session: TimetableSession) {
  return session.sessionTitle?.trim() || session.title?.trim() || session.courseTitle
}

function sessionTimes(session: TimetableSession) {
  const range = parseTimeRange(session.time || '')
  return { start: session.startTime || range.start, end: session.endTime || range.end }
}

function deadlineTime(deadline: AssignmentDeadlineItem) {
  const dueAt = new Date(deadline.dueAt)
  const hasDueAt = Number.isFinite(dueAt.getTime())
  return {
    date: deadline.dueDate?.slice(0, 10) || (hasDueAt ? dateFormat.format(dueAt) : ''),
    start: deadline.dueTime?.slice(0, 5) || (hasDueAt ? timeFormat.format(dueAt) : ''),
  }
}

function sessionState(session: TimetableSession, now: Date) {
  const date = getSessionDateIso(session)
  const { start, end } = sessionTimes(session)
  const today = dateFormat.format(now)
  const time = timeFormat.format(now)
  return {
    date,
    start,
    end,
    upcoming: date > today || (date === today && Boolean(start) && start >= time),
    ongoing: date === today && Boolean(start && end) && start <= time && time < end,
    ended: date < today || (date === today && Boolean(end) && end <= time),
    cancelled: getSessionBadgeInfo(session).kind === 'CANCELLED',
  }
}

function timetableUrl(start: string, end: string, courseId: string) {
  const query = new URLSearchParams({ startDate: start, endDate: end })
  if (courseId) query.set('courseId', courseId)
  return `/api/academic/my-timetable?${query}`
}

function sessionKey(session: TimetableSession) {
  return session.sessionId || session.id || session.key ||
    `${session.scheduleId}-${getSessionDateIso(session)}-${session.time}-${session.sessionNumber ?? ''}`
}

function groupTimeline(data: StudentTimetableResponse | undefined) {
  const items = new Map<string, TimelineItem>()
  for (const session of data?.sessions ?? []) {
    if (getSessionBadgeInfo(session).kind === 'DRAFT') continue
    const date = getSessionDateIso(session)
    const key = `session-${sessionKey(session)}`
    if (date) items.set(key, { key, date, start: sessionTimes(session).start, session })
  }
  for (const deadline of data?.assignmentDeadlines ?? []) {
    const { date, start } = deadlineTime(deadline)
    const id = deadline.assignmentId || deadline.id
    const key = `deadline-${id}`
    if (date && id) items.set(key, { key, date, start, deadline })
  }

  const byDate = new Map<string, TimelineItem[]>()
  const sorted = [...items.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.start || '99:99').localeCompare(b.start || '99:99'))
  for (const item of sorted) {
    const day = byDate.get(item.date) ?? []
    day.push(item)
    byDate.set(item.date, day)
  }
  return byDate
}

function timelineNext(byDate: Map<string, TimelineItem[]>, now: Date) {
  for (const items of byDate.values()) {
    for (const { session } of items) {
      if (!session || session.status === 'COMPLETED') continue
      const state = sessionState(session, now)
      if (state.upcoming && !state.cancelled) return session
    }
  }
}

function Icon({ children }: { children: string }) {
  return <span aria-hidden="true" className="material-symbols-outlined text-[19px]">{children}</span>
}

function MeetLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`${focus} inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 text-xs sm:text-sm font-semibold !text-white no-underline`}>
      <Icon>videocam</Icon> Vào lớp trực tuyến
    </a>
  )
}

function SessionDetail({ session, now, close }: { session: TimetableSession; now: Date; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const title = useId()
  const { date, start, end, ended, ongoing, upcoming, cancelled } = sessionState(session, now)
  const status = getSessionBadgeInfo(session).label
  const query = new URLSearchParams({ scheduleId: session.scheduleId, date })
  if (session.courseId) query.set('courseId', session.courseId)

  useEffect(() => {
    const dialog = modal.current
    if (!dialog) return
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog ref={modal} aria-labelledby={title} onCancel={(event) => { event.preventDefault(); close() }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface p-0 text-on-surface shadow-xl backdrop:bg-slate-950/55">
      <div className="space-y-5 p-5 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {status && <p className={`mb-1 text-[13px] font-semibold ${accent}`}>{status}</p>}
            <h2 id={title} className="break-words text-xl font-bold leading-snug">{titleOf(session)}</h2>
            <p className="mt-1 break-words text-sm text-on-surface-variant">{getSessionCode(session)} · {session.courseTitle}</p>
          </div>
          <button autoFocus type="button" aria-label="Đóng chi tiết buổi học" onClick={close}
            className={`${focus} grid size-10 shrink-0 place-items-center rounded-md hover:bg-surface-container`}>
            <Icon>close</Icon>
          </button>
        </header>
        <dl className="grid gap-3 border-y border-outline-variant py-4 text-sm">
          <div><dt className="text-on-surface-variant">Thời gian</dt><dd className="font-medium">{readableDate(date)}{start && ` · ${start}`}{end && `–${end}`} (giờ Việt Nam)</dd></div>
          <div><dt className="text-on-surface-variant">Giảng viên</dt><dd className="break-words font-medium">{getSessionInstructor(session)}</dd></div>
          {session.room && <div><dt className="text-on-surface-variant">Phòng học</dt><dd className="break-words font-medium">{session.room}</dd></div>}
          {session.originalDate && session.originalDate.slice(0, 10) !== date && (
            <div><dt className="text-on-surface-variant">Ngày học ban đầu</dt><dd>{formatDateVi(session.originalDate)}</dd></div>
          )}
          {(session.changeNote || session.note) && (
            <div><dt className="text-on-surface-variant">Ghi chú</dt><dd className="whitespace-pre-wrap break-words">{session.changeNote || session.note}</dd></div>
          )}
        </dl>
        {!cancelled && (ongoing || upcoming || ended) && (
          <div className="flex flex-wrap gap-2">
            {session.meetLink && (ongoing || upcoming) && <MeetLink href={session.meetLink} />}
            {ended && <Link href={`${ROUTES.recordings}?${query}`} className={`${focus} ${action} ${accent} border border-outline-variant`}>Video buổi học</Link>}
            {upcoming && !ongoing && <Link href={`${ROUTES.attendance}?${query}`} className={`${focus} ${action} ${accent} border border-outline-variant`}>Xin vắng</Link>}
          </div>
        )}
      </div>
    </dialog>
  )
}

function TimelineRow({ item, open }: { item: TimelineItem; open: (session: TimetableSession) => void }) {
  const { session, deadline, start } = item
  const end = session ? sessionTimes(session).end : ''
  const status = session ? getSessionBadgeInfo(session) : null
  const deadlineLabel = 'text-amber-800 dark:text-amber-300'
  return (
    <li className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-3 border-outline-variant py-3 [&+li]:border-t sm:grid-cols-[56px_minmax(0,1fr)]">
      <div className="text-sm font-semibold leading-5 tabular-nums text-on-surface">
        {start || '—'}
        {end && <span className="block font-normal text-on-surface-variant">{end}</span>}
      </div>
      <div className="min-w-0">
        {session ? (
          <button type="button" onClick={() => open(session)} aria-haspopup="dialog"
            className={`${focus} group flex min-h-11 w-full cursor-pointer items-start justify-between gap-2 rounded-md text-left`}>
            <span className="min-w-0">
              <span className={`line-clamp-2 break-words text-[15px] font-semibold leading-snug group-hover:underline ${status?.kind === 'CANCELLED' ? 'line-through' : ''}`}>{titleOf(session)}</span>
              <span className="mt-1 block truncate text-[13px] text-on-surface-variant" title={`${getSessionCode(session)} · ${session.courseTitle}`}>{getSessionCode(session)} · {session.courseTitle}</span>
              {status?.label && <span className={`mt-1 block text-[13px] font-medium ${accent}`}>{status.label}</span>}
            </span>
            <span className="shrink-0 text-on-surface-variant"><Icon>chevron_right</Icon></span>
          </button>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-[15px] font-semibold leading-snug">{deadline.title}</p>
              <p className="mt-1 flex min-w-0 items-baseline gap-1.5 text-[13px] text-on-surface-variant">
                <span className={`shrink-0 font-semibold ${deadlineLabel}`}>Hạn nộp</span>
                <span className={`shrink-0 rounded-full border px-1.5 text-[11px] font-semibold ${getAssignmentStatusMeta(deadline.submissionStatus).badgeClass}`}>
                  {getAssignmentStatusMeta(deadline.submissionStatus).label}
                </span>
                {(deadline.scheduleCode || deadline.courseTitle) && <span className="truncate">· {[deadline.scheduleCode, deadline.courseTitle].filter(Boolean).join(' · ')}</span>}
              </p>
            </div>
            <Link href={`${ROUTES.assignments}?id=${encodeURIComponent(deadline.assignmentId || deadline.id)}`}
              aria-label={`Xem bài: ${deadline.title}`}
              className={`${focus} ${accent} inline-flex min-h-11 shrink-0 items-center rounded-md px-1 text-[13px] font-semibold hover:underline`}>Xem bài</Link>
          </div>
        )}
      </div>
    </li>
  )
}

function MonthCalendar({
  month, today, selected, byDate, pending, failed, shift, select,
}: {
  month: string
  today: string
  selected: string | null
  byDate: Map<string, TimelineItem[]>
  pending: boolean
  failed: boolean
  shift: (month: string | null) => void
  select: (date: string) => void
}) {
  const label = useId()
  const first = parseIsoDateUtc(month)
  const leading = (first.getUTCDay() + 6) % 7
  const days = parseIsoDateUtc(addDaysIso(monthStart(month, 1), -1)).getUTCDate()
  const trailing = (7 - (leading + days) % 7) % 7
  const controls = `${focus} grid h-10 w-9 place-items-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface`
  const emptyCell = 'bg-surface-container-low'

  return (
    <aside aria-labelledby={label} className={`${panel} p-3 min-[380px]:p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 px-0.5">
        <h2 id={label} className="text-[13px] font-semibold text-on-surface-variant">Lịch tháng</h2>
        <button type="button" onClick={() => { shift(null); select(today) }}
          className={`${action} ${focus} ${accent} px-2`}>Hôm nay</button>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
        <p aria-live="polite" className="text-lg font-bold leading-tight tracking-tight tabular-nums">Tháng {first.getUTCMonth() + 1}, {first.getUTCFullYear()}</p>
        <div className="flex shrink-0 gap-px rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
          <button type="button" className={controls} onClick={() => shift(monthStart(month, -1))} aria-label="Tháng trước"><Icon>chevron_left</Icon></button>
          <button type="button" className={controls} onClick={() => shift(monthStart(month, 1))} aria-label="Tháng sau"><Icon>chevron_right</Icon></button>
        </div>
      </div>
      <div className="grid grid-cols-7 rounded-t-lg border border-b-0 border-outline-variant bg-surface-container-low text-center">
        {weekdayHeaders.map((day) => <span key={day} aria-hidden="true" className="py-2 text-xs font-semibold text-on-surface-variant">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-b-lg border border-outline-variant bg-outline-variant text-center">
        {Array.from({ length: leading }, (_, i) => <span key={`leading-${i}`} aria-hidden="true" className={emptyCell} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = addDaysIso(month, i)
          const items = byDate.get(date) ?? []
          const hasSession = items.some((item) => item.session)
          const hasDeadline = items.some((item) => item.deadline)
          const isSelected = selected === date
          const isToday = today === date
          let stateClass = 'bg-surface hover:bg-surface-container'
          if (isSelected) stateClass = 'bg-[#086fb5] font-bold !text-white'
          else if (hasSession) stateClass = 'bg-primary-container font-semibold text-on-primary-container hover:brightness-95'
          else if (hasDeadline) stateClass = 'bg-[#fff0e7] font-semibold text-[#c9471a] hover:brightness-95 dark:bg-[#f05a28]/15 dark:text-[#ff9c78]'
          return (
            <button key={date} type="button" onClick={() => select(date)}
              aria-current={isToday ? 'date' : undefined} aria-pressed={isSelected}
              aria-label={`${readableDate(date)}${hasSession ? ', có buổi học' : ''}${hasDeadline ? ', có hạn nộp' : ''}`}
              className={`${stateClass} relative flex h-10 w-full min-w-0 cursor-pointer items-center justify-center pb-1 text-sm tabular-nums focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 ${isSelected ? 'focus-visible:outline-white' : 'focus-visible:outline-[#086fb5] dark:focus-visible:outline-[#7dc1ff]'} min-[380px]:h-[42px]`}>
              <span className={`grid size-6 max-w-full place-items-center rounded-full ${isToday ? `font-bold ring-1 ring-inset ${isSelected ? 'ring-white' : `${accent} ring-primary`}` : ''}`}>{i + 1}</span>
              <span className="absolute bottom-0.5 flex gap-1" aria-hidden="true">
                {hasSession && <span className={`size-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-[#086fb5] dark:bg-[#7dc1ff]'}`} />}
                {hasDeadline && <span className={`size-1.5 rounded-full ${isSelected ? 'bg-[#ffdcc6]' : 'bg-[#f05a28]'}`} />}
              </span>
            </button>
          )
        })}
        {Array.from({ length: trailing }, (_, i) => <span key={`trailing-${i}`} aria-hidden="true" className={emptyCell} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-0.5 text-[13px] text-on-surface-variant">
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-1.5 rounded-full bg-[#086fb5] dark:bg-[#7dc1ff]" /> Buổi học</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-1.5 rounded-full bg-[#f05a28]" /> Hạn nộp</span>
      </div>
      {pending && <p className="mt-2 text-[13px] text-on-surface-variant" role="status">Đang tải lịch tháng…</p>}
      {failed && <p className="mt-2 text-[13px] text-on-surface-variant">Chưa tải được dấu lịch tháng.</p>}
    </aside>
  )
}

export default function StudentDashboardSchedule({
  compact = false,
  progressByCourse,
}: {
  compact?: boolean
  progressByCourse?: Record<string, CourseProgressHint>
}) {
  const [now, setNow] = useState(() => new Date())
  const [month, setMonth] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [courseId, setCourseId] = useState('')
  const [courses, setCourses] = useState<StudentTimetableCourse[]>([])
  const [request, setRequest] = useState<RequestState | null>(null)
  const [retry, setRetry] = useState(0)
  const [placements, setPlacements] = useState<StudentPlacement[] | null>(null)
  const [detail, setDetail] = useState<TimetableSession | null>(null)
  const heading = useId()

  const today = dateFormat.format(now)
  const visibleMonth = month ?? monthStart(today)
  const weekEnd = addDaysIso(today, 6)
  const monthEnd = addDaysIso(monthStart(visibleMonth, 1), -1)
  const disjoint = !compact && (monthEnd < addDaysIso(today, -1) || visibleMonth > addDaysIso(weekEnd, 1))
  const combineRanges = !compact && !disjoint
  const start = combineRanges && visibleMonth < today ? visibleMonth : today
  const end = combineRanges && monthEnd > weekEnd ? monthEnd : weekEnd
  const firstUrl = timetableUrl(start, end, courseId)
  const monthUrl = disjoint ? timetableUrl(visibleMonth, monthEnd, courseId) : ''
  const requestKey = `${firstUrl}|${monthUrl}|${retry}`
  const current = request?.key === requestKey ? request : undefined
  const data = current?.data
  const pending = !current
  const byDate = groupTimeline(data)
  const timeline = [...byDate.entries()].filter(([date]) => selected ? date === selected : date >= today && date <= weekEnd)
  const activeSession = byDate.get(today)?.find(({ session }) => {
    if (!session) return false
    const state = sessionState(session, now)
    return state.ongoing && !state.cancelled
  })?.session
  const apiNext = data?.nextSession
  const next = activeSession ?? (apiNext && sessionState(apiNext, now).upcoming ? apiNext : timelineNext(byDate, now))
  const nextState = next ? sessionState(next, now) : null
  const showNext = next && nextState && !nextState.cancelled && (nextState.upcoming || nextState.ongoing)
  const notices = new Map<string, { title: string; status: string }>()
  for (const course of data?.unassignedCourses ?? []) {
    notices.set(course.courseId, { title: course.courseTitle, status: 'Đang chờ xếp lớp' })
  }
  for (const course of data?.unpublishedCourses ?? []) {
    notices.set(course.courseId, { title: course.courseTitle, status: 'Lịch chưa công bố' })
  }

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [week, extra] = await Promise.all([
          apiFetch<StudentTimetableResponse>(firstUrl),
          monthUrl ? apiFetch<StudentTimetableResponse>(monthUrl) : undefined,
        ])
        if (!active) return
        const options = new Map<string, StudentTimetableCourse>()
        for (const course of [
          ...(week.courses ?? []), ...(week.myClasses ?? []),
          ...(week.unassignedCourses ?? []), ...(week.unpublishedCourses ?? []),
        ]) {
          options.set(course.courseId, course)
        }
        // Khóa chưa có lớp hoặc tự học vẫn phải chọn được trong bộ lọc.
        for (const item of week.placements ?? []) {
          if (!options.has(item.courseId)) {
            options.set(item.courseId, { courseId: item.courseId, courseTitle: item.courseTitle } as StudentTimetableCourse)
          }
        }
        if (week.courses || !courseId) setCourses([...options.values()])
        setPlacements(week.placements ?? null)
        setRequest({
          key: requestKey,
          data: extra ? {
            ...week,
            sessions: [...week.sessions, ...extra.sessions],
            assignmentDeadlines: [...(week.assignmentDeadlines ?? []), ...(extra.assignmentDeadlines ?? [])],
          } : week,
        })
      } catch (error) {
        if (active) setRequest({ key: requestKey, error: error instanceof Error ? error.message : 'Vui lòng thử lại.' })
      }
    }
    void load()
    return () => { active = false }
  }, [courseId, firstUrl, monthUrl, requestKey])

  const visiblePlacements = (placements ?? []).filter((item) => !courseId || item.courseId === courseId)
  // Tránh lặp thẻ "Buổi học tiếp theo" khi thẻ Placement đã hiển thị cùng lớp và nút Vào lớp trực tuyến.
  const nextCoveredByPlacement = Boolean(
    next &&
    visiblePlacements.some(
      (p) => p.placementState === 'PUBLISHED' && p.currentSchedule?.id === next.scheduleId
    )
  )
  // Buổi gần nhất của đúng lớp, lấy từ dữ liệu lịch đã tải.
  const upcomingSessions = [...(data?.sessions ?? []), ...(data?.nextSession ? [data.nextSession] : [])]
    .filter((session) => {
      const state = sessionState(session, now)
      return getSessionBadgeInfo(session).kind !== 'DRAFT' && !state.cancelled && (state.ongoing || state.upcoming)
    })
    .sort((a, b) => `${getSessionDateIso(a)} ${sessionTimes(a).start}`.localeCompare(`${getSessionDateIso(b)} ${sessionTimes(b).start}`))

  const headingText = selected ? readableDate(selected) : '7 ngày tới'
  const displayTimeline: typeof timeline = []
  let slots = compact ? 4 : Infinity
  for (const [date, items] of timeline) {
    if (!slots) break
    const visibleItems = items.slice(0, slots)
    displayTimeline.push([date, visibleItems])
    slots -= visibleItems.length
  }

  return (
    <section aria-labelledby={heading} className="@container min-w-0 space-y-5 text-on-surface">
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id={heading} className="text-lg font-bold">Lịch học của tôi</h2>
          <Link href={ROUTES.schedule} className={`${focus} ${action} ${accent} px-1`}>Xem lịch đầy đủ <Icon>chevron_right</Icon></Link>
        </div>
      ) : (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 id={heading} className="text-[26px] font-bold tracking-tight sm:text-[28px]">Lịch học của tôi</h1>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold">
            Khóa học
            <select value={courseId} onChange={(event) => setCourseId(event.target.value)}
              className={`${focus} min-h-11 w-52 max-w-full truncate rounded-md border-outline-variant bg-surface text-sm text-on-surface`}>
              <option value="">Tất cả khóa học</option>
              {courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.courseTitle}</option>)}
            </select>
          </label>
        </header>
      )}

      <PlacementCards
        placements={visiblePlacements}
        sessions={upcomingSessions}
        progressByCourse={progressByCourse}
        onOpenSession={setDetail}
        onReported={() => { invalidateAllScheduleCaches(); setRetry((value) => value + 1) }}
      />

      {!compact && next && next.scheduleId && <StudentLiveSessionCard scheduleId={next.scheduleId} sessionDate={getSessionDateIso(next)} />}

      {showNext && !nextCoveredByPlacement && (
        <div className={`${panel} flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5`}>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[13px] font-semibold text-on-surface-variant">{nextState.ongoing ? 'Đang diễn ra' : 'Buổi học tiếp theo'}</p>
            <button type="button" aria-haspopup="dialog" onClick={() => setDetail(next)}
              className={`${focus} mt-1 max-w-full cursor-pointer rounded-md text-left text-base font-semibold leading-snug hover:underline`}>
              <span className="line-clamp-2 break-words">{titleOf(next)}</span>
            </button>
            <p className="mt-1 break-words text-sm tabular-nums text-on-surface-variant">{readableDate(nextState.date)}{nextState.start && ` · ${nextState.start}${nextState.end ? `–${nextState.end}` : ''}`} · {getSessionCode(next)}</p>
          </div>
          {next.meetLink && /^https?:\/\//i.test(next.meetLink.trim()) && <MeetLink href={next.meetLink.trim()} />}
        </div>
      )}

      <div className={compact ? '' : 'grid min-w-0 items-start gap-4 @[720px]:grid-cols-[minmax(0,1fr)_320px]'}>
        <section aria-label="Mốc thời gian" className={panel}>
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-4 sm:px-5">
            <div>
              <h2 className="text-base font-semibold">Mốc thời gian</h2>
              <p aria-live="polite" className="mt-1 text-[13px] tabular-nums text-on-surface-variant">
                {selected ? headingText : `${formatDateVi(today)} – ${formatDateVi(weekEnd)}`}
              </p>
            </div>
            {!compact && (selected || month) && (
              <button type="button" onClick={() => { setSelected(null); setMonth(null) }} className={`${focus} ${action} ${accent} px-1`}>7 ngày tới</button>
            )}
          </header>
          {pending ? (
            <p role="status" className="border-t border-outline-variant px-4 py-5 text-sm text-on-surface-variant sm:px-5">Đang tải lịch học…</p>
          ) : current.error ? (
            <div role="alert" className="border-t border-outline-variant px-4 py-4 text-sm sm:px-5">
              <p className="font-semibold">Không thể tải lịch học</p>
              <p className="mt-1 break-words text-on-surface-variant">{current.error}</p>
              <button type="button" className={`${focus} ${action} ${accent} mt-2 border border-outline-variant`} onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
            </div>
          ) : displayTimeline.length ? (
            <div>
              {displayTimeline.map(([date, items]) => (
                <div key={date}>
                  <h3 className={`border-y border-outline-variant bg-surface-container-low px-4 py-2 text-[13px] font-semibold sm:px-5 ${date === today ? accent : 'text-on-surface-variant'}`}>
                    {date === today ? `Hôm nay · ${formatDateVi(date)}` : readableDate(date)}
                  </h3>
                  <ul className="px-4 sm:px-5">{items.map((item) => <TimelineRow key={item.key} item={item} open={setDetail} />)}</ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="border-t border-outline-variant px-4 py-5 text-sm text-on-surface-variant sm:px-5">
              {selected ? 'Ngày này không có buổi học hoặc hạn nộp.' : 'Không có buổi học hoặc hạn nộp trong 7 ngày tới.'}
            </p>
          )}
        </section>
        {!compact && (
          <MonthCalendar month={visibleMonth} today={today} selected={selected} byDate={byDate}
            pending={pending} failed={Boolean(current?.error)} shift={(value) => { setMonth(value); setSelected(null) }} select={setSelected} />
        )}
      </div>

      {!compact && !placements && notices.size > 0 && (
        <section aria-label="Lịch chưa có" className="border-t border-outline-variant pt-4">
          <h2 className="text-base font-semibold">Lịch chưa có</h2>
          <ul className="mt-1 divide-y divide-outline-variant">
            {[...notices].map(([id, notice]) => (
              <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="break-words font-semibold">{notice.title}</span>
                <span className="text-[13px] text-on-surface-variant">{notice.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {detail && <SessionDetail session={detail} now={now} close={() => setDetail(null)} />}
    </section>
  )
}
