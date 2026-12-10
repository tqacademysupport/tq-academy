'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { fetchAdminStats, fetchNotifications } from '@/lib/clientCache'
import StudentDashboardSchedule from '@/components/schedule/StudentDashboardSchedule'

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

        const [notifsData, adminStatsData] = await Promise.all([
          fetchNotifications({ token }),
          role === 'ADMIN' ? fetchAdminStats(token) : Promise.resolve(null),
        ])

        if (Array.isArray(notifsData)) {
          setNotifications(notifsData.filter(isLearningNotice).slice(0, 5))
        }

        if (adminStatsData) {
          setAdminStats(adminStatsData)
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
            icon: 'school',
            toneBg: 'bg-[#EAF3FD] dark:bg-[#143560]',
            toneText: 'text-[#3385F0] dark:text-[#7DB1F5]',
            hintPrefix: 'Quản lý tại ',
            hintLabel: 'Danh sách khóa học',
            hintHref: ROUTES.admin_courses,
          },
          {
            label: 'Tổng thành viên',
            value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
            icon: 'groups',
            toneBg: 'bg-[#E6F5F0] dark:bg-emerald-950/60',
            toneText: 'text-[#099F69] dark:text-emerald-400',
            hintPrefix: 'Xem chi tiết ',
            hintLabel: 'Học viên & Giảng viên',
            hintHref: ROUTES.users,
          },
          {
            label: 'Tổng bài giảng',
            value: fmt(
              activeCourses.reduce((sum, c) => sum + (c.curriculum?.length || c.lessons || 0), 0)
            ),
            icon: 'menu_book',
            toneBg: 'bg-[#FEEFE1] dark:bg-amber-950/60',
            toneText: 'text-[#F68D2A] dark:text-amber-400',
            hintPrefix: 'Cập nhật ',
            hintLabel: 'Thư viện học liệu',
            hintHref: ROUTES.dashboard_documents,
          },
          {
            label: 'Thông báo học vụ',
            value: fmt(notifications.length),
            icon: 'campaign',
            toneBg: 'bg-[#E0F3FA] dark:bg-sky-950/60',
            toneText: 'text-[#0DA6D6] dark:text-sky-400',
            hintPrefix: 'Mở ',
            hintLabel: 'Bảng tin trường',
            hintHref: ROUTES.notifications,
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          {
            label: 'Lớp phụ trách',
            value: fmt(instructorCourses.length),
            icon: 'cast_for_education',
            toneBg: 'bg-[#EAF3FD] dark:bg-[#143560]',
            toneText: 'text-[#3385F0] dark:text-[#7DB1F5]',
            hintPrefix: 'Xem ',
            hintLabel: 'Giáo trình lớp',
            hintHref: ROUTES.admin_courses,
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
            icon: 'event_available',
            toneBg: 'bg-[#FEEFE1] dark:bg-amber-950/60',
            toneText: 'text-[#F68D2A] dark:text-amber-400',
            hintPrefix: 'Mở ',
            hintLabel: 'Lịch giảng dạy',
            hintHref: ROUTES.instructor_schedule,
          },
          {
            label: 'Tổng ca học Live',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
            icon: 'videocam',
            toneBg: 'bg-[#E6F5F0] dark:bg-emerald-950/60',
            toneText: 'text-[#099F69] dark:text-emerald-400',
            hintPrefix: 'Lưu trữ ',
            hintLabel: 'Video buổi học',
            hintHref: ROUTES.recordings,
          },
          {
            label: 'Tổng bài giảng',
            value: fmt(
              instructorCourses.reduce(
                (sum, c) => sum + (c.curriculum?.length || c.lessons || 0),
                0
              )
            ),
            icon: 'folder_copy',
            toneBg: 'bg-[#E0F3FA] dark:bg-sky-950/60',
            toneText: 'text-[#0DA6D6] dark:text-sky-400',
            hintPrefix: 'Quản lý ',
            hintLabel: 'Tài liệu lớp',
            hintHref: ROUTES.dashboard_documents,
          },
        ]
      : [
          {
            label: 'Lớp đang theo học',
            value: fmt(myEnrolledCourses.length),
            icon: 'local_library',
            toneBg: 'bg-[#EAF3FD] dark:bg-[#143560]',
            toneText: 'text-[#3385F0] dark:text-[#7DB1F5]',
            hintPrefix: 'Truy cập ',
            hintLabel: 'Lớp học của tôi',
            hintHref: ROUTES.my_courses,
          },
          {
            label: 'Bài học hoàn thành',
            value: `${fmt(studentProgress.completedLessons)}/${fmt(studentProgress.totalLessons)}`,
            icon: 'task_alt',
            toneBg: 'bg-[#E6F5F0] dark:bg-emerald-950/60',
            toneText: 'text-[#099F69] dark:text-emerald-400',
            hintPrefix: 'Xem lại ',
            hintLabel: 'Video buổi học',
            hintHref: ROUTES.recordings,
          },
          {
            label: 'Tiến độ trung bình',
            value: `${studentProgress.percent}%`,
            icon: 'trending_up',
            toneBg: 'bg-[#FEEFE1] dark:bg-amber-950/60',
            toneText: 'text-[#F68D2A] dark:text-amber-400',
            hintPrefix: 'Kiểm tra ',
            hintLabel: 'Lịch học tuần này',
            hintHref: ROUTES.schedule,
          },
          {
            label: 'Kho học liệu mở',
            value: fmt(activeCourses.length),
            icon: 'folder_open',
            toneBg: 'bg-[#E0F3FA] dark:bg-sky-950/60',
            toneText: 'text-[#0DA6D6] dark:text-sky-400',
            hintPrefix: 'Tra cứu ',
            hintLabel: 'Tài liệu học tập',
            hintHref: ROUTES.dashboard_documents,
          },
        ]

  return (
    <div className="space-y-6">
      {/* AURORA ROLE HEADER — Calibrated Dense Scale */}
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3FD] dark:bg-[#143560] px-2.5 py-0.5 text-[11px] font-bold text-[#3385F0] dark:text-[#7DB1F5]">
            <span className="size-1.5 rounded-full bg-[#3385F0]" aria-hidden="true" />
            {roleMeta.label} · TQ Academy
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            {roleMeta.key === 'ADMIN' ? 'Tổng quan học vụ & đào tạo' : roleMeta.key === 'INSTRUCTOR' ? 'Bàn làm việc giảng viên' : 'Không gian học tập của bạn'}
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 max-w-2xl leading-relaxed">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Xem lịch dạy hôm nay, danh sách học viên và nội dung các lớp bạn phụ trách.'
              : 'Tiếp tục khóa học theo ca, mở video ghi hình buổi học và tra cứu giáo trình lớp.'}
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

      {/* STUDENT SCHEDULE OVERVIEW — Mốc thời gian & Lịch học theo tháng */}
      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule />}

      {/* AURORA 4-COLUMN BORDERED KPI GRID — Calibrated Dense Metrics */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 overflow-hidden rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] divide-y sm:divide-y-0 sm:divide-x divide-[#DBE6EB] dark:divide-white/10">
        {statCards.map((card, idx) => (
          <div
            key={card.label}
            className={`min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3 ${
              idx >= 2 ? 'sm:border-t xl:border-t-0 border-[#DBE6EB] dark:border-white/10' : ''
            }`}
          >
            <div>
              <dt className="text-xs sm:text-[13px] font-bold text-[#4D595E] dark:text-slate-300">{card.label}</dt>
              <div className={`mt-3 mb-2 inline-flex size-10 items-center justify-center rounded-lg ${card.toneBg} ${card.toneText}`}>
                <span className="material-symbols-outlined text-[22px]">{card.icon}</span>
              </div>
              <dd className="break-words text-2xl font-bold tabular-nums text-[#1B2124] dark:text-white">
                {card.value}
              </dd>
            </div>
            <p className="mb-0 text-xs font-medium text-[#77878F]">
              {card.hintPrefix}
              <Link href={card.hintHref} className="text-[#3385F0] font-semibold hover:underline">
                {card.hintLabel}
              </Link>
            </p>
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
