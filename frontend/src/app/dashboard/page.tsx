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
            hintPrefix: 'Quản lý tại ',
            hintLabel: 'Danh sách khóa học',
            hintHref: ROUTES.admin_courses,
          },
          {
            label: 'Tổng thành viên',
            value: typeof adminStats?.totalUsers === 'number' ? fmt(adminStats.totalUsers) : '—',
            hintPrefix: 'Xem chi tiết ',
            hintLabel: 'Học viên & Giảng viên',
            hintHref: ROUTES.users,
          },
          {
            label: 'Tổng bài giảng',
            value: fmt(
              activeCourses.reduce((sum, c) => sum + (c.curriculum?.length || c.lessons || 0), 0)
            ),
            hintPrefix: 'Cập nhật ',
            hintLabel: 'Thư viện học liệu',
            hintHref: ROUTES.dashboard_documents,
          },
          {
            label: 'Thông báo học vụ',
            value: fmt(notifications.length),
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
            hintPrefix: 'Xem ',
            hintLabel: 'Giáo trình lớp',
            hintHref: ROUTES.admin_courses,
          },
          {
            label: 'Ca dạy hôm nay',
            value: fmt(todaySchedules.length),
            hintPrefix: 'Mở ',
            hintLabel: 'Lịch giảng dạy',
            hintHref: ROUTES.instructor_schedule,
          },
          {
            label: 'Tổng ca học Live',
            value: fmt(
              instructorCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
            ),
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
            hintPrefix: 'Quản lý ',
            hintLabel: 'Tài liệu lớp',
            hintHref: ROUTES.dashboard_documents,
          },
        ]
      : [
          {
            label: 'Lớp đang theo học',
            value: fmt(myEnrolledCourses.length),
            hintPrefix: 'Truy cập ',
            hintLabel: 'Lớp học của tôi',
            hintHref: ROUTES.my_courses,
          },
          {
            label: 'Bài học hoàn thành',
            value: `${fmt(studentProgress.completedLessons)}/${fmt(studentProgress.totalLessons)}`,
            hintPrefix: 'Xem lại ',
            hintLabel: 'Video buổi học',
            hintHref: ROUTES.recordings,
          },
          {
            label: 'Tiến độ trung bình',
            value: `${studentProgress.percent}%`,
            hintPrefix: 'Kiểm tra ',
            hintLabel: 'Lịch học tuần này',
            hintHref: ROUTES.schedule,
          },
          {
            label: 'Kho học liệu mở',
            value: fmt(activeCourses.length),
            hintPrefix: 'Tra cứu ',
            hintLabel: 'Tài liệu học tập',
            hintHref: ROUTES.dashboard_documents,
          },
        ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-snug tracking-tight text-on-surface sm:text-[28px]">
            {roleMeta.key === 'ADMIN' ? 'Tổng quan học vụ & đào tạo' : roleMeta.key === 'INSTRUCTOR' ? 'Tổng quan giảng dạy' : `Chào ${user?.name?.trim().split(/\s+/).pop() || 'bạn'}, hôm nay học gì?`}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-on-surface-variant">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Lịch dạy và công việc của các lớp được phân công.'
              : 'Lịch học, lớp đang theo và thông báo của bạn.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_schedules}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">calendar_view_week</span>
                Lịch học &amp; Lớp
              </Link>
              <Link
                href={ROUTES.admin_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                Quản lý khóa học
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <>
              <Link
                href={ROUTES.dashboard_documents}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">upload_file</span>
                Đăng tài liệu
              </Link>
              <Link
                href={ROUTES.instructor_schedule}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">event_available</span>
                Lịch dạy hôm nay
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">menu_book</span>
                Khám phá khóa học
              </Link>
              <Link
                href={ROUTES.my_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">local_library</span>
                Vào lớp của tôi
              </Link>
            </>
          )}
        </div>
      </div>

      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule compact />}

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {statCards.map((card) => (
          <Link
            key={card.label}
            href={card.hintHref}
            className="group min-w-0 rounded-2xl border border-outline-variant bg-surface p-5 transition-all hover:border-primary/40 hover:shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <dt className="text-xs font-medium text-on-surface-variant">{card.label}</dt>
              <span className="material-symbols-outlined text-[16px] text-on-surface-variant/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary">
                arrow_forward
              </span>
            </div>
            <dd className="mt-2.5 break-words text-[28px] font-bold leading-none tracking-tight tabular-nums text-on-surface">
              {card.value}
            </dd>
          </Link>
        ))}
      </dl>

      {/* MAIN ROLE WORKSPACE */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Left 2 cols: Primary Workspace */}
        <div className="min-w-0 space-y-6">
          {roleMeta.key === 'INSTRUCTOR' ? (
            <div className="space-y-4 rounded-[14px] border border-outline-variant bg-surface p-4 sm:p-6">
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
            <div className="space-y-4 rounded-2xl border border-outline-variant/80 bg-surface p-5 sm:p-6">
              <h2 className="text-base font-semibold text-on-surface">
                Tác vụ đào tạo nhanh
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { title: 'Khóa học & giáo trình', desc: 'Tạo khóa học, cập nhật nội dung và học phí.', href: ROUTES.admin_courses, icon: 'play_lesson' },
                  { title: 'Lịch học & lớp học phần', desc: 'Tạo lớp, xếp học viên và công bố thời khóa biểu.', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
                  { title: 'Ghi danh học viên', desc: 'Quản lý danh sách ghi danh và tiến độ lớp.', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
                  { title: 'Thành viên', desc: 'Quản lý tài khoản học viên, giảng viên và phân quyền.', href: ROUTES.users, icon: 'groups' },
                ].map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="group flex items-start gap-3.5 rounded-xl border border-outline-variant/70 bg-background/60 p-4 transition-all hover:border-primary/40 hover:bg-surface hover:shadow-xs"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">{item.icon}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors">{item.title}</span>
                        <span aria-hidden="true" className="text-xs text-on-surface-variant group-hover:translate-x-0.5 transition-transform">→</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{item.desc}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-[14px] border border-outline-variant bg-surface p-4 sm:p-6">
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
                              <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs font-bold text-primary shrink-0 tabular-nums">{pct}%</span>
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
        <div className="space-y-4 rounded-[14px] border border-outline-variant bg-surface p-4 sm:p-6">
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
