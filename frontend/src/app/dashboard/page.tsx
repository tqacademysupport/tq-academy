'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'

export default function DashboardPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses()
  const [notifications, setNotifications] = useState<any[]>([])
  const [adminStats, setAdminStats] = useState<any>(null)

  const roleMeta = getAcademicRoleMeta(role)

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const token = localStorage.getItem('tq_token')
        if (!token) return

        const [notifsRes, adminStatsRes] = await Promise.all([
          fetch('/api/notifications', { cache: 'no-store' }),
          role === 'ADMIN'
            ? fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${token}` } })
            : Promise.resolve(null),
        ])

        if (notifsRes.ok) {
          const data = await notifsRes.json()
          if (Array.isArray(data)) setNotifications(data.filter(isLearningNotice).slice(0, 5))
        }

        if (adminStatsRes && adminStatsRes.ok) {
          const data = await adminStatsRes.json()
          setAdminStats(data)
        }
      } catch (err) {
        console.error(err)
      }
    }
    loadDashboardData()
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
    const todayStr = daysMap[new Date().getDay()]
    const now = new Date()
    const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`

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

  const statCards =
    roleMeta.key === 'ADMIN'
      ? [
          {
            label: 'Khóa học đang mở',
            value: fmt(activeCourses.length),
          },
          {
            label: 'Tổng thành viên',
            value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          {
            label: 'Lớp phụ trách',
            value: fmt(instructorCourses.length),
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
          },
          {
            label: 'Tổng ca học trực tuyến',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
          },
          {
            label: 'Tổng bài giảng',
            value: fmt(
              instructorCourses.reduce(
                (sum, c) => sum + (c.curriculum?.length || c.lessons || 0),
                0
              )
            ),
          },
        ]
      : [
          {
            label: 'Lớp đang theo học',
            value: fmt(myEnrolledCourses.length),
          },
          {
            label: 'Bài học hoàn thành',
            value: `${fmt(studentProgress.completedLessons)}/${fmt(studentProgress.totalLessons)}`,
          },
          {
            label: 'Tiến độ trung bình',
            value: `${studentProgress.percent}%`,
          },
        ]

  return (
    <div className="space-y-8">
      {/* ROLE HEADER */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 border-b border-outline-variant pb-6">
        <div className="min-w-0 space-y-2">
          <p className="academy-section-label">{roleMeta.label}</p>
          <h1 className="academy-page-title">
            {roleMeta.key === 'ADMIN' ? 'Tổng quan đào tạo' : roleMeta.key === 'INSTRUCTOR' ? 'Tổng quan giảng dạy' : 'Tổng quan học tập'}
          </h1>
          <p className="text-sm text-on-surface-variant">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Xem lịch dạy hôm nay, danh sách học viên và nội dung các lớp bạn phụ trách.'
              : 'Tiếp tục khóa học, xem tài liệu và theo dõi tiến độ của bạn.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                Quản lý Khóa học
              </Link>
              <Link
                href={ROUTES.admin_enrollments}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">assignment_ind</span>
                Ghi danh &amp; Tiến độ
              </Link>
              <Link
                href={ROUTES.dashboard_documents}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                Đăng tài liệu mới
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <>
              <Link
                href={ROUTES.instructor_schedule}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">event_available</span>
                Lịch dạy Hôm nay
              </Link>
              <Link
                href={ROUTES.admin_enrollments}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">groups</span>
                Học viên lớp tôi
              </Link>
              <Link
                href={ROUTES.dashboard_documents}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                Đăng tài liệu mới
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.my_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">local_library</span>
                Vào lớp của tôi
              </Link>
              <Link
                href={ROUTES.courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">menu_book</span>
                Đăng ký khóa học
              </Link>
              <Link
                href={ROUTES.dashboard_documents}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">folder_copy</span>
                Tài liệu học tập
              </Link>
            </>
          )}
        </div>
      </div>

      {/* KPI CARDS */}
      <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-outline-variant bg-surface lg:grid-cols-[repeat(var(--stat-count),minmax(0,1fr))]" style={{ '--stat-count': statCards.length } as React.CSSProperties}>
        {statCards.map((card) => (
          <div
            key={card.label}
            className="min-w-0 border-outline-variant p-4 sm:p-5 [&:nth-child(even)]:border-l [&:nth-child(n+3)]:border-t lg:[&:nth-child(n+3)]:border-t-0 lg:[&:not(:first-child)]:border-l"
          >
            <dt className="text-sm leading-5 text-on-surface-variant">{card.label}</dt>
            <dd className="mt-2 break-words text-2xl font-medium tabular-nums text-on-surface sm:text-3xl">{card.value}</dd>
          </div>
        ))}
      </dl>

      {/* MAIN ROLE WORKSPACE */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Left 2 cols: Primary Workspace */}
        <div className="min-w-0 space-y-6">
          {roleMeta.key === 'INSTRUCTOR' ? (
            <div className="space-y-4 rounded-lg border border-outline-variant bg-surface p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-on-surface">
                  Ca giảng dạy hôm nay
                </h2>
                <Link href={ROUTES.instructor_schedule} className="text-sm font-medium text-primary hover:underline">
                  Xem toàn bộ lịch
                </Link>
              </div>
              {todaySchedules.length === 0 ? (
                <div className="rounded-md border border-outline-variant bg-background p-4">
                  <p className="text-sm text-on-surface-variant">Hôm nay bạn chưa có ca dạy nào.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {todaySchedules.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-background/60 border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <span className="text-xs font-bold text-indigo-400">{item.schedule.name} · {item.schedule.time}</span>
                        <h3 className="text-base font-bold text-on-surface">{item.course.title}</h3>
                      </div>
                      {item.schedule.meetLink && (
                        <button
                          onClick={() => window.open(item.schedule.meetLink, '_blank')}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0"
                        >
                          Vào phòng Meet
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : roleMeta.key === 'ADMIN' ? (
            <div className="space-y-4 rounded-lg border border-outline-variant bg-surface p-4 sm:p-6">
              <h2 className="text-lg font-semibold text-on-surface">
                Công việc đào tạo
              </h2>
              <div className="divide-y divide-outline-variant border-y border-outline-variant">
                {[
                  { title: 'Khóa học và giáo trình', desc: 'Tạo khóa học, sắp xếp nội dung và cập nhật lịch học.', href: ROUTES.admin_courses, icon: 'play_lesson' },
                  { title: 'Ghi danh và tiến độ', desc: 'Xem danh sách học viên và tiến độ của từng lớp.', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
                  { title: 'Học viên và giảng viên', desc: 'Quản lý tài khoản và vai trò của từng thành viên.', href: ROUTES.users, icon: 'groups' },
                  { title: 'Lịch dạy trong ngày', desc: 'Theo dõi các ca học trực tuyến đã được sắp xếp.', href: ROUTES.instructor_schedule, icon: 'event_available' },
                ].map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="group grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 py-4 transition-colors hover:bg-surface-container/50"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-on-surface-variant">{item.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-on-surface">{item.title}</span>
                      <span className="mt-1 block text-sm leading-5 text-on-surface-variant">{item.desc}</span>
                    </span>
                    <span aria-hidden="true" className="px-1 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5">→</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-lg border border-outline-variant bg-surface p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-on-surface">
                  Lớp học của tôi
                </h2>
                <Link href={ROUTES.my_courses} className="text-sm font-medium text-primary hover:underline">
                  Mở trang lớp học
                </Link>
              </div>

              {!isLoaded ? (
                <p role="status" className="text-sm text-on-surface-variant">Đang tải lớp học…</p>
              ) : myEnrolledCourses.length === 0 ? (
                <div className="space-y-3 rounded-md border border-outline-variant bg-background p-4 sm:p-6">
                  <h3 className="text-base font-bold text-on-surface">Bạn chưa ghi danh lớp học nào</h3>
                  <p className="text-xs text-on-surface-variant">
                    Xem chương trình đào tạo và chọn khóa học phù hợp với mục tiêu của bạn.
                  </p>
                  <Link
                    href={ROUTES.courses}
                    className="btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold"
                  >
                    Xem danh sách khóa học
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
                        className="p-4 rounded-2xl bg-background/60 border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <h3 className="text-base font-bold text-on-surface truncate">{course.title}</h3>
                          <p className="text-xs text-on-surface-variant">Giảng viên: {course.instructor}</p>
                          <div className="flex items-center gap-3 pt-1">
                            <div className="flex-1 h-2 rounded-full bg-surface-variant overflow-hidden">
                              <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs font-bold text-blue-400 shrink-0">{pct}%</span>
                          </div>
                        </div>
                        <Link
                          href={ROUTES.my_courses}
                          className="btn-social shrink-0 rounded-md px-4 py-2 text-center text-sm font-semibold"
                        >
                          Vào lớp
                        </Link>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right col: Academic Notices */}
        <div className="space-y-4 rounded-lg border border-outline-variant bg-surface p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-on-surface">
              Bảng tin học vụ
            </h2>
            <Link href={ROUTES.notifications} className="text-sm font-medium text-primary hover:underline">
              Tất cả
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-on-surface-variant">Hiện chưa có thông báo học vụ mới.</p>
          ) : (
            <div className="divide-y divide-outline-variant border-t border-outline-variant">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="space-y-1 py-3"
                >
                  <h3 className="text-sm font-bold text-on-surface">{n.title}</h3>
                  <p className="text-xs text-on-surface-variant line-clamp-3">{n.content}</p>
                  <div className="text-[11px] text-on-surface-variant/80 pt-1">
                    {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
