'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'

export default function DashboardPage() {
  const { user, role, balance } = useRole()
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
          if (Array.isArray(data)) setNotifications(data.slice(0, 5))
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
            icon: 'play_lesson',
            color: 'text-blue-400',
            bg: 'bg-blue-500/10',
          },
          {
            label: 'Tổng thành viên',
            value: fmt(adminStats?.totalUsers || 0),
            icon: 'groups',
            color: 'text-indigo-400',
            bg: 'bg-indigo-500/10',
          },
          {
            label: 'Tổng học phí đã nạp',
            value: `${fmt(adminStats?.totalDeposited || 0)} ₫`,
            icon: 'savings',
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Học phí thu hôm nay',
            value: `${fmt(adminStats?.todayIncome || 0)} ₫`,
            icon: 'monitoring',
            color: 'text-amber-400',
            bg: 'bg-amber-500/10',
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          {
            label: 'Lớp phụ trách',
            value: fmt(instructorCourses.length),
            icon: 'menu_book',
            color: 'text-indigo-400',
            bg: 'bg-indigo-500/10',
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
            icon: 'event_available',
            color: 'text-blue-400',
            bg: 'bg-blue-500/10',
          },
          {
            label: 'Tổng ca học trực tuyến',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
            icon: 'videocam',
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Tổng bài giảng',
            value: fmt(
              instructorCourses.reduce(
                (sum, c) => sum + (c.curriculum?.length || c.lessons || 0),
                0
              )
            ),
            icon: 'play_lesson',
            color: 'text-amber-400',
            bg: 'bg-amber-500/10',
          },
        ]
      : [
          {
            label: 'Lớp đang theo học',
            value: fmt(myEnrolledCourses.length),
            icon: 'local_library',
            color: 'text-blue-400',
            bg: 'bg-blue-500/10',
          },
          {
            label: 'Bài học hoàn thành',
            value: `${studentProgress.completedLessons}/${studentProgress.totalLessons}`,
            icon: 'task_alt',
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Tiến độ trung bình',
            value: `${studentProgress.percent}%`,
            icon: 'trending_up',
            color: 'text-indigo-400',
            bg: 'bg-indigo-500/10',
          },
          {
            label: 'Số dư học phí',
            value: `${fmt(balance)} ₫`,
            icon: 'account_balance_wallet',
            color: 'text-amber-400',
            bg: 'bg-amber-500/10',
          },
        ]

  return (
    <div className="space-y-8">
      {/* ROLE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface border border-outline-variant/40 rounded-3xl p-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${roleMeta.badgeClass}`}
            >
              <span className="material-symbols-outlined text-[15px]">{roleMeta.icon}</span>
              Vai trò: {roleMeta.label}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-on-surface tracking-tight">
            Xin chào, {user?.name || 'Thành viên'}
          </h1>
          <p className="text-sm text-on-surface-variant">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Xem lịch dạy hôm nay, danh sách học viên và nội dung các lớp bạn phụ trách.'
              : 'Tiếp tục khóa học, xem tài liệu và theo dõi tiến độ của bạn.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 transition-opacity"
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
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                Đăng tài liệu mới
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <>
              <Link
                href={ROUTES.instructor_schedule}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition-colors"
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
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                Đăng tài liệu mới
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.my_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold transition-colors"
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-surface border border-outline-variant/40 rounded-2xl p-5 flex items-center gap-4 shadow-sm"
          >
            <div className={`w-12 h-12 rounded-2xl ${card.bg} flex items-center justify-center shrink-0`}>
              <span className={`material-symbols-outlined text-[24px] ${card.color}`}>
                {card.icon}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-on-surface-variant truncate">{card.label}</div>
              <div className="text-xl font-black text-on-surface mt-0.5 truncate">{card.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* MAIN ROLE WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Primary Workspace */}
        <div className="lg:col-span-2 space-y-6">
          {roleMeta.key === 'INSTRUCTOR' ? (
            <div className="bg-surface border border-outline-variant/40 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-indigo-400">event_available</span>
                  Ca giảng dạy hôm nay
                </h2>
                <Link href={ROUTES.instructor_schedule} className="text-xs font-bold text-blue-400 hover:underline">
                  Xem toàn bộ lịch
                </Link>
              </div>
              {todaySchedules.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-background/60 border border-outline-variant/30 space-y-2">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant">event_busy</span>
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
            <div className="bg-surface border border-outline-variant/40 rounded-3xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-400">tune</span>
                Công việc đào tạo
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { title: 'Khóa học & Giáo trình', desc: 'Tạo khóa học, sắp xếp nội dung và cập nhật lịch học.', href: ROUTES.admin_courses, icon: 'play_lesson', color: 'text-blue-400' },
                  { title: 'Ghi danh & Tiến độ', desc: 'Xem danh sách học viên và tiến độ của từng lớp.', href: ROUTES.admin_enrollments, icon: 'assignment_ind', color: 'text-emerald-400' },
                  { title: 'Học viên & Giảng viên', desc: 'Quản lý tài khoản và vai trò của từng thành viên.', href: ROUTES.users, icon: 'groups', color: 'text-indigo-400' },
                  { title: 'Lịch dạy trong ngày', desc: 'Theo dõi các ca học trực tuyến đã được sắp xếp.', href: ROUTES.instructor_schedule, icon: 'event_available', color: 'text-amber-400' },
                ].map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="p-5 rounded-2xl bg-background/60 border border-outline-variant/30 hover:border-blue-500/40 transition-all space-y-2"
                  >
                    <span className={`material-symbols-outlined text-[24px] ${item.color}`}>{item.icon}</span>
                    <h3 className="text-base font-bold text-on-surface">{item.title}</h3>
                    <p className="text-xs text-on-surface-variant leading-relaxed">{item.desc}</p>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-surface border border-outline-variant/40 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-blue-400">local_library</span>
                  Lớp học của tôi
                </h2>
                <Link href={ROUTES.my_courses} className="text-xs font-bold text-blue-400 hover:underline">
                  Mở trang lớp học
                </Link>
              </div>

              {!isLoaded ? (
                <div className="h-32 rounded-2xl bg-surface-variant/30 animate-pulse" />
              ) : myEnrolledCourses.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-background/60 border border-outline-variant/30 space-y-3">
                  <span className="material-symbols-outlined text-4xl text-blue-400">school</span>
                  <h3 className="text-base font-bold text-on-surface">Bạn chưa ghi danh lớp học nào</h3>
                  <p className="text-xs text-on-surface-variant">
                    Xem chương trình đào tạo và chọn khóa học phù hợp với mục tiêu của bạn.
                  </p>
                  <Link
                    href={ROUTES.courses}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold"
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
                          className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold shrink-0 text-center"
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
        <div className="bg-surface border border-outline-variant/40 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-blue-400">campaign</span>
              Bảng tin học vụ
            </h2>
            <Link href={ROUTES.notifications} className="text-xs font-bold text-blue-400 hover:underline">
              Tất cả
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-on-surface-variant">Hiện chưa có thông báo học vụ mới.</p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-2xl bg-background/60 border border-outline-variant/30 space-y-1"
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
