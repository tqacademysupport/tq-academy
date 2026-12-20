'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { fetchAdminStats, fetchPublicSettings } from '@/lib/clientCache'
import SurfaceLink from '@/components/SurfaceLink'
import {
  ROUTES,
  type NavItem,
  getAcademicRoleMeta,
} from '@/lib/constants'
import { useRole } from '@/context/RoleContext'

interface SidebarSection {
  id: string
  title: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  items: NavItem[]
}

const ADMIN_CORE_ITEMS: NavItem[] = [
  { label: 'Tổng quan Học viện', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch học & Lớp', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Ghi danh & Tiến độ', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Học viên & Giảng viên', href: ROUTES.users, icon: 'groups' },
]

const ADMIN_ACADEMIC_ITEMS: NavItem[] = [
  { label: 'Khóa học & Giáo trình', href: ROUTES.admin_courses, icon: 'play_lesson' },
  { label: 'Chấm bài & Sổ điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Quản lý Chứng nhận', href: ROUTES.admin_certificates, icon: 'workspace_premium' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'folder_copy' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'help_center' },
  { label: 'Lịch dạy Toàn trường', href: ROUTES.instructor_schedule, icon: 'event_available' },
]

const ADMIN_OPS_ITEMS: NavItem[] = [
  { label: 'Đơn hàng & Doanh thu', href: ROUTES.admin_operations, icon: 'monitoring' },
  { label: 'Mã ưu đãi học phí', href: ROUTES.admin_vouchers, icon: 'local_activity' },
  { label: 'Hoa hồng giới thiệu', href: ROUTES.admin_referrals, icon: 'handshake' },
  { label: 'Bài viết học thuật', href: ROUTES.admin_blog, icon: 'edit_document' },
  { label: 'Hỗ trợ học vụ', href: ROUTES.admin_supports, icon: 'contact_support' },
  { label: 'Live Chat tư vấn', href: ROUTES.admin_live_chat, icon: 'forum' },
  { label: 'Cài đặt Trường học', href: ROUTES.admin_settings, icon: 'settings_applications' },
]

const INSTRUCTOR_PRIMARY_ITEMS: NavItem[] = [
  { label: 'Tổng quan Giảng dạy', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch dạy Hôm nay', href: ROUTES.instructor_schedule, icon: 'event_available' },
  { label: 'Chấm bài & Sổ điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'help_center' },
]

const INSTRUCTOR_CLASS_ITEMS: NavItem[] = [
  { label: 'Quản lý Ca học', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'upload_file' },
  { label: 'Quản lý Học viên', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Giáo trình & Khóa học', href: ROUTES.admin_courses, icon: 'play_lesson' },
  { label: 'Thông báo học vụ', href: ROUTES.notifications, icon: 'campaign' },
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
]

const STUDENT_CORE_ITEMS: NavItem[] = [
  { label: 'Tổng quan Học tập', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch học của tôi', href: ROUTES.schedule, icon: 'calendar_month' },
  { label: 'Lớp học của tôi', href: ROUTES.my_courses, icon: 'local_library' },
  { label: 'Bài tập của tôi', href: ROUTES.assignments, icon: 'assignment' },
  { label: 'Thi thử & Kiểm tra', href: ROUTES.exams, icon: 'quiz' },
  { label: 'Điểm số của tôi', href: ROUTES.grades, icon: 'grading' },
]

const STUDENT_RESOURCES_ITEMS: NavItem[] = [
  { label: 'Chứng nhận của tôi', href: ROUTES.certificates, icon: 'workspace_premium' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Tài liệu học tập', href: ROUTES.dashboard_documents, icon: 'folder_copy' },
  { label: 'Xin vắng mặt', href: ROUTES.attendance, icon: 'event_busy' },
]

const STUDENT_SUPPORT_ITEMS: NavItem[] = [
  { label: 'Hỏi đáp học tập', href: ROUTES.questions, icon: 'help_center' },
  { label: 'Đơn hàng của tôi', href: ROUTES.orders, icon: 'receipt_long' },
  { label: 'Thông báo & Hỗ trợ', href: ROUTES.notifications, icon: 'campaign' },
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
  { label: 'Giới thiệu bạn bè', href: ROUTES.affiliate, icon: 'handshake' },
]

function getInitials(name?: string | null, email?: string | null) {
  const source = (name || email || 'TQ').trim()
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export default function Sidebar({
  isCollapsed = false,
  toggleSidebar = () => {},
  isMobileOpen = false,
  closeMobile = () => {},
}: {
  isCollapsed?: boolean
  toggleSidebar?: () => void
  isMobileOpen?: boolean
  closeMobile?: () => void
}) {
  const pathname = usePathname()
  const { role, user, logout } = useRole()
  const roleMeta = getAcademicRoleMeta(role)
  const [affiliateEnabled, setAffiliateEnabled] = useState(false)
  const [adminBadges, setAdminBadges] = useState<{ schedules: number; operations: number }>({
    schedules: 0,
    operations: 0,
  })
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    admin_ops: true,
  })

  useEffect(() => {
    if (roleMeta.key !== 'STUDENT' && roleMeta.key !== 'ADMIN') return
    fetchPublicSettings()
      .then((settings) => setAffiliateEnabled(settings?.affiliate_enabled === 'true'))
      .catch(() => {})
  }, [roleMeta.key])

  useEffect(() => {
    if (roleMeta.key !== 'ADMIN') return
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
    if (!token) return
    fetchAdminStats(token)
      .then((stats) => {
        if (!stats) return
        const waiting = Number(stats.waitingClassCount || 0)
        const conflicts = Number(stats.openScheduleConflictsCount || 0)
        const needsReview = Number(stats.needsReviewOrdersCount || 0)
        setAdminBadges({
          schedules: waiting + conflicts,
          operations: needsReview,
        })
      })
      .catch(() => {})
  }, [roleMeta.key, pathname])

  const isActive = (href?: string) => {
    if (!href || href === '#') return false
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const sections: SidebarSection[] = useMemo(() => {
    if (roleMeta.key === 'ADMIN') {
      return [
        { id: 'admin_core', title: 'Học vụ & Lớp học', items: ADMIN_CORE_ITEMS },
        { id: 'admin_academic', title: 'Đào tạo & Học liệu', collapsible: true, items: ADMIN_ACADEMIC_ITEMS },
        {
          id: 'admin_ops',
          title: 'Vận hành & Hệ thống',
          collapsible: true,
          defaultCollapsed: true,
          items: ADMIN_OPS_ITEMS.filter((item) => affiliateEnabled || item.href !== ROUTES.admin_referrals),
        },
      ]
    }
    if (roleMeta.key === 'INSTRUCTOR') {
      return [
        { id: 'inst_primary', title: 'Giảng dạy', items: INSTRUCTOR_PRIMARY_ITEMS },
        { id: 'inst_class', title: 'Lớp học & Học liệu', items: INSTRUCTOR_CLASS_ITEMS },
      ]
    }
    return [
      { id: 'stu_core', title: 'Học tập', items: STUDENT_CORE_ITEMS },
      { id: 'stu_res', title: 'Học liệu & Thành tích', items: STUDENT_RESOURCES_ITEMS },
      {
        id: 'stu_support',
        title: 'Học vụ & Đơn hàng',
        items: STUDENT_SUPPORT_ITEMS.filter((item) => affiliateEnabled || item.href !== ROUTES.affiliate),
      },
    ]
  }, [roleMeta.key, affiliateEnabled])

  const getBadgeCount = (href?: string): number => {
    if (roleMeta.key !== 'ADMIN') return 0
    if (href === ROUTES.admin_schedules) return adminBadges.schedules
    if (href === ROUTES.admin_operations) return adminBadges.operations
    return 0
  }

  const toggleSection = (sectionId: string) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }))
  }

  const initials = getInitials(user?.name, user?.email)
  const avatarTone =
    roleMeta.key === 'ADMIN'
      ? 'bg-[#EAF3FD] text-[#075992] border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]'
      : roleMeta.key === 'INSTRUCTOR'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/60'
      : 'bg-[#E8F4EC] text-[#146B34] border-[#C3E5CE] dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60'

  const sidebarWidth = isCollapsed ? 'w-64 md:w-[72px]' : 'w-64'
  const profileActive = isActive(ROUTES.profile)

  return (
    <>
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] z-40"
          onClick={closeMobile}
        />
      )}

      <nav
        id="dashboard-navigation"
        aria-label="Điều hướng cổng đào tạo"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isMobileOpen) closeMobile()
        }}
        className={`flex flex-col h-[100dvh] bg-white dark:bg-[#0E1520] fixed left-0 top-0 border-r border-[#DBE6EB] dark:border-white/10 z-50 motion-safe:transition-[transform,width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${sidebarWidth} ${
          isMobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible md:translate-x-0'
        }`}
      >
        {/* Header aligned with DashboardNav (h-16) */}
        <div
          className={`h-16 shrink-0 border-b border-[#DBE6EB] dark:border-white/10 px-4 flex items-center justify-between gap-2 ${
            isCollapsed ? 'md:px-0 md:justify-center' : ''
          }`}
        >
          <Link
            href="/dashboard"
            onClick={closeMobile}
            className="flex items-center gap-2 min-w-0"
            aria-label="TQ Academy LMS, tổng quan học tập"
          >
            <div className="size-8 shrink-0 rounded-lg bg-[#0B213F] dark:bg-[#173357] text-white flex items-center justify-center text-xs font-extrabold tracking-tight">
              <span className="text-[#ff7849]">T</span>Q
            </div>
            <div className={`flex items-center gap-1.5 min-w-0 ${isCollapsed ? 'md:hidden' : ''}`}>
              <span className="text-[17px] font-extrabold tracking-tight truncate">
                <span className="text-[#0B213F] dark:text-white">Academy</span>
              </span>
              <span className="rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 text-[10px] font-semibold text-[#075992] dark:text-[#8EC5FF]">
                LMS
              </span>
            </div>
          </Link>

          {!isCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex size-8 shrink-0 rounded-lg items-center justify-center text-[#64748B] hover:text-[#0B213F] dark:hover:text-white hover:bg-[#F2F6F9] dark:hover:bg-white/[0.06] active:scale-95 transition-colors duration-150"
              title="Thu gọn thanh bên"
              aria-label="Thu gọn thanh bên"
            >
              <span className="material-symbols-outlined text-[18px]">dock_to_left</span>
            </button>
          )}
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Đóng thanh điều hướng"
            className="md:hidden grid size-9 shrink-0 place-items-center rounded-lg text-[#425260] dark:text-slate-300 hover:bg-[#F2F6F9] dark:hover:bg-white/[0.06]"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Expand toggle in collapsed mode */}
        {isCollapsed && (
          <div className="hidden md:flex justify-center pt-2.5 pb-1">
            <button
              type="button"
              onClick={toggleSidebar}
              className="size-9 rounded-lg border border-[#DBE6EB] dark:border-white/10 text-[#64748B] hover:text-[#0B213F] dark:hover:text-white hover:bg-[#F2F6F9] dark:hover:bg-white/[0.06] active:scale-95 flex items-center justify-center transition-colors duration-150"
              title="Mở rộng thanh bên"
              aria-label="Mở rộng thanh bên"
            >
              <span className="material-symbols-outlined text-[18px]">dock_to_right</span>
            </button>
          </div>
        )}

        {/* Role-scoped Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-3 hide-scrollbar">
          {sections.map((section, sectionIdx) => {
            const hasActiveChild = section.items.some((item) => isActive(item.href))
            const sectionBadge = section.items.reduce((sum, item) => sum + getBadgeCount(item.href), 0)
            const isSectionClosed =
              !isCollapsed &&
              Boolean(section.collapsible) &&
              Boolean(collapsedSections[section.id]) &&
              !hasActiveChild

            return (
              <div key={section.id} className={sectionIdx > 0 ? 'mt-5' : ''}>
                {/* Section header */}
                {!isCollapsed ? (
                  section.collapsible ? (
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      aria-expanded={!isSectionClosed}
                      className="w-full flex items-center justify-between px-2.5 mb-1.5 text-[11.5px] font-medium text-[#77878F] dark:text-slate-500 hover:text-[#425260] dark:hover:text-slate-300 transition-colors duration-150"
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{section.title}</span>
                        {isSectionClosed && sectionBadge > 0 && (
                          <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0 text-[10px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                            {sectionBadge}
                          </span>
                        )}
                      </span>
                      <span
                        className={`material-symbols-outlined text-[16px] transition-transform duration-150 ${
                          isSectionClosed ? '-rotate-90' : ''
                        }`}
                        aria-hidden="true"
                      >
                        expand_more
                      </span>
                    </button>
                  ) : (
                    <div className="px-2.5 mb-1.5 text-[11.5px] font-medium text-[#77878F] dark:text-slate-500">
                      {section.title}
                    </div>
                  )
                ) : (
                  sectionIdx > 0 && <div className="mx-auto my-2.5 h-px w-6 bg-[#DBE6EB] dark:bg-white/10" />
                )}

                {!isSectionClosed && (
                  <div className="flex flex-col gap-0.5">
                    {section.items.map((item) => {
                      const active = isActive(item.href)
                      const badge = getBadgeCount(item.href)
                      return (
                        <Link
                          key={item.href || item.label}
                          href={item.href || '/dashboard'}
                          title={isCollapsed ? item.label : undefined}
                          aria-label={isCollapsed ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          onClick={closeMobile}
                          className={`group relative flex min-h-10 md:min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] leading-none transition-colors duration-150 active:scale-[0.985] ${
                            isCollapsed ? 'md:justify-center md:px-0' : ''
                          } ${
                            active
                              ? 'bg-[#EAF3FD] dark:bg-[#132A47] font-semibold text-[#075992] dark:text-[#8EC5FF] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-[#0872b6] dark:before:bg-[#60A5FA]'
                              : 'font-medium text-[#425260] dark:text-slate-300/85 hover:bg-[#F2F6F9] dark:hover:bg-white/[0.06] hover:text-[#0B213F] dark:hover:text-white'
                          }`}
                        >
                          <span
                            className={`material-symbols-outlined text-[18px] w-5 shrink-0 text-center transition-colors duration-150 ${
                              active
                                ? 'text-[#0872b6] dark:text-[#7DB1F5]'
                                : 'text-[#64748B] dark:text-slate-400 group-hover:text-[#0B213F] dark:group-hover:text-white'
                            }`}
                            style={active ? { fontVariationSettings: "'FILL' 1, 'wght' 500" } : undefined}
                            aria-hidden="true"
                          >
                            {item.icon}
                          </span>
                          <span className={`truncate flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
                            {item.label}
                          </span>
                          {!isCollapsed && badge > 0 && (
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                active
                                  ? 'bg-[#0872b6] text-white dark:bg-[#60A5FA] dark:text-[#0B111A]'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              }`}
                            >
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Bottom Dock: Storefront Switch + Compact User Card */}
        <div className="shrink-0 border-t border-[#DBE6EB] dark:border-white/10 p-3 space-y-2 bg-white dark:bg-[#0E1520]">
          <SurfaceLink
            surface="storefront"
            href="/academy"
            title={isCollapsed ? 'Về trang khóa học' : undefined}
            aria-label={isCollapsed ? 'Về trang khóa học' : undefined}
            onClick={closeMobile}
            className={`flex h-9 items-center gap-2.5 rounded-lg border border-[#E2ECF1] dark:border-white/10 bg-[#F7FAFC] dark:bg-white/[0.03] px-2.5 text-[13px] font-medium text-[#075992] dark:text-[#8EC5FF] hover:bg-[#EAF3FD] dark:hover:bg-[#132A47]/80 transition-colors duration-150 active:scale-[0.985] ${
              isCollapsed ? 'md:mx-auto md:size-9 md:justify-center md:px-0' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[18px] w-5 shrink-0 text-center" aria-hidden="true">
              storefront
            </span>
            <span className={`truncate flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>Trang khóa học</span>
            {!isCollapsed && (
              <span className="material-symbols-outlined text-[15px] opacity-70" aria-hidden="true">
                north_east
              </span>
            )}
          </SurfaceLink>

          {isCollapsed ? (
            <div className="hidden md:flex flex-col items-center gap-1.5 pt-0.5">
              <Link
                href={ROUTES.profile}
                title={`${user?.name || 'Hồ sơ cá nhân'} · ${roleMeta.label}`}
                aria-label="Hồ sơ cá nhân"
                className={`size-9 rounded-lg border flex items-center justify-center text-xs font-bold transition-colors ${avatarTone}`}
              >
                {initials}
              </Link>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="size-8 rounded-lg flex items-center justify-center text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </div>
          ) : (
            <div
              className={`flex items-center gap-2 rounded-xl border p-1.5 transition-colors ${
                profileActive
                  ? 'border-[#B8D7F4] bg-[#EAF3FD]/60 dark:border-[#244975] dark:bg-[#132A47]/60'
                  : 'border-[#E6EEF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03]'
              }`}
            >
              <Link
                href={ROUTES.profile}
                onClick={closeMobile}
                className="flex flex-1 items-center gap-2.5 min-w-0 rounded-lg p-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
                title="Mở hồ sơ cá nhân"
              >
                <div
                  className={`size-8 shrink-0 rounded-lg border flex items-center justify-center text-xs font-bold ${avatarTone}`}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold text-[#0B213F] dark:text-white leading-tight">
                    {user?.name || 'Thành viên'}
                  </div>
                  <div className="truncate text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-tight">
                    {roleMeta.label}
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="size-8 shrink-0 rounded-lg flex items-center justify-center text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 active:scale-95 transition-colors duration-150"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </div>
          )}
        </div>
      </nav>
    </>
  )
}
