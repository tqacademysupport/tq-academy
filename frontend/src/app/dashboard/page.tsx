'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { fetchAdminStats, fetchNotifications } from '@/lib/clientCache'
import { isLearningNotice } from '@/lib/legacyPayments'
import StudentDashboardSchedule from '@/components/schedule/StudentDashboardSchedule'

export default function DashboardPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses()
  const [notifications, setNotifications] = useState<any[]>([])
  const [adminStats, setAdminStats] = useState<any>(null)

  const roleMeta = getAcademicRoleMeta(role)

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem('tq_token')
        if (!token) return
        const [notifsData, statsData] = await Promise.all([
          fetchNotifications({ token }),
          role === 'ADMIN' ? fetchAdminStats(token) : Promise.resolve(null),
        ])
        if (Array.isArray(notifsData)) {
          setNotifications(notifsData.filter(isLearningNotice).slice(0, 5))
        }
        if (statsData) setAdminStats(statsData)
      } catch (err) {
        console.error(err)
      }
    }
    load()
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

  const kpis =
    roleMeta.key === 'ADMIN'
      ? [
          {
            label: 'Khóa học đang mở',
            value: fmt(activeCourses.length),
            icon: 'play_lesson',
            href: ROUTES.admin_courses,
          },
          {
            label: 'Lớp học phần',
            value: fmt(totalOpenClasses),
            icon: 'calendar_view_week',
            href: ROUTES.admin_schedules,
          },
          {
            label: 'Tổng thành viên',
            value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
            icon: 'groups',
            href: ROUTES.users,
          },
          {
            label: 'Thông báo học vụ',
            value: fmt(notifications.length),
            icon: 'campaign',
            href: ROUTES.notifications,
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          {
            label: 'Khóa phụ trách',
            value: fmt(instructorCourses.length),
            icon: 'play_lesson',
            href: ROUTES.admin_courses,
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
            icon: 'event_available',
            href: ROUTES.instructor_schedule,
          },
          {
            label: 'Tổng lớp học phần',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
            icon: 'calendar_view_week',
            href: ROUTES.admin_schedules,
          },
          {
            label: 'Tài liệu & Video',
            value: fmt(
              instructorCourses.reduce(
                (sum, c) => sum + (c.curriculum?.length || c.lessons || 0),
                0
              )
            ),
            icon: 'folder_copy',
            href: ROUTES.dashboard_documents,
          },
        ]
      : [
          {
            label: 'Khóa đang học',
            value: fmt(myEnrolledCourses.length),
            icon: 'local_library',
            href: ROUTES.my_courses,
          },
          {
            label: 'Bài học hoàn thành',
            value: `${fmt(studentProgress.completedLessons)}/${fmt(studentProgress.totalLessons)}`,
            icon: 'task_alt',
            href: ROUTES.my_courses,
          },
          {
            label: 'Tiến độ chung',
            value: `${studentProgress.percent}%`,
            icon: 'trending_up',
            href: ROUTES.schedule,
          },
          {
            label: 'Kho tài liệu',
            value: fmt(activeCourses.length),
            icon: 'folder_copy',
            href: ROUTES.dashboard_documents,
          },
        ]

  const shortName = user?.name?.trim().split(/\s+/).pop() || 'bạn'

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium capitalize text-on-surface-variant">{todayLabel}</p>
          <h1 className="mt-1 academy-page-title text-on-surface">
            {roleMeta.key === 'ADMIN'
              ? 'Tổng quan quản trị đào tạo'
              : roleMeta.key === 'INSTRUCTOR'
              ? `Xin chào giảng viên ${shortName}`
              : `Xin chào ${shortName}, chúc bạn học tốt`}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_schedules}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-outline-variant bg-surface px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  calendar_view_week
                </span>
                Lịch học &amp; Lớp
              </Link>
              <Link
                href={ROUTES.admin_courses}
                className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                Quản lý khóa học
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <>
              <Link
                href={ROUTES.dashboard_documents}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-outline-variant bg-surface px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  upload_file
                </span>
                Đăng tài liệu
              </Link>
              <Link
                href={ROUTES.instructor_schedule}
                className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">event_available</span>
                Lịch dạy hôm nay
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.academy}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-outline-variant bg-surface px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  storefront
                </span>
                Khám phá khóa học
              </Link>
              <Link
                href={ROUTES.my_courses}
                className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">play_circle</span>
                Vào học ngay
              </Link>
            </>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpis.map((item, idx) => {
          const isWarm = idx >= 2
          return (
            <Link
              key={item.label}
              href={item.href}
              className="group flex flex-col justify-between rounded-2xl border border-outline-variant bg-surface p-5 transition-all hover:border-primary/40 hover:shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isWarm
                      ? 'bg-[#fff0e7] text-[#ec6a31] dark:bg-[#f07524]/15 dark:text-[#f07524]'
                      : 'bg-[#eaf2ff] text-[#086fb5] dark:bg-[#086fb5]/20 dark:text-[#7dc1ff]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                </div>
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary">
                  arrow_forward
                </span>
              </div>
              <div className="mt-4">
                <dd className="text-2xl font-bold tracking-tight tabular-nums text-on-surface sm:text-[28px] leading-none">
                  {item.value}
                </dd>
                <dt className="mt-1.5 text-xs font-medium text-on-surface-variant">{item.label}</dt>
              </div>
            </Link>
          )
        })}
      </dl>

      {/* Student Upcoming Schedule Strip */}
      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule compact />}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Left Primary Column */}
        <div className="min-w-0 space-y-6">
          {roleMeta.key === 'ADMIN' ? (
            <>
              {/* 4 Core Admin Modules */}
              <section className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[15px] font-semibold text-on-surface">
                    Phân khu quản trị cốt lõi
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    {
                      title: 'Khóa học & Giáo trình',
                      desc: 'Tạo khóa học, hình thức học, học phí và nội dung buổi học.',
                      href: ROUTES.admin_courses,
                      icon: 'play_lesson',
                    },
                    {
                      title: 'Lịch học & Lớp học phần',
                      desc: 'Mở lớp, gán giảng viên, xếp học viên và công bố thời khóa biểu.',
                      href: ROUTES.admin_schedules,
                      icon: 'calendar_view_week',
                    },
                    {
                      title: 'Ghi danh học viên',
                      desc: 'Cấp quyền vào lớp, theo dõi sĩ số và tiến độ học tập.',
                      href: ROUTES.admin_enrollments,
                      icon: 'assignment_ind',
                    },
                    {
                      title: 'Thành viên & Phân quyền',
                      desc: 'Quản lý học viên, mã số học viên và tài khoản giảng viên.',
                      href: ROUTES.users,
                      icon: 'groups',
                    },
                  ].map((card) => (
                    <Link
                      key={card.title}
                      href={card.href}
                      className="group flex items-start gap-3.5 rounded-xl border border-outline-variant/80 bg-background/50 p-4 transition-all hover:border-primary/40 hover:bg-surface"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                        <span className="material-symbols-outlined text-[20px]">{card.icon}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors">
                            {card.title}
                          </span>
                          <span className="text-xs text-on-surface-variant group-hover:translate-x-0.5 transition-transform">
                            →
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                          {card.desc}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>

              {/* Active Courses Quick List */}
              <section className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h2 className="text-[15px] font-semibold text-on-surface">
                    Khóa học đang hoạt động
                  </h2>
                  <Link
                    href={ROUTES.admin_courses}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Xem tất cả ({activeCourses.length})
                  </Link>
                </div>

                {!isLoaded ? (
                  <p className="text-sm text-on-surface-variant py-4">Đang tải danh sách khóa học…</p>
                ) : activeCourses.length === 0 ? (
                  <p className="text-sm text-on-surface-variant py-4">Chưa có khóa học nào đang mở.</p>
                ) : (
                  <div className="divide-y divide-outline-variant/70">
                    {activeCourses.slice(0, 5).map((course) => (
                      <div
                        key={course.id}
                        className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-on-surface">
                            {course.title}
                          </p>
                          <p className="mt-0.5 text-xs text-on-surface-variant">
                            {course.instructor || 'TQ Academy'} ·{' '}
                            {course.schedules?.length || 0} lớp ·{' '}
                            {course.curriculum?.length || course.lessons || 0} buổi
                          </p>
                        </div>
                        <Link
                          href={`${ROUTES.admin_schedules}?courseId=${encodeURIComponent(course.id)}`}
                          className="shrink-0 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                        >
                          Xem lớp
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <section className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-[15px] font-semibold text-on-surface">Ca giảng dạy hôm nay</h2>
                <Link
                  href={ROUTES.instructor_schedule}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Toàn bộ lịch dạy
                </Link>
              </div>
              {todaySchedules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant bg-background/50 p-6 text-center">
                  <p className="text-sm font-medium text-on-surface">Hôm nay chưa có ca dạy</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Bạn có thể chuẩn bị tài liệu hoặc xem lịch các ngày tiếp theo.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {todaySchedules.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-3 rounded-xl border border-outline-variant/80 bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                          <span className="material-symbols-outlined text-[15px]">schedule</span>
                          {item.schedule.name} · {item.schedule.time}
                        </span>
                        <h3 className="mt-1 truncate text-sm font-semibold text-on-surface">
                          {item.course.title}
                        </h3>
                      </div>
                      {item.schedule.meetLink && (
                        <button
                          type="button"
                          onClick={() => window.open(item.schedule.meetLink, '_blank')}
                          className="btn-primary inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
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
            <section className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-[15px] font-semibold text-on-surface">Khóa học của tôi</h2>
                <Link
                  href={ROUTES.my_courses}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>

              {!isLoaded ? (
                <p role="status" className="text-sm text-on-surface-variant py-4">
                  Đang tải lớp học…
                </p>
              ) : myEnrolledCourses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant bg-background/50 p-6 text-center space-y-3">
                  <p className="text-sm font-semibold text-on-surface">
                    Bạn chưa ghi danh khóa học nào
                  </p>
                  <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                    Khám phá chương trình đào tạo và chọn lớp phù hợp với lịch của bạn.
                  </p>
                  <Link
                    href={ROUTES.academy}
                    className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
                  >
                    Khám phá khóa học
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {myEnrolledCourses.map((course) => {
                    const enr = enrollments.find((e) => e.courseId === course.id)
                    const total = course.curriculum?.length || course.lessons || 0
                    const done = enr?.completedCurriculumIndexes?.length || 0
                    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
                    return (
                      <div
                        key={course.id}
                        className="flex flex-col gap-3 rounded-xl border border-outline-variant/80 bg-background/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-on-surface">
                            {course.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-on-surface-variant">
                            Giảng viên: {course.instructor || 'TQ Academy'}
                          </p>
                          <div className="mt-2.5 flex items-center gap-3">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-xs font-semibold tabular-nums text-primary">
                              {pct}%
                            </span>
                          </div>
                        </div>
                        <Link
                          href={ROUTES.my_courses}
                          className="btn-primary inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-4 text-xs font-semibold"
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

        {/* Right Column: Academic Notices */}
        <aside className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-[15px] font-semibold text-on-surface">Bảng tin học vụ</h2>
            <Link
              href={ROUTES.notifications}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Tất cả
            </Link>
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-on-surface-variant py-4">Chưa có thông báo học vụ mới.</p>
          ) : (
            <div className="divide-y divide-outline-variant/70">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                  <h3 className="text-[13.5px] font-semibold text-on-surface leading-snug">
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
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
