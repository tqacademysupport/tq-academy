'use client'

import { teachesClass } from '@/lib/courseDelivery'
import { isLearningNotice } from '@/lib/legacyPayments'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { fetchAdminStats, fetchNotifications } from '@/lib/clientCache'
import StudentDashboardSchedule from '@/components/schedule/StudentDashboardSchedule'
import SurfaceLink from '@/components/SurfaceLink'

export default function DashboardPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses()
  const [notifications, setNotifications] = useState<any[]>([])
  const [adminStats, setAdminStats] = useState<any>(null)
  const [teaching, setTeaching] = useState<{
    todayClassesCount?: number
    pendingGradingCount?: number
    unresolvedQuestionsCount?: number
  } | null>(null)

  const roleMeta = getAcademicRoleMeta(role)

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const token = localStorage.getItem('tq_token')
        if (!token) return

        const [notifsData, adminStatsData] = await Promise.all([
          fetchNotifications({ token }),
          role === 'ADMIN' ? fetchAdminStats(token, { force: true }) : Promise.resolve(null),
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

  useEffect(() => {
    if (role !== 'INSTRUCTOR') return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    // Lỗi tải thì để "—", không hiển thị số giả.
    fetch('/api/instructor/dashboard-summary', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(setTeaching)
      .catch(() => setTeaching(null))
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
      totalLessons += enr?.totalProgressSessions ?? 0
      completedLessons += enr?.verifiedSessionsCount ?? 0
    }
    const percent =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0
    return { totalLessons, completedLessons, percent }
  }, [myEnrolledCourses, enrollments])

  const instructorCourses = useMemo(() => {
    if (!user) return []
    // Khóa mình phụ trách hoặc có lớp được phân công dạy.
    return activeCourses.filter(
      (c) =>
        c.instructorId === user.id || (c.schedules || []).some((s) => teachesClass(s, c, user.id))
    )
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
        if (!teachesClass(sched, course, user?.id)) continue
        if (!sched.days || sched.days.includes(todayStr) || sched.days === todayDateStr) {
          list.push({ course, schedule: sched })
        }
      }
    }
    return list
  }, [instructorCourses, user])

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
            label: 'Tổng ca học Live',
            value: fmt(
              instructorCourses.reduce(
                (sum, c) => sum + (c.schedules || []).filter((s) => teachesClass(s, c, user?.id)).length,
                0
              )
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
            label: 'Buổi học đã xác nhận',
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F5F0] dark:bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-[#099F69]" aria-hidden="true" />
              {roleMeta.label} · TQ Academy
            </span>
            {roleMeta.key === 'STUDENT' && user?.studentCode && (
              <span className="inline-flex items-center rounded-full border border-[#BBE4D5] dark:border-emerald-800/40 bg-white dark:bg-[#172130] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
                Mã HV: {user.studentCode}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            {roleMeta.key === 'ADMIN' ? 'Tổng quan học vụ & đào tạo' : roleMeta.key === 'INSTRUCTOR' ? 'Bàn làm việc giảng viên' : 'Không gian học tập của bạn'}
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 max-w-2xl leading-relaxed">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Xem lịch dạy hôm nay, danh sách học viên và nội dung các lớp bạn phụ trách.'
              : 'Theo dõi buổi học sắp tới, hạn nộp bài tập và lịch học theo tháng tại một nơi duy nhất.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_operations}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-primary text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">monitoring</span>
                Vận hành &amp; Doanh thu
              </Link>
              <Link
                href={ROUTES.admin_courses}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">play_lesson</span>
                Khóa học &amp; Giáo trình
              </Link>
              <Link
                href={ROUTES.admin_enrollments}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">assignment_ind</span>
                Ghi danh &amp; Tiến độ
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
                href={ROUTES.instructor_grading}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">grading</span>
                Chấm bài &amp; Sổ điểm
              </Link>
              <Link
                href={ROUTES.instructor_exams}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">quiz</span>
                Đề thi &amp; Câu hỏi
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.exams}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-xs sm:text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">quiz</span>
                Thi thử
              </Link>
              <Link
                href={ROUTES.grades}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-xs sm:text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">grading</span>
                Bảng điểm
              </Link>
              <Link
                href={ROUTES.questions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-variant/50 border border-outline-variant/40 text-on-surface text-xs sm:text-sm font-semibold hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">help_center</span>
                Hỏi đáp
              </Link>
            </>
          )}
        </div>
      </div>

      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule compact />}

      {roleMeta.key === 'INSTRUCTOR' && (
        <section aria-label="Việc giảng dạy hôm nay" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: 'Lớp dạy hôm nay', value: teaching?.todayClassesCount, href: ROUTES.instructor_schedule },
            { label: 'Bài cần chấm', value: teaching?.pendingGradingCount, href: '/dashboard/instructor/grading' },
            { label: 'Câu hỏi chưa trả lời', value: teaching?.unresolvedQuestionsCount, href: '/dashboard/questions' },
          ].map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-lg border border-outline-variant bg-surface p-4 hover:border-primary"
            >
              <span className="block text-sm text-on-surface-variant">{item.label}</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums text-on-surface">
                {typeof item.value === 'number' ? fmt(item.value) : '—'}
              </span>
            </Link>
          ))}
        </section>
      )}

      {roleMeta.key === 'ADMIN' && (
        <section aria-label="Việc cần xử lý" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-on-surface">Việc cần xử lý</h2>
            <p className="mb-0 text-sm text-on-surface-variant">
              Doanh thu đã thu:{' '}
              <strong className="tabular-nums text-on-surface">
                {typeof adminStats?.revenueVnd === 'number'
                  ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(adminStats.revenueVnd)
                  : '—'}
              </strong>
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Chờ xếp lớp', value: adminStats?.waitingClassCount, href: `${ROUTES.admin_schedules}?tab=unassigned` },
              { label: 'Phản hồi lịch chưa xử lý', value: adminStats?.openScheduleConflictsCount, href: `${ROUTES.admin_schedules}?tab=conflicts` },
              { label: 'Buổi sắp diễn ra thiếu link', value: adminStats?.upcomingMissingLinkCount, href: `${ROUTES.admin_schedules}?tab=timetable` },
              { label: 'Giao dịch cần đối soát', value: adminStats?.needsReviewOrdersCount, href: `${ROUTES.admin_operations}?status=NEEDS_REVIEW` },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 transition-colors hover:border-[#3385F0]"
              >
                <span className="block text-xs sm:text-[13px] font-bold text-[#4D595E] dark:text-slate-300">{item.label}</span>
                <span className="mt-2 block text-2xl font-bold tabular-nums text-[#1B2124] dark:text-white">
                  {typeof item.value === 'number' ? item.value.toLocaleString('vi-VN') : '—'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* AURORA 4-COLUMN BORDERED KPI GRID — Calibrated Dense Metrics */}
      <dl className={`grid grid-cols-1 overflow-hidden rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] divide-y sm:divide-y-0 sm:divide-x divide-[#DBE6EB] dark:divide-white/10 ${statCards.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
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
                  { title: 'Đơn hàng, Doanh thu & Vận hành', desc: 'Đối soát đơn payOS, danh mục khóa học, kiểm duyệt đánh giá và nhật ký.', href: ROUTES.admin_operations, icon: 'monitoring' },
                  { title: 'Khóa học và giáo trình', desc: 'Tạo khóa học, sắp xếp chương/bài học và cập nhật lịch học.', href: ROUTES.admin_courses, icon: 'play_lesson' },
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
                  <SurfaceLink
                    surface="storefront"
                    href="/academy"
                    className="btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold"
                  >
                    Khám phá khóa học trên TQ Academy ↗
                  </SurfaceLink>
                </div>
              ) : (
                <div className="space-y-3">
                  {myEnrolledCourses.map((course) => {
                    const enr = enrollments.find((e) => e.courseId === course.id)
                    const pct = enr?.progressPercent ?? 0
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
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link
                            href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                            className="btn-primary rounded-md px-4 py-2 text-center text-xs sm:text-sm font-semibold"
                          >
                            Học tiếp bài giảng
                          </Link>
                          <Link
                            href={ROUTES.my_courses}
                            className="btn-social rounded-md px-3 py-2 text-center text-xs sm:text-sm font-semibold"
                          >
                            Chi tiết lớp
                          </Link>
                        </div>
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
