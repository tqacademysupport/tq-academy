'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  StudentTimetableResponse,
  TimetableSession,
  addDaysIso,
  apiFetch,
  buildWeekDays,
  formatDateVi,
  getMondayOfWeekIso,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  getTodayVnIso,
  getWeekdayViFromIso,
} from './types'

type ViewPreference = 'auto' | 'grid' | 'list'

export default function StudentTimetableView() {
  const todayVn = useMemo(() => getTodayVnIso(), [])
  const [weekStart, setWeekStart] = useState<string>(() => getMondayOfWeekIso(getTodayVnIso()))
  const [viewPref, setViewPref] = useState<ViewPreference>('auto')

  const [data, setData] = useState<StudentTimetableResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadTimetable = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch<StudentTimetableResponse>(
        `/api/academic/my-timetable?weekStart=${encodeURIComponent(weekStart)}`
      )
      setData(res)
      setLoaded(true)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải thời khóa biểu của bạn. Vui lòng thử lại.'
      )
    } finally {
      setLoading(false)
    }
  }, [weekStart])

  useEffect(() => {
    void loadTimetable()
  }, [loadTimetable])

  const weekDays = useMemo(() => {
    if (data?.days && data.days.length === 7) return data.days
    return buildWeekDays(weekStart)
  }, [data, weekStart])

  const sessions = useMemo(() => data?.sessions || [], [data])

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, TimetableSession[]>()
    for (const day of weekDays) map.set(day.date, [])
    for (const sess of sessions) {
      const dateKey = getSessionDateIso(sess)
      const list = map.get(dateKey) || []
      list.push(sess)
      map.set(dateKey, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    }
    return map
  }, [sessions, weekDays])

  const nextSession = data?.nextSession || null
  const unassignedCourses = data?.unassignedCourses || []
  const unpublishedCourses = data?.unpublishedCourses || []
  const hasPendingCourses = unassignedCourses.length > 0 || unpublishedCourses.length > 0
  const hasAnyCourseOrSession =
    sessions.length > 0 || Boolean(nextSession) || hasPendingCourses

  const renderSessionCard = (sess: TimetableSession, compact = false) => {
    const badge = getSessionBadgeInfo(sess)
    const isCancelled = badge.kind === 'CANCELLED'
    const dateIso = getSessionDateIso(sess)
    const code = getSessionCode(sess)
    const instructor = getSessionInstructor(sess)
    const recordingsHref = sess.courseId
      ? `/dashboard/recordings?courseId=${encodeURIComponent(sess.courseId)}`
      : '/dashboard/recordings'
    const attendanceHref = sess.courseId
      ? `/dashboard/attendance?courseId=${encodeURIComponent(sess.courseId)}`
      : '/dashboard/attendance'

    return (
      <div
        className={`rounded-xl border p-3 transition-colors space-y-2 ${badge.cardAccentClass}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
            {code}
          </span>
          {badge.label && (
            <span
              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.badgeClass}`}
            >
              {badge.label}
            </span>
          )}
        </div>

        <div>
          <h3
            className={`text-xs sm:text-sm font-bold text-on-surface leading-snug ${
              isCancelled ? 'line-through opacity-75' : ''
            }`}
          >
            {sess.courseTitle}
          </h3>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">GV: {instructor}</p>
        </div>

        <div className="space-y-1 text-[11px] text-on-surface-variant">
          <div className="flex items-center gap-1 font-semibold tabular-nums text-on-surface">
            <span className="material-symbols-outlined text-[14px] text-primary">schedule</span>
            <span>
              {!compact && dateIso ? `${getWeekdayViFromIso(dateIso)}, ${formatDateVi(dateIso)} · ` : ''}
              {sess.time}
            </span>
          </div>
          {sess.room && (
            <div className="flex items-center gap-1 truncate">
              <span className="material-symbols-outlined text-[14px]">meeting_room</span>
              <span className="truncate">{sess.room}</span>
            </div>
          )}
          {sess.originalDate && sess.originalDate !== dateIso && (
            <div className="text-[11px] text-amber-700 dark:text-amber-300">
              Dời từ ngày {formatDateVi(sess.originalDate)}
            </div>
          )}
          {sess.note && (
            <div className="rounded-md bg-surface-container/60 px-2 py-1 text-[11px] text-on-surface-variant">
              {sess.note}
            </div>
          )}
        </div>

        <div className="pt-1 space-y-2">
          {sess.meetLink && !isCancelled && (
            <a
              href={sess.meetLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[15px]">videocam</span>
              Vào Meet
            </a>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
            <Link
              href={recordingsHref}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span className="material-symbols-outlined text-[14px]">smart_display</span>
              Video buổi học
            </Link>
            <Link
              href={attendanceHref}
              className="inline-flex items-center gap-1 font-semibold text-on-surface-variant hover:text-on-surface hover:underline"
            >
              <span className="material-symbols-outlined text-[14px]">event_busy</span>
              Đơn xin vắng
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-on-surface">
            Thời khóa biểu của tôi
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Lịch học chính thức theo tuần (giờ Việt Nam · UTC+7), phòng học trực tuyến và học liệu buổi học.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">event_busy</span>
            Đơn xin vắng
          </Link>
          <Link
            href="/dashboard/recordings"
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">video_library</span>
            Video buổi học
          </Link>
        </div>
      </div>

      {/* Loading skeleton — NEVER flash empty state while loading */}
      {loading || !loaded ? (
        <div className="space-y-4">
          <div className="h-32 rounded-2xl border border-outline-variant bg-surface-container/50 animate-pulse" />
          <div className="h-14 rounded-2xl border border-outline-variant bg-surface-container/50 animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div
                key={i}
                className="h-52 rounded-2xl border border-outline-variant bg-surface-container/50 animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-outline-variant bg-surface p-10 text-center space-y-3 shadow-sm">
          <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
          <h2 className="text-base font-bold text-on-surface">Không tải được thời khóa biểu</h2>
          <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={loadTimetable}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Thử lại
          </button>
        </div>
      ) : (
        <>
          {/* Highlighted Next Session Card */}
          {nextSession && (() => {
            const nextBadge = getSessionBadgeInfo(nextSession)
            const nextDate = getSessionDateIso(nextSession)
            const nextCancelled = nextBadge.kind === 'CANCELLED'
            return (
              <div className="rounded-2xl border border-[#3385F0]/35 bg-gradient-to-r from-[#EAF3FD] via-[#F4F9FF] to-[#E6F5F0]/70 dark:from-[#143560]/70 dark:via-[#111D2E] dark:to-emerald-950/40 p-4 sm:p-5 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#3385F0] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <span className="material-symbols-outlined text-[13px]">upcoming</span>
                        Buổi sắp tới
                      </span>
                      <span className="rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-white/80 dark:bg-[#143560] px-2 py-0.5 font-mono text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                        {getSessionCode(nextSession)}
                      </span>
                      {nextBadge.label && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${nextBadge.badgeClass}`}
                        >
                          {nextBadge.label}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-on-surface">
                      {nextSession.courseTitle}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-semibold text-on-surface tabular-nums">
                        <span className="material-symbols-outlined text-[15px] text-primary">
                          calendar_clock
                        </span>
                        {nextDate
                          ? `${getWeekdayViFromIso(nextDate)}, ${formatDateVi(nextDate)}`
                          : ''}{' '}
                        · {nextSession.time} (Giờ VN)
                      </span>
                      <span>GV: {getSessionInstructor(nextSession)}</span>
                      {nextSession.room && <span>Phòng: {nextSession.room}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {nextSession.meetLink && !nextCancelled && (
                      <a
                        href={nextSession.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm"
                      >
                        <span className="material-symbols-outlined text-[18px]">videocam</span>
                        Vào Meet
                      </a>
                    )}
                    <Link
                      href={
                        nextSession.courseId
                          ? `/dashboard/recordings?courseId=${encodeURIComponent(nextSession.courseId)}`
                          : '/dashboard/recordings'
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-[16px]">smart_display</span>
                      Video buổi học
                    </Link>
                    <Link
                      href={
                        nextSession.courseId
                          ? `/dashboard/attendance?courseId=${encodeURIComponent(nextSession.courseId)}`
                          : '/dashboard/attendance'
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-[16px]">event_busy</span>
                      Đơn xin vắng
                    </Link>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Pending Courses Status Cards (100% server-driven) */}
          {hasPendingCourses && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {unassignedCourses.map((course) => (
                <div
                  key={course.enrollmentId || course.courseId}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 p-4"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                      <span className="material-symbols-outlined text-[13px]">hourglass_top</span>
                      Đang chờ xếp lớp
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-on-surface">
                      {course.courseTitle}
                    </h3>
                    {course.instructor && (
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Giảng viên: {course.instructor}
                      </p>
                    )}
                    <p className="text-xs text-amber-900/90 dark:text-amber-200/90 mt-1">
                      Trung tâm đang xếp lớp học phần phù hợp và sẽ gửi email thông báo khi hoàn tất.
                    </p>
                  </div>
                  <Link
                    href="/contact"
                    className="shrink-0 text-xs font-semibold text-primary hover:underline"
                  >
                    Liên hệ
                  </Link>
                </div>
              ))}

              {unpublishedCourses.map((course) => (
                <div
                  key={course.enrollmentId || `${course.courseId}-${course.scheduleCode || ''}`}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD]/60 dark:bg-[#143560]/35 p-4"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDCFB] dark:border-[#244E86] bg-white dark:bg-[#143560] px-2.5 py-0.5 text-[11px] font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                      <span className="material-symbols-outlined text-[13px]">schedule</span>
                      Lớp chưa công bố lịch
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-on-surface">
                      {course.courseTitle}
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {course.scheduleCode ? `[${course.scheduleCode}] ` : ''}
                      {course.scheduleName || 'Đã xếp vào lớp học phần'}
                      {course.instructor ? ` · GV: ${course.instructor}` : ''}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Thời khóa biểu chi tiết sẽ hiển thị ngay khi giảng viên công bố lịch học.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Week Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                Tuần trước
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(getMondayOfWeekIso(todayVn))}
                className="rounded-xl border border-primary/30 bg-primary-container/60 px-3 py-1.5 text-xs font-bold text-on-primary-container hover:bg-primary-container"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Tuần sau
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
              <span className="text-xs font-bold tabular-nums text-on-surface">
                {formatDateVi(weekDays[0]?.date)} – {formatDateVi(weekDays[6]?.date)}
              </span>
              {/* View mode switcher */}
              <div className="inline-flex rounded-xl border border-outline-variant bg-surface-container/60 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewPref('grid')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    viewPref === 'grid' || viewPref === 'auto'
                      ? 'md:bg-surface md:text-primary md:shadow-sm'
                      : ''
                  } ${viewPref === 'grid' ? 'bg-surface text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  <span className="material-symbols-outlined text-[15px]">calendar_view_week</span>
                  <span className="hidden sm:inline">Lưới tuần</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewPref('list')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    viewPref === 'list'
                      ? 'bg-surface text-primary shadow-sm'
                      : viewPref === 'auto'
                        ? 'max-md:bg-surface max-md:text-primary max-md:shadow-sm text-on-surface-variant'
                        : 'text-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">view_agenda</span>
                  <span className="hidden sm:inline">Danh sách ngày</span>
                </button>
              </div>
            </div>
          </div>

          {/* Empty state when student has NO courses / NO sessions at all */}
          {!hasAnyCourseOrSession ? (
            <div className="rounded-2xl border border-outline-variant bg-surface p-10 sm:p-12 text-center space-y-3 shadow-sm">
              <span className="material-symbols-outlined text-5xl text-on-surface-variant/60">
                calendar_month
              </span>
              <h2 className="text-base font-bold text-on-surface">
                Bạn chưa có lịch học nào trong tuần này
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto">
                Sau khi ghi danh khóa học và được trung tâm công bố lớp học phần, thời khóa biểu của bạn sẽ xuất hiện tự động tại đây.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/dashboard/courses"
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Khám phá khóa học
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
                >
                  Liên hệ hỗ trợ học vụ
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* DESKTOP WEEK GRID (default on md+, or when explicitly toggled to 'grid') */}
              <div
                className={
                  viewPref === 'grid'
                    ? 'overflow-x-auto pb-1'
                    : viewPref === 'list'
                      ? 'hidden'
                      : 'hidden md:block'
                }
              >
                <div className="grid grid-cols-7 gap-3 min-w-[820px]">
                  {weekDays.map((day) => {
                    const isToday = day.date === todayVn
                    const daySessions = sessionsByDate.get(day.date) || []
                    return (
                      <div
                        key={day.date}
                        className={`flex min-h-[240px] flex-col rounded-2xl border overflow-hidden ${
                          isToday
                            ? 'border-primary ring-1 ring-primary/30 bg-surface'
                            : 'border-outline-variant bg-surface'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between px-3 py-2.5 border-b ${
                            isToday
                              ? 'bg-primary-container/70 border-primary/25 text-on-primary-container'
                              : 'bg-surface-container/60 border-outline-variant text-on-surface'
                          }`}
                        >
                          <span className="text-xs font-bold">{day.weekday}</span>
                          <span className="text-xs font-semibold tabular-nums">
                            {day.shortDate}
                          </span>
                        </div>
                        <div className="flex-1 p-2 space-y-2">
                          {daySessions.length === 0 ? (
                            <div className="flex h-full min-h-[120px] items-center justify-center text-[11px] text-on-surface-variant/60">
                              Trống lịch
                            </div>
                          ) : (
                            daySessions.map((sess, idx) => (
                              <React.Fragment
                                key={
                                  sess.id ||
                                  sess.sessionId ||
                                  `${sess.scheduleId}-${day.date}-${idx}`
                                }
                              >
                                {renderSessionCard(sess, true)}
                              </React.Fragment>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* MOBILE DAY-BY-DAY LIST (default on < md, or when explicitly toggled to 'list') */}
              <div
                className={
                  viewPref === 'list'
                    ? 'space-y-3'
                    : viewPref === 'grid'
                      ? 'hidden'
                      : 'space-y-3 md:hidden'
                }
              >
                {weekDays.map((day) => {
                  const isToday = day.date === todayVn
                  const daySessions = sessionsByDate.get(day.date) || []
                  return (
                    <div
                      key={day.date}
                      className={`rounded-2xl border overflow-hidden ${
                        isToday
                          ? 'border-primary ring-1 ring-primary/25 bg-surface'
                          : 'border-outline-variant bg-surface'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between px-4 py-2.5 border-b ${
                          isToday
                            ? 'bg-primary-container/70 border-primary/25 text-on-primary-container'
                            : 'bg-surface-container/55 border-outline-variant text-on-surface'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">{day.weekday}</span>
                          <span className="text-xs font-semibold tabular-nums opacity-85">
                            {formatDateVi(day.date)}
                          </span>
                          {isToday && (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                              Hôm nay
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                          {daySessions.length} buổi
                        </span>
                      </div>
                      <div className="p-3 space-y-2.5">
                        {daySessions.length === 0 ? (
                          <p className="py-2 text-center text-xs text-on-surface-variant/75">
                            Không có buổi học trong ngày này.
                          </p>
                        ) : (
                          daySessions.map((sess, idx) => (
                            <React.Fragment
                              key={
                                sess.id ||
                                sess.sessionId ||
                                `${sess.scheduleId}-${day.date}-${idx}`
                              }
                            >
                              {renderSessionCard(sess, true)}
                            </React.Fragment>
                          ))
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Notice if this specific week has 0 sessions while student has pending or other-week sessions */}
              {sessions.length === 0 && (
                <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-4 text-center text-xs text-on-surface-variant">
                  Tuần {formatDateVi(weekDays[0]?.date)} – {formatDateVi(weekDays[6]?.date)} không có buổi học nào được công bố. Bạn có thể bấm{' '}
                  <strong>Tuần trước</strong> hoặc <strong>Tuần sau</strong> để xem các tuần khác.
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
