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
      {/* Clean Unified Role Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">
              <span className="size-1.5 rounded-full bg-[#0A54C2] dark:bg-[#7DC1FF]" aria-hidden="true" />
              {roleMeta.label} · TQ Academy
            </span>
            {roleMeta.key === 'STUDENT' && user?.studentCode && (
              <span className="inline-flex items-center rounded-md border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-[#172130] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0F2350] dark:text-slate-200 tabular-nums">
                Mã HV: {user.studentCode}
              </span>
            )}
          </div>
          <h1 className="academy-page-title text-on-surface">
            {roleMeta.key === 'ADMIN' ? 'Tổng quan học vụ & đào tạo' : roleMeta.key === 'INSTRUCTOR' ? 'Bàn làm việc giảng viên' : 'Không gian học tập của bạn'}
          </h1>
          <p className="text-xs sm:text-[13px] text-on-surface-variant max-w-2xl leading-relaxed">
            {roleMeta.key === 'ADMIN'
              ? 'Theo dõi lớp học, giảng viên, học viên và các công việc đào tạo trong ngày.'
              : roleMeta.key === 'INSTRUCTOR'
              ? 'Xem lịch dạy hôm nay, danh sách học viên và nội dung các lớp bạn phụ trách.'
              : 'Theo dõi buổi học sắp tới, hạn nộp bài tập và tiến độ các khóa học tại một nơi duy nhất.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {roleMeta.key === 'ADMIN' ? (
            <>
              <Link
                href={ROUTES.admin_schedules}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] text-white text-xs sm:text-[13px] font-semibold transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>calendar_month</span>
                Lịch &amp; Lớp học
              </Link>
              <Link
                href={ROUTES.admin_operations}
                className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-xl bg-white dark:bg-[#172130] border border-[#DCE6F2] dark:border-white/10 text-[#0F2350] dark:text-slate-200 text-xs sm:text-[13px] font-semibold hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>monitoring</span>
                Doanh thu &amp; Đơn hàng
              </Link>
            </>
          ) : roleMeta.key === 'INSTRUCTOR' ? (
            <>
              <Link
                href={ROUTES.instructor_schedule}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] text-white text-xs sm:text-[13px] font-semibold transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>event_note</span>
                Lịch dạy hôm nay
              </Link>
              <Link
                href={ROUTES.instructor_grading}
                className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-xl bg-white dark:bg-[#172130] border border-[#DCE6F2] dark:border-white/10 text-[#0F2350] dark:text-slate-200 text-xs sm:text-[13px] font-semibold hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>grading</span>
                Chấm bài
              </Link>
            </>
          ) : (
            <>
              <Link
                href={ROUTES.my_courses}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] text-white text-xs sm:text-[13px] font-semibold transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>local_library</span>
                Vào lớp học
              </Link>
              <Link
                href={ROUTES.grades}
                className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-xl bg-white dark:bg-[#172130] border border-[#DCE6F2] dark:border-white/10 text-[#0F2350] dark:text-slate-200 text-xs sm:text-[13px] font-semibold hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>grading</span>
                Bảng điểm
              </Link>
            </>
          )}
        </div>
      </div>

      {roleMeta.key === 'STUDENT' && <StudentDashboardSchedule compact />}

      {roleMeta.key === 'INSTRUCTOR' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { label: 'Lớp dạy hôm nay', value: teaching?.todayClassesCount, href: ROUTES.instructor_schedule },
            { label: 'Bài cần chấm', value: teaching?.pendingGradingCount, href: '/dashboard/instructor/grading' },
            { label: 'Câu hỏi chưa trả lời', value: teaching?.unresolvedQuestionsCount, href: '/dashboard/questions' },
          ].map((item) => {
            const count = typeof item.value === 'number' ? item.value : 0
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-medium transition-colors ${
                  count > 0
                    ? 'border-amber-200 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70'
                    : 'border-[#E2EAF2] dark:border-white/10 bg-white dark:bg-[#111822] text-[#475569] dark:text-slate-300 hover:border-[#0A54C2]/40'
                }`}
              >
                <span>{item.label}</span>
                <strong className="tabular-nums font-bold">{typeof item.value === 'number' ? fmt(item.value) : '—'}</strong>
              </Link>
            )
          })}
        </div>
      )}

      {roleMeta.key === 'ADMIN' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: 'Chờ xếp lớp', value: adminStats?.waitingClassCount, href: `${ROUTES.admin_schedules}?tab=unassigned` },
              { label: 'Phản hồi lịch', value: adminStats?.openScheduleConflictsCount, href: `${ROUTES.admin_schedules}?tab=conflicts` },
              { label: 'Thiếu link học', value: adminStats?.upcomingMissingLinkCount, href: `${ROUTES.admin_schedules}?tab=timetable` },
              { label: 'Cần đối soát', value: adminStats?.needsReviewOrdersCount, href: `${ROUTES.admin_operations}?status=NEEDS_REVIEW` },
            ].map((item) => {
              const count = typeof item.value === 'number' ? item.value : 0
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-medium transition-colors ${
                    count > 0
                      ? 'border-amber-200 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70'
                      : 'border-[#E2EAF2] dark:border-white/10 bg-white dark:bg-[#111822] text-[#475569] dark:text-slate-300 hover:border-[#0A54C2]/40'
                  }`}
                >
                  <span>{item.label}</span>
                  <strong className="tabular-nums font-bold">{typeof item.value === 'number' ? item.value.toLocaleString('vi-VN') : '—'}</strong>
                </Link>
              )
            })}
          </div>
          <p className="mb-0 text-xs text-on-surface-variant">
            Doanh thu:{' '}
            <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
              {typeof adminStats?.revenueVnd === 'number'
                ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(adminStats.revenueVnd)
                : '—'}
            </strong>
          </p>
        </div>
      )}

      {/* Clean 4-Column KPI Grid */}
      <dl className={`grid grid-cols-1 gap-3.5 ${statCards.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
        {statCards.map((card) => (
          <div
            key={card.label}
            className="tq-kpi min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-on-surface-variant">{card.label}</dt>
                <dd className="mt-2 break-words text-2xl font-bold tabular-nums text-on-surface">
                  {card.value}
                </dd>
              </div>
              <div className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${card.toneBg} ${card.toneText}`}>
                <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 350" }}>{card.icon}</span>
              </div>
            </div>
            <p className="mb-0 text-xs text-on-surface-variant">
              {card.hintPrefix}
              <Link href={card.hintHref} className="text-[#0A54C2] dark:text-[#7DC1FF] font-semibold hover:underline">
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
            <div className="tq-card space-y-3 p-5 sm:p-6">
              <h2 className="text-base font-bold text-on-surface">
                Công việc đào tạo
              </h2>
              <div className="divide-y divide-outline-variant/70 border-t border-outline-variant/70">
                {[
                  { title: 'Đơn hàng, Doanh thu & Vận hành', desc: 'Đối soát đơn SePay / chuyển khoản, danh mục khóa học, đánh giá và nhật ký.', href: ROUTES.admin_operations, icon: 'monitoring' },
                  { title: 'Khóa học và giáo trình', desc: 'Tạo khóa học, sắp xếp chương/bài học và cập nhật lịch học.', href: ROUTES.admin_courses, icon: 'menu_book' },
                  { title: 'Lịch học & Xếp lớp', desc: 'Quản lý ca học, xếp lớp cho học viên chờ và xử lý phản hồi lịch.', href: ROUTES.admin_schedules, icon: 'calendar_month' },
                  { title: 'Thành viên & Phân quyền', desc: 'Quản lý tài khoản, mã học viên 6 số, vai trò và cấp/thu hồi khóa học.', href: ROUTES.users, icon: 'groups' },
                  { title: 'Lịch dạy toàn trường', desc: 'Theo dõi các ca học trực tuyến và link phòng học trong ngày.', href: ROUTES.instructor_schedule, icon: 'event_note' },
                ].map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="group grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 py-3.5 transition-colors hover:bg-[#F7FAFE] dark:hover:bg-white/[0.03] -mx-2 px-2 rounded-lg no-underline"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[19px] text-[#64748B] group-hover:text-[#0A54C2] transition-colors" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>{item.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-on-surface">{item.title}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-on-surface-variant">{item.desc}</span>
                    </span>
                    <span aria-hidden="true" className="material-symbols-outlined text-[17px] text-[#94A3B8] motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5">chevron_right</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="tq-card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-on-surface">
                  Lớp học của tôi
                </h2>
                <Link href={ROUTES.my_courses} className="text-xs font-semibold text-[#0A54C2] dark:text-[#7DC1FF] hover:underline">
                  Xem tất cả →
                </Link>
              </div>

              {!isLoaded ? (
                <p role="status" className="text-sm text-on-surface-variant">Đang tải lớp học…</p>
              ) : myEnrolledCourses.length === 0 ? (
                <div className="space-y-3 rounded-xl border border-dashed border-outline-variant bg-surface-container-low p-6 text-center">
                  <h3 className="text-sm font-bold text-on-surface">Bạn chưa ghi danh lớp học nào</h3>
                  <p className="text-xs text-on-surface-variant">
                    Xem chương trình đào tạo và chọn khóa học phù hợp với mục tiêu của bạn.
                  </p>
                  <SurfaceLink
                    surface="storefront"
                    href="/academy"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-semibold text-white no-underline"
                  >
                    Khám phá khóa học trên TQ Academy ↗
                  </SurfaceLink>
                </div>
              ) : (
                <div className="space-y-3">
                  {myEnrolledCourses.map((course) => {
                    const enr = enrollments.find((e) => e.courseId === course.id)
                    const pct = enr?.progressPercent ?? 0
                    const cleanTitle = course.title.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim()
                    return (
                      <div
                        key={course.id}
                        className="p-3.5 sm:p-4 rounded-xl bg-[#F8FAFC] dark:bg-white/[0.03] border border-[#E4EAF2] dark:border-white/10 hover:border-[#BFD7F5] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="hidden sm:block w-24 aspect-[16/10] rounded-lg overflow-hidden shrink-0 bg-[#EEF3F9] dark:bg-white/[0.06] border border-[#E4EAF2] dark:border-white/10">
                            {course.thumbnail && (
                              <img src={course.thumbnail} alt={cleanTitle} className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <h3 className="text-sm font-bold text-on-surface truncate">{cleanTitle}</h3>
                            <p className="text-xs text-on-surface-variant truncate">Giảng viên: {course.instructor}</p>
                            <div className="flex items-center gap-2.5 pt-0.5">
                              <div className="flex-1 h-1.5 rounded-full bg-[#E8EFF7] dark:bg-white/10 overflow-hidden">
                                <div className="h-full bg-[#0A54C2] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="text-xs font-bold text-[#0A54C2] dark:text-[#7DC1FF] shrink-0 tabular-nums">{pct}%</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Link
                            href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                            className="inline-flex h-9 items-center justify-center rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-3.5 text-xs font-semibold text-white transition-colors no-underline"
                          >
                            Học tiếp
                          </Link>
                          <Link
                            href={ROUTES.my_courses}
                            className="inline-flex h-9 items-center justify-center rounded-xl border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 text-xs font-semibold text-[#475569] dark:text-slate-200 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors no-underline"
                          >
                            Chi tiết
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
        <div className="tq-card space-y-3 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-on-surface">
              Bảng tin học vụ
            </h2>
            <Link href={ROUTES.notifications} className="text-xs font-semibold text-[#0A54C2] dark:text-[#7DC1FF] hover:underline">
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
