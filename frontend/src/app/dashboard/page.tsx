'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { fetchAdminStats, fetchNotifications } from '@/lib/clientCache'
import { isLearningNotice } from '@/lib/legacyPayments'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import { formatVnd } from '@/components/store/CourseCard'
import StudentDashboardSchedule from '@/components/schedule/StudentDashboardSchedule'

interface RevenueSummary {
  totalRevenueVnd: number
  succeededPayments: number
  totalOrders: number
  statusCounts: Record<string, number>
}

interface RecentOrderRow {
  id: string
  orderCode: number
  status: string
  totalVnd: number
  createdAt: string
  user?: { name?: string | null; email?: string | null } | null
  items?: Array<{ courseTitle: string }>
}

interface UnassignedRow {
  userId: string
  userName?: string
  userEmail?: string
  courseId: string
  courseTitle: string
}

const ORDER_BADGE: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Đã thanh toán', cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  PENDING: { label: 'Chờ thanh toán', cls: 'bg-[#fff0e7] text-[#c9471a] dark:bg-[#f05a28]/15 dark:text-[#ff9c78]' },
  NEEDS_REVIEW: { label: 'Cần đối soát', cls: 'bg-[#fff0e7] text-[#c9471a] dark:bg-[#f05a28]/15 dark:text-[#ff9c78]' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-surface-container text-on-surface-variant' },
  FAILED: { label: 'Thất bại', cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  EXPIRED: { label: 'Hết hạn', cls: 'bg-surface-container text-on-surface-variant' },
}

export default function DashboardPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses()
  const [notifications, setNotifications] = useState<any[]>([])
  const [adminStats, setAdminStats] = useState<any>(null)
  const [revenue, setRevenue] = useState<RevenueSummary | null>(null)
  const [recentOrders, setRecentOrders] = useState<RecentOrderRow[]>([])
  const [unassigned, setUnassigned] = useState<UnassignedRow[]>([])

  const roleMeta = getAcademicRoleMeta(role)

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem('tq_token')
        if (!token) return
        const headers = { Authorization: `Bearer ${token}` }

        const [notifsData, statsData, revRes, ordRes, unassignedRes] = await Promise.all([
          fetchNotifications({ token }),
          role === 'ADMIN' ? fetchAdminStats(token) : Promise.resolve(null),
          role === 'ADMIN'
            ? fetch('/api/admin/analytics/revenue', { headers, cache: 'no-store' })
            : Promise.resolve(null),
          role === 'ADMIN'
            ? fetch('/api/admin/checkout/orders?limit=5', { headers, cache: 'no-store' })
            : Promise.resolve(null),
          role === 'ADMIN' || role === 'INSTRUCTOR'
            ? fetch('/api/admin/schedules/unassigned-students', { headers, cache: 'no-store' })
            : Promise.resolve(null),
        ])

        if (Array.isArray(notifsData)) {
          setNotifications(notifsData.filter(isLearningNotice).slice(0, 5))
        }
        if (statsData) setAdminStats(statsData)
        if (revRes && revRes.ok) {
          const revJson = await revRes.json().catch(() => null)
          if (revJson?.summary) setRevenue(revJson.summary)
        }
        if (ordRes && ordRes.ok) {
          const ordJson = await ordRes.json().catch(() => null)
          if (Array.isArray(ordJson?.items)) setRecentOrders(ordJson.items.slice(0, 5))
        }
        if (unassignedRes && unassignedRes.ok) {
          const uJson = await unassignedRes.json().catch(() => null)
          if (Array.isArray(uJson?.students)) setUnassigned(uJson.students)
        }
      } catch (err) {
        console.error(err)
      }
    }
    void load()
  }, [role])

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  )

  const myEnrolledCourses = useMemo(
    () => activeCourses.filter((c) => purchasedCourseIds.has(c.id)),
    [activeCourses, purchasedCourseIds]
  )

  const studentProgress = useMemo(() => {
    let totalLessons = 0
    let completedLessons = 0
    for (const c of myEnrolledCourses) {
      const enr = enrollments.find((e) => e.courseId === c.id)
      totalLessons += c.curriculum?.length || c.lessons || 0
      completedLessons += enr?.completedCurriculumIndexes?.length || 0
    }
    const percent =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0
    return { totalLessons, completedLessons, percent }
  }, [myEnrolledCourses, enrollments])

  const instructorCourses = useMemo(() => {
    if (!user) return []
    const matched = activeCourses.filter(
      (c) =>
        (c.instructorId && c.instructorId === user.id) ||
        c.instructor?.toLowerCase().trim() === user.name?.toLowerCase().trim()
    )
    return matched.length > 0 ? matched : activeCourses
  }, [activeCourses, user])

  const todaySchedules = useMemo(() => {
    const daysMap = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
    const now = new Date()
    const todayStr = daysMap[now.getDay()]
    const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`

    const list: { course: any; schedule: any }[] = []
    for (const course of instructorCourses) {
      for (const sched of course.schedules || []) {
        if (!sched.days || sched.days.includes(todayStr) || sched.days === todayDateStr) {
          list.push({ course, schedule: sched })
        }
      }
    }
    return list
  }, [instructorCourses])

  const fmt = (val: number) => new Intl.NumberFormat('vi-VN').format(val || 0)
  const todayLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())

  const totalOpenClasses = useMemo(
    () => activeCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0),
    [activeCourses]
  )

  const pendingOrdersCount =
    (revenue?.statusCounts?.PENDING || 0) + (revenue?.statusCounts?.NEEDS_REVIEW || 0)

  const kpis =
    roleMeta.key === 'ADMIN'
      ? [
          {
            label: 'Doanh thu đã thu',
            value: revenue ? formatVnd(revenue.totalRevenueVnd) : '0đ',
            sub: revenue ? `${fmt(revenue.succeededPayments)} đơn thành công` : 'Đang đồng bộ',
            icon: 'payments',
            href: ROUTES.admin_operations,
            warm: false,
          },
          {
            label: 'Khóa & Lớp mở',
            value: `${fmt(activeCourses.length)} / ${fmt(totalOpenClasses)}`,
            sub: `${fmt(activeCourses.length)} khóa · ${fmt(totalOpenClasses)} lớp học phần`,
            icon: 'play_lesson',
            href: ROUTES.admin_courses,
            warm: false,
          },
          {
            label: 'Tổng thành viên',
            value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
            sub: 'Học viên & Giảng viên',
            icon: 'groups',
            href: ROUTES.users,
            warm: true,
          },
          {
            label: 'Chờ xếp ca học',
            value: fmt(unassigned.length),
            sub:
              unassigned.length > 0
                ? 'Học viên chờ trung tâm xếp lớp'
                : pendingOrdersCount > 0
                ? `${fmt(pendingOrdersCount)} đơn chờ thanh toán`
                : 'Tất cả học viên đã có lớp',
            icon: 'event_note',
            href: `${ROUTES.admin_schedules}?tab=unassigned`,
            warm: true,
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          {
            label: 'Khóa phụ trách',
            value: fmt(instructorCourses.length),
            sub: 'Đang giảng dạy',
            icon: 'play_lesson',
            href: ROUTES.admin_courses,
            warm: false,
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
            sub: 'Theo thời khóa biểu',
            icon: 'event_available',
            href: ROUTES.instructor_schedule,
            warm: false,
          },
          {
            label: 'Tổng lớp học phần',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
            sub: 'Lớp đang mở',
            icon: 'calendar_view_week',
            href: ROUTES.admin_schedules,
            warm: true,
          },
          {
            label: 'Chờ xếp lớp',
            value: fmt(unassigned.length),
            sub: 'Học viên cần xếp ca',
            icon: 'event_note',
            href: `${ROUTES.admin_schedules}?tab=unassigned`,
            warm: true,
          },
        ]
      : [
          {
            label: 'Khóa đang học',
            value: fmt(myEnrolledCourses.length),
            sub: myEnrolledCourses.length > 0 ? 'Đã cấp quyền học' : 'Chưa ghi danh',
            icon: 'local_library',
            href: ROUTES.my_courses,
            warm: false,
          },
          {
            label: 'Bài hoàn thành',
            value: `${fmt(studentProgress.completedLessons)}/${fmt(studentProgress.totalLessons)}`,
            sub: 'Tiến độ chương trình',
            icon: 'task_alt',
            href: ROUTES.my_courses,
            warm: false,
          },
          {
            label: 'Tiến độ chung',
            value: `${studentProgress.percent}%`,
            sub: 'Tỷ lệ hoàn thành',
            icon: 'trending_up',
            href: ROUTES.grades,
            warm: true,
          },
          {
            label: 'Đơn hàng',
            value: 'Lịch sử',
            sub: 'Thanh toán & khóa học',
            icon: 'receipt_long',
            href: ROUTES.orders,
            warm: true,
          },
        ]

  const firstEnrolledId = myEnrolledCourses[0]?.id
  const displayName = user?.name?.trim() || 'bạn'

  return (
    <div className="space-y-6">
      {/* Executive Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold capitalize text-on-surface-variant">{todayLabel}</p>
            {roleMeta.key === 'STUDENT' && user?.studentCode && (
              <span className="inline-flex items-center rounded-md bg-primary-container px-2 py-0.5 font-mono text-[11px] font-bold text-on-primary-container">
                Mã HV: {user.studentCode}
              </span>
            )}
          </div>
          <h1 className="mt-1 academy-page-title text-on-surface">
            {roleMeta.key === 'ADMIN'
              ? 'Tổng quan đào tạo'
              : roleMeta.key === 'INSTRUCTOR'
              ? `Xin chào, ${displayName}`
              : `Xin chào, ${displayName}`}
          </h1>
          <p className="mt-0.5 text-[13px] text-on-surface-variant">
            {roleMeta.key === 'ADMIN'
              ? 'Quản trị khóa học, xếp lớp trung tâm, doanh thu và vận hành đào tạo.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Theo dõi ca dạy hôm nay, lớp học phần và học viên phụ trách.'
              : 'Theo dõi tiến độ bài giảng và lịch học do trung tâm sắp xếp.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_schedules}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:border-primary/40 hover:text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">calendar_view_week</span>
                Xếp lịch &amp; Lớp
              </Link>
              <Link
                href={ROUTES.admin_courses}
                className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <span className="material-symbols-outlined text-[17px]">add</span>
                Tạo khóa học
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <Link
              href={ROUTES.instructor_schedule}
              className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[17px]">event_available</span>
              Mở lịch dạy
            </Link>
          ) : firstEnrolledId ? (
            <Link
              href={`/dashboard/learn/${encodeURIComponent(firstEnrolledId)}`}
              className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[17px]">play_circle</span>
              Vào phòng học
            </Link>
          ) : (
            <Link
              href={ROUTES.academy}
              className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[17px]">storefront</span>
              Khám phá khóa học
            </Link>
          )}
        </div>
      </div>

      {/* Sharp 4-Card Metric Strip */}
      <dl className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {kpis.map((item) => (
          <Link key={item.label} href={item.href} className="tq-kpi group block p-4">
            <div className="flex items-center justify-between gap-2">
              <dt className="truncate text-xs font-semibold text-on-surface-variant">
                {item.label}
              </dt>
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  item.warm
                    ? 'bg-[#fff0e7] text-[#ec6a31] dark:bg-[#f07524]/15 dark:text-[#ff9c78]'
                    : 'bg-[#eaf2ff] text-[#086fb5] dark:bg-[#086fb5]/20 dark:text-[#7dc1ff]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
              </div>
            </div>
            <dd className="mt-2.5 truncate text-[22px] font-bold tracking-tight tabular-nums text-on-surface leading-none">
              {item.value}
            </dd>
            <p className="mt-2 truncate text-[11.5px] text-on-surface-variant">{item.sub}</p>
          </Link>
        ))}
      </dl>

      {/* Student Upcoming Schedule Strip */}
      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule compact />}

      {/* 12-Column Operational Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Primary Column (8/12) */}
        <div className="min-w-0 space-y-5 lg:col-span-8">
          {roleMeta.key === 'ADMIN' ? (
            <>
              {/* Active Courses Table */}
              <section className="tq-card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-5 py-3.5">
                  <div>
                    <h2 className="text-[14.5px] font-bold text-on-surface">
                      Khóa học đang hoạt động
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {activeCourses.length} khóa đang mở · {totalOpenClasses} lớp học phần
                    </p>
                  </div>
                  <Link
                    href={ROUTES.admin_courses}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Quản lý tất cả
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </Link>
                </div>

                {!isLoaded ? (
                  <div className="space-y-3 p-5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-12 rounded-lg bg-surface-container/60 animate-pulse" />
                    ))}
                  </div>
                ) : activeCourses.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-on-surface-variant">
                    Chưa có khóa học nào đang mở.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead className="border-b border-outline-variant/75 bg-background/70 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                        <tr>
                          <th className="px-5 py-2.5">Khóa học</th>
                          <th className="px-3 py-2.5">Hình thức</th>
                          <th className="px-3 py-2.5 text-right">Học phí</th>
                          <th className="px-3 py-2.5 text-center">Lớp</th>
                          <th className="px-5 py-2.5 text-right">Sắp xếp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/65">
                        {activeCourses.slice(0, 6).map((course) => (
                          <tr
                            key={course.id}
                            className="hover:bg-background/60 transition-colors"
                          >
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3 min-w-0">
                                {course.thumbnail ? (
                                  <img
                                    src={course.thumbnail}
                                    alt={course.title}
                                    className="h-10 w-14 shrink-0 rounded-lg border border-outline-variant/80 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                                    <span className="material-symbols-outlined text-[18px]">
                                      play_lesson
                                    </span>
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-on-surface max-w-[260px]">
                                    {course.title}
                                  </p>
                                  <p className="truncate text-xs text-on-surface-variant">
                                    {course.instructor || 'TQ Academy'} ·{' '}
                                    {course.curriculum?.length || course.lessons || 0} buổi
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <span className="inline-flex rounded-md bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                                {deliveryModeLabel(course.deliveryMode)}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold tabular-nums text-on-surface">
                              {formatVnd(course.salePrice ?? course.originalPrice ?? 0)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span className="inline-flex min-w-[26px] items-center justify-center rounded-md bg-surface-container px-2 py-0.5 text-xs font-semibold tabular-nums text-on-surface">
                                {course.schedules?.length || 0}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Link
                                href={`${ROUTES.admin_schedules}?courseId=${encodeURIComponent(course.id)}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors"
                              >
                                Xếp lớp
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Recent Checkout Orders */}
              <section className="tq-card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-5 py-3.5">
                  <div>
                    <h2 className="text-[14.5px] font-bold text-on-surface">
                      Đơn thanh toán gần đây
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {pendingOrdersCount > 0
                        ? `${fmt(pendingOrdersCount)} đơn chờ đối soát thanh toán`
                        : 'Cập nhật theo thời gian thực'}
                    </p>
                  </div>
                  <Link
                    href={ROUTES.admin_operations}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Đối soát &amp; Doanh thu
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </Link>
                </div>

                {recentOrders.length === 0 ? (
                  <div className="flex items-center gap-3 px-5 py-5 text-xs text-on-surface-variant">
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant/70">
                      receipt_long
                    </span>
                    <span>Chưa có đơn hàng thanh toán trực tuyến nào gần đây.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-outline-variant/65">
                    {recentOrders.map((ord) => {
                      const badge = ORDER_BADGE[ord.status] || ORDER_BADGE.PENDING
                      return (
                        <div
                          key={ord.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-background/50 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface">
                              <span className="font-mono text-primary">#{ord.orderCode}</span> ·{' '}
                              {ord.user?.name || ord.user?.email || 'Học viên'}
                            </p>
                            <p className="mt-0.5 truncate text-on-surface-variant max-w-[360px]">
                              {ord.items?.map((i) => i.courseTitle).join(', ') ||
                                'Khóa học TQ Academy'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-bold tabular-nums text-on-surface">
                              {formatVnd(ord.totalVnd)}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <section className="tq-card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-5 py-3.5">
                <h2 className="text-[14.5px] font-bold text-on-surface">Ca giảng dạy hôm nay</h2>
                <Link
                  href={ROUTES.instructor_schedule}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Toàn bộ lịch dạy
                </Link>
              </div>
              {todaySchedules.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-semibold text-on-surface">Hôm nay chưa có ca dạy</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Bạn có thể chuẩn bị giáo trình, chấm bài hoặc xem lịch các ngày tiếp theo.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/65">
                  {todaySchedules.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                          <span className="material-symbols-outlined text-[15px]">schedule</span>
                          {item.schedule.name} · {item.schedule.time}
                        </span>
                        <h3 className="mt-0.5 truncate text-sm font-semibold text-on-surface">
                          {item.course.title}
                        </h3>
                      </div>
                      {item.schedule.meetLink && (
                        <button
                          type="button"
                          onClick={() => window.open(item.schedule.meetLink, '_blank')}
                          className="btn-primary inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                        >
                          <span className="material-symbols-outlined text-[16px]">videocam</span>
                          Vào phòng dạy
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="tq-card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-5 py-3.5">
                <h2 className="text-[14.5px] font-bold text-on-surface">Khóa học của tôi</h2>
                <Link
                  href={ROUTES.my_courses}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>

              {!isLoaded ? (
                <p role="status" className="px-5 py-6 text-sm text-on-surface-variant">
                  Đang tải lớp học…
                </p>
              ) : myEnrolledCourses.length === 0 ? (
                <div className="px-5 py-10 text-center space-y-2.5">
                  <p className="text-sm font-bold text-on-surface">
                    Bạn chưa đăng ký khóa học nào
                  </p>
                  <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                    Chọn khóa học phù hợp trên trang danh mục. Trung tâm sẽ sắp xếp ca học và thông báo lịch học cho bạn.
                  </p>
                  <Link
                    href={ROUTES.academy}
                    className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                  >
                    Khám phá khóa học
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/65">
                  {myEnrolledCourses.map((course) => {
                    const enr = enrollments.find((e) => e.courseId === course.id)
                    const total = course.curriculum?.length || course.lessons || 0
                    const done = enr?.completedCurriculumIndexes?.length || 0
                    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
                    return (
                      <div
                        key={course.id}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-on-surface">
                            {course.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-on-surface-variant">
                            Giảng viên: {course.instructor || 'TQ Academy'} · {done}/{total} bài
                          </p>
                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high">
                              <div
                                className="h-full rounded-full bg-[#086fb5] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-xs font-bold tabular-nums text-primary">
                              {pct}%
                            </span>
                          </div>
                        </div>
                        <Link
                          href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                          className="btn-primary inline-flex h-8 shrink-0 items-center justify-center rounded-xl px-3.5 text-xs font-semibold"
                        >
                          Tiếp tục học
                        </Link>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Side Column (4/12) */}
        <aside className="min-w-0 space-y-5 lg:col-span-4">
          {(roleMeta.key === 'ADMIN' || roleMeta.key === 'INSTRUCTOR') && (
            <section className="tq-card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-outline-variant/80 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14.5px] font-bold text-on-surface">Chờ xếp ca học</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      unassigned.length > 0
                        ? 'bg-[#fff0e7] text-[#c9471a] dark:bg-[#f05a28]/15 dark:text-[#ff9c78]'
                        : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {unassigned.length}
                  </span>
                </div>
                <Link
                  href={`${ROUTES.admin_schedules}?tab=unassigned`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xếp lớp
                </Link>
              </div>

              {unassigned.length === 0 ? (
                <div className="flex items-center gap-2.5 px-5 py-4 text-xs text-on-surface-variant">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400">
                    check_circle
                  </span>
                  <span>Tất cả học viên đã được trung tâm xếp lớp.</span>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/65">
                  {unassigned.slice(0, 4).map((st) => (
                    <Link
                      key={`${st.userId}-${st.courseId}`}
                      href={`${ROUTES.admin_schedules}?tab=unassigned&courseId=${encodeURIComponent(st.courseId)}`}
                      className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-background/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-on-surface">
                          {st.userName || st.userEmail || 'Học viên'}
                        </p>
                        <p className="truncate text-xs text-on-surface-variant">{st.courseTitle}</p>
                      </div>
                      <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">
                        chevron_right
                      </span>
                    </Link>
                  ))}
                  {unassigned.length > 4 && (
                    <div className="px-5 py-2.5 text-center">
                      <Link
                        href={`${ROUTES.admin_schedules}?tab=unassigned`}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Xem thêm {unassigned.length - 4} học viên chờ xếp lớp
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Academic Notices */}
          <section className="tq-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant/80 px-5 py-3.5">
              <h2 className="text-[14.5px] font-bold text-on-surface">Bảng tin học vụ</h2>
              <Link
                href={ROUTES.notifications}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Tất cả
              </Link>
            </div>

            {notifications.length === 0 ? (
              <p className="px-5 py-6 text-xs text-on-surface-variant">
                Chưa có thông báo học vụ mới.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant/65">
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={ROUTES.notifications}
                    className="block px-5 py-3.5 hover:bg-background/60 transition-colors"
                  >
                    <h3 className="text-[13px] font-semibold text-on-surface leading-snug line-clamp-1">
                      {n.title}
                    </h3>
                    {n.content && (
                      <p className="mt-1 text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                        {n.content}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px] text-on-surface-variant/80">
                      {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
