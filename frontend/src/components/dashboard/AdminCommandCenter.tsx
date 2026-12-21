'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import DuotoneIcon, { KpiIllustration, type KpiKind } from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import {
  apiFetch,
  getMondayOfWeekIso,
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  getTodayVnIso,
  type AdminTimetableResponse,
  type TimetableSession,
} from '@/components/schedule/types'

type LoadState = 'loading' | 'ok' | 'error'

interface Props {
  adminState: LoadState
  adminStats: any
  onRetryStats: () => void
  activeCourseCount: number
  totalLessons: number
  notifications: any[]
}

const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]'
const PRESS = `transition-[color,background-color,border-color,transform] duration-150 ${EASE} active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100`
const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'

const fmt = (val: number) => new Intl.NumberFormat('vi-VN').format(val || 0)

function formatTodayVn() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
}

export default function AdminCommandCenter({
  adminState,
  adminStats,
  onRetryStats,
  activeCourseCount,
  totalLessons,
  notifications,
}: Props) {
  const [todayLabel, setTodayLabel] = useState('')
  const [sessions, setSessions] = useState<TimetableSession[]>([])
  const [ttState, setTtState] = useState<LoadState>('loading')

  useEffect(() => {
    setTodayLabel(formatTodayVn())
  }, [])

  const loadToday = useCallback(async () => {
    setTtState('loading')
    try {
      const weekStart = getMondayOfWeekIso(getTodayVnIso())
      const data = await apiFetch<AdminTimetableResponse>(
        `/api/admin/schedules/timetable?weekStart=${encodeURIComponent(weekStart)}`
      )
      setSessions(Array.isArray(data?.sessions) ? data.sessions : [])
      setTtState('ok')
    } catch {
      setSessions([])
      setTtState('error')
    }
  }, [])

  useEffect(() => {
    loadToday()
  }, [loadToday])

  const todaySessions = useMemo(() => {
    const today = getTodayVnIso()
    return sessions
      .filter((s) => getSessionDateIso(s) === today && !s.isCancelled)
      .sort((a, b) => (a.startTime || a.time || '').localeCompare(b.startTime || b.time || ''))
  }, [sessions])

  const kpis: { label: string; value: number | undefined; kind: KpiKind; href: string; hint: string }[] = [
    { label: 'Chờ xếp lớp', value: adminStats?.waitingClassCount, kind: 'waiting', href: `${ROUTES.admin_schedules}?tab=unassigned`, hint: 'Học viên chờ trung tâm xếp lớp' },
    { label: 'Phản hồi lịch mở', value: adminStats?.openScheduleConflictsCount, kind: 'conflict', href: `${ROUTES.admin_schedules}?tab=conflicts`, hint: 'Học viên báo vướng lịch' },
    { label: 'Buổi sắp tới thiếu link', value: adminStats?.upcomingMissingLinkCount, kind: 'missing_link', href: `${ROUTES.admin_schedules}?tab=timetable`, hint: 'Cần bổ sung link phòng học' },
    { label: 'Giao dịch cần đối soát', value: adminStats?.needsReviewOrdersCount, kind: 'review_order', href: `${ROUTES.admin_operations}?status=NEEDS_REVIEW`, hint: 'Đơn cần kiểm tra thủ công' },
  ]

  const shortcuts = [
    { title: 'Lịch học & Xếp lớp', desc: 'Ca học, học viên chờ xếp lớp, phản hồi lịch.', href: ROUTES.admin_schedules, icon: 'calendar_month' },
    { title: 'Khóa học & Giáo trình', desc: 'Chương, bài học và học liệu.', href: ROUTES.admin_courses, icon: 'menu_book' },
    { title: 'Thành viên & Phân quyền', desc: 'Tài khoản, vai trò, cấp/thu hồi khóa học.', href: ROUTES.users, icon: 'groups' },
    { title: 'Chấm bài & Điểm', desc: 'Hàng chờ chấm và kết quả học tập.', href: ROUTES.instructor_grading, icon: 'grading' },
    { title: 'Lịch dạy toàn trường', desc: 'Theo dõi ca dạy và link phòng học.', href: ROUTES.instructor_schedule, icon: 'event_note' },
  ]

  const scale: { label: string; value: string; icon: string; href: string }[] = [
    { label: 'Khóa học đang mở', value: fmt(activeCourseCount), icon: 'school', href: ROUTES.admin_courses },
    {
      label: 'Tổng thành viên',
      value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
      icon: 'groups',
      href: ROUTES.users,
    },
    { label: 'Tổng bài giảng', value: fmt(totalLessons), icon: 'menu_book', href: ROUTES.admin_courses },
  ]

  return (
    <div className="space-y-6">
      {/* Header điều hành */}
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EAF3FD] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A54C2] dark:bg-[#143560] dark:text-[#8EC5FF]">
              <span className="size-1.5 rounded-full bg-[#0A54C2] dark:bg-[#7DC1FF]" aria-hidden="true" />
              Admin Portal · Trung tâm điều hành đào tạo
            </span>
            {todayLabel && (
              <span className="text-xs font-medium capitalize text-on-surface-variant tabular-nums">{todayLabel}</span>
            )}
          </div>
          <h1 className="academy-page-title text-on-surface">Trung tâm điều hành đào tạo</h1>
          <p className="max-w-2xl text-xs leading-relaxed text-on-surface-variant sm:text-[13px]">
            Việc học vụ cần xử lý, lịch học diễn ra hôm nay và quy mô đào tạo trong một màn hình.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.admin_schedules}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] px-4 text-xs font-semibold text-white no-underline hover:bg-[#0844A0] sm:text-[13px] ${PRESS} ${FOCUS}`}
          >
            <DuotoneIcon name="calendar_month" size={17} />
            Lịch &amp; Lớp học
          </Link>
          <Link
            href={ROUTES.admin_analytics}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4EAF2] bg-white px-3.5 text-xs font-semibold text-[#0F2350] no-underline hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:border-white/10 dark:bg-[#172130] dark:text-slate-200 sm:text-[13px] ${PRESS} ${FOCUS}`}
          >
            <DuotoneIcon name="insights" size={17} />
            Learning Analytics
          </Link>
          <Link
            href={`${ROUTES.admin_schedules}?tab=unassigned`}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F05A28]/40 bg-[#FFF0E7] px-3.5 text-xs font-semibold text-[#B8400F] no-underline hover:border-[#F05A28] dark:border-[#F05A28]/40 dark:bg-[#F05A28]/10 dark:text-[#FF8A5C] sm:text-[13px] ${PRESS} ${FOCUS}`}
          >
            <DuotoneIcon name="bolt" size={17} />
            Xếp lớp nhanh
          </Link>
        </div>
      </header>

      {/* Hàng 1: KPI học vụ ưu tiên */}
      <section aria-label="Việc học vụ cần xử lý" className="space-y-2">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((item) => {
            const known = adminState === 'ok' && typeof item.value === 'number'
            const count = known ? (item.value as number) : 0
            const hot = known && count > 0
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`tq-kpi group flex min-w-0 items-center justify-between gap-3 p-4 no-underline sm:p-5 ${FOCUS} ${
                  hot ? '!border-[#F05A28]/40 hover:!border-[#F05A28]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-surface-variant">{item.label}</div>
                  <div
                    className={`mt-2 text-3xl font-bold leading-none tabular-nums ${hot ? 'text-[#C2410C] dark:text-[#FF8A5C]' : 'text-on-surface'}`}
                    aria-busy={adminState === 'loading'}
                  >
                    {adminState === 'loading' ? '…' : known ? fmt(count) : '—'}
                  </div>
                  <div className="mt-2 text-[11px] text-on-surface-variant">
                    {adminState === 'error' ? 'Chưa tải được số liệu' : item.hint}
                  </div>
                </div>
                <KpiIllustration kind={item.kind} size={64} />
              </Link>
            )
          })}
        </div>
        <p className="mb-0 flex flex-wrap items-center gap-x-2 text-xs text-on-surface-variant">
          {adminState === 'error' ? (
            <>
              <span>Chưa tải được số liệu vận hành — hiển thị “—” thay vì số giả.</span>
              <button
                type="button"
                onClick={onRetryStats}
                className={`rounded-md font-semibold text-[#0A54C2] hover:underline dark:text-[#8EC5FF] ${FOCUS}`}
              >
                Thử lại
              </button>
            </>
          ) : null}
          <span>
            Doanh thu &amp; đối soát chi tiết:{' '}
            <Link href={ROUTES.admin_operations} className="font-semibold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">
              Mở Vận hành
            </Link>
          </span>
        </p>
      </section>

      {/* Hàng 2: Nhịp điều hành & quy mô */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="admin-today-title" className="tq-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="admin-today-title" className="tq-section-title mb-0">Lịch học diễn ra hôm nay</h2>
                {ttState === 'ok' && <span className="tq-badge">{fmt(todaySessions.length)} buổi</span>}
              </div>
              <Link
                href={`${ROUTES.admin_schedules}?tab=timetable`}
                className={`rounded-md text-xs font-semibold text-[#0A54C2] hover:underline dark:text-[#8EC5FF] ${FOCUS}`}
              >
                Mở thời khóa biểu
              </Link>
            </div>

            {ttState === 'loading' ? (
              <SkeletonBlock rows={3} className="h-16" />
            ) : ttState === 'error' ? (
              <ErrorBlock message="Chưa tải được lịch học hôm nay." onRetry={loadToday} />
            ) : todaySessions.length === 0 ? (
              <EmptyBlock
                icon="event_available"
                title="Hôm nay chưa có buổi học nào"
                hint="Các buổi đã hủy không được hiển thị."
              />
            ) : (
              <ul className="divide-y divide-[#E4EAF2] border-t border-[#E4EAF2] dark:divide-white/10 dark:border-white/10">
                {todaySessions.map((s, i) => {
                  const hasLink = Boolean(s.meetLink)
                  return (
                    <li
                      key={s.key || s.id || `${s.scheduleId}-${s.sessionId || i}`}
                      className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="w-[108px] shrink-0 whitespace-nowrap pt-0.5 text-[13px] font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">
                          {s.time || s.startTime || '—'}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tq-badge">{getSessionCode(s)}</span>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                hasLink ? 'text-[#146B34] dark:text-[#6EE7A0]' : 'text-[#B45309] dark:text-[#FBBF24]'
                              }`}
                            >
                              <DuotoneIcon name={hasLink ? 'videocam' : 'link_off'} size={14} />
                              {hasLink ? 'Có link Meet' : 'Thiếu link'}
                            </span>
                          </div>
                          <p className="mb-0 mt-1 truncate text-[13.5px] font-semibold text-on-surface">{s.courseTitle}</p>
                          <p className="mb-0 truncate text-xs text-on-surface-variant">{getSessionInstructor(s)}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {hasLink && (
                          <a
                            href={s.meetLink as string}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex h-8 items-center rounded-lg bg-[#0A54C2] px-3 text-xs font-semibold text-white no-underline hover:bg-[#0844A0] ${PRESS} ${FOCUS}`}
                          >
                            Mở phòng
                          </a>
                        )}
                        <Link
                          href={`${ROUTES.admin_schedules}?tab=timetable`}
                          className={`inline-flex h-8 items-center rounded-lg border border-[#E4EAF2] px-3 text-xs font-semibold text-[#182033] no-underline hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:border-white/10 dark:text-slate-200 ${PRESS} ${FOCUS}`}
                        >
                          {hasLink ? 'Chi tiết' : 'Bổ sung link'}
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="admin-shortcuts-title" className="tq-card space-y-3 p-5 sm:p-6">
            <h2 id="admin-shortcuts-title" className="tq-section-title mb-0">Điều phối học vụ nhanh</h2>
            <div className="divide-y divide-[#E4EAF2] border-t border-[#E4EAF2] dark:divide-white/10 dark:border-white/10">
              {shortcuts.map((item) => (
                <Link
                  key={item.title}
                  href={item.href}
                  className={`group -mx-2 grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-3 no-underline hover:bg-[#F7FAFE] dark:hover:bg-white/[0.03] ${PRESS} ${FOCUS}`}
                >
                  <DuotoneIcon name={item.icon} size={22} className="text-[#0A54C2] dark:text-[#8EC5FF]" />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-semibold text-on-surface">{item.title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-on-surface-variant">{item.desc}</span>
                  </span>
                  <DuotoneIcon
                    name="chevron_right"
                    size={17}
                    className={`text-[#94A3B8] motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5`}
                  />
                </Link>
              ))}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="admin-scale-title" className="tq-card space-y-3 p-5 sm:p-6">
            <h2 id="admin-scale-title" className="tq-section-title mb-0">Quy mô đào tạo</h2>
            <ul className="m-0 list-none divide-y divide-[#E4EAF2] border-t border-[#E4EAF2] p-0 dark:divide-white/10 dark:border-white/10">
              {scale.map((row) => (
                <li key={row.label}>
                <Link
                  href={row.href}
                  className={`-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 no-underline hover:bg-[#F7FAFE] dark:hover:bg-white/[0.03] ${PRESS} ${FOCUS}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <DuotoneIcon name={row.icon} size={20} className="text-[#0A54C2] dark:text-[#8EC5FF]" />
                    <span className="truncate text-[13px] font-medium text-on-surface-variant">{row.label}</span>
                  </div>
                  <span className="text-xl font-bold tabular-nums text-on-surface">{row.value}</span>
                </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="admin-notice-title" className="tq-card space-y-3 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 id="admin-notice-title" className="tq-section-title mb-0">Bảng tin học vụ</h2>
              <Link
                href={ROUTES.notifications}
                className={`rounded-md text-xs font-semibold text-[#0A54C2] hover:underline dark:text-[#8EC5FF] ${FOCUS}`}
              >
                Tất cả
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mb-0 text-sm text-on-surface-variant">Hiện chưa có thông báo học vụ mới.</p>
            ) : (
              <div className="divide-y divide-[#E4EAF2] border-t border-[#E4EAF2] dark:divide-white/10 dark:border-white/10">
                {notifications.map((n) => (
                  <div key={n.id} className="space-y-1 py-3">
                    <h3 className="mb-0 text-sm font-bold text-on-surface">{n.title}</h3>
                    <p className="mb-0 line-clamp-3 text-xs text-on-surface-variant">{n.content}</p>
                    <div className="pt-1 text-[11px] tabular-nums text-on-surface-variant/80">
                      {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
