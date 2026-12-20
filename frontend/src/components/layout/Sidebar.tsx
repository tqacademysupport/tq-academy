'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { fetchAdminStats, fetchPublicSettings } from '@/lib/clientCache'
import {
  ROUTES,
  type NavItem,
  getAcademicRoleMeta,
} from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import TqBrandLogo from '@/components/layout/TqBrandLogo'

interface SidebarSection {
  id: string
  title: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  items: NavItem[]
}

const ADMIN_CORE_ITEMS: NavItem[] = [
  { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
  { label: 'Lịch & Lớp học', href: ROUTES.admin_schedules, icon: 'calendar_month' },
  { label: 'Duyệt đơn vắng', href: ROUTES.attendance, icon: 'task_alt' },
  { label: 'Học viên & GV', href: ROUTES.users, icon: 'groups' },
]

const ADMIN_ACADEMIC_ITEMS: NavItem[] = [
  { label: 'Khóa học & Giáo trình', href: ROUTES.admin_courses, icon: 'menu_book' },
  { label: 'Chấm bài & Điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Chứng nhận', href: ROUTES.admin_certificates, icon: 'workspace_premium' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
  { label: 'Tài liệu', href: ROUTES.dashboard_documents, icon: 'folder_open' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'forum' },
  { label: 'Lịch dạy toàn trường', href: ROUTES.instructor_schedule, icon: 'event_note' },
]

const ADMIN_OPS_ITEMS: NavItem[] = [
  { label: 'Đơn hàng & Doanh thu', href: ROUTES.admin_operations, icon: 'monitoring' },
  { label: 'Mã ưu đãi', href: ROUTES.admin_vouchers, icon: 'confirmation_number' },
  { label: 'Hoa hồng giới thiệu', href: ROUTES.admin_referrals, icon: 'handshake' },
  { label: 'Bài viết', href: ROUTES.admin_blog, icon: 'article' },
  { label: 'Hỗ trợ học vụ', href: ROUTES.admin_supports, icon: 'support_agent' },
  { label: 'Live Chat tư vấn', href: ROUTES.admin_live_chat, icon: 'chat_bubble' },
  { label: 'Cài đặt trường', href: ROUTES.admin_settings, icon: 'tune' },
]

const INSTRUCTOR_PRIMARY_ITEMS: NavItem[] = [
  { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
  { label: 'Lịch dạy hôm nay', href: ROUTES.instructor_schedule, icon: 'event_note' },
  { label: 'Chấm bài & Điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'forum' },
]

const INSTRUCTOR_CLASS_ITEMS: NavItem[] = [
  { label: 'Quản lý ca học', href: ROUTES.admin_schedules, icon: 'calendar_month' },
  { label: 'Duyệt đơn vắng', href: ROUTES.attendance, icon: 'task_alt' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
  { label: 'Tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'folder_open' },
  { label: 'Giáo trình & Khóa học', href: ROUTES.admin_courses, icon: 'menu_book' },
  { label: 'Thông báo học vụ', href: ROUTES.notifications, icon: 'campaign' },
  { label: 'Bài viết', href: ROUTES.blog, icon: 'article' },
]

const STUDENT_CORE_ITEMS: NavItem[] = [
  { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
  { label: 'Lịch học của tôi', href: ROUTES.schedule, icon: 'calendar_month' },
  { label: 'Lớp học của tôi', href: ROUTES.my_courses, icon: 'local_library' },
  { label: 'Bài tập', href: ROUTES.assignments, icon: 'assignment' },
  { label: 'Thi thử & Kiểm tra', href: ROUTES.exams, icon: 'quiz' },
  { label: 'Bảng điểm', href: ROUTES.grades, icon: 'grading' },
]

const STUDENT_RESOURCES_ITEMS: NavItem[] = [
  { label: 'Chứng nhận', href: ROUTES.certificates, icon: 'workspace_premium' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
  { label: 'Tài liệu học tập', href: ROUTES.dashboard_documents, icon: 'folder_open' },
  { label: 'Xin vắng mặt', href: ROUTES.attendance, icon: 'event_busy' },
]

const STUDENT_SUPPORT_ITEMS: NavItem[] = [
  { label: 'Hỏi đáp học tập', href: ROUTES.questions, icon: 'forum' },
  { label: 'Đơn hàng của tôi', href: ROUTES.orders, icon: 'receipt_long' },
  { label: 'Thông báo & Hỗ trợ', href: ROUTES.notifications, icon: 'campaign' },
  { label: 'Bài viết', href: ROUTES.blog, icon: 'article' },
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
        { id: 'inst_class', title: 'Lớp & Học liệu', collapsible: true, items: INSTRUCTOR_CLASS_ITEMS },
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
        className={`flex flex-col h-[100dvh] bg-[#F7F9FC] dark:bg-[#0C131E] fixed left-0 top-0 border-r border-[#E6EEF5] dark:border-white/10 z-50 motion-safe:transition-[transform,width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${sidebarWidth} ${
          isMobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible md:translate-x-0'
        }`}
      >
        {/* Header aligned with DashboardNav (h-16) */}
        <div
          className={`h-16 shrink-0 px-4 flex items-center justify-between gap-2 ${
            isCollapsed ? 'md:px-0 md:justify-center' : ''
          }`}
        >
          <Link
            href="/dashboard"
            onClick={closeMobile}
            className="flex items-center gap-2 min-w-0"
            aria-label="TQ Academy LMS, tổng quan học tập"
          >
            <TqBrandLogo
              variant="auto"
              size="sm"
              badge="LMS"
              compact={isCollapsed}
            />
          </Link>

          {!isCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex size-8 shrink-0 rounded-full items-center justify-center text-[#78889A] hover:text-[#0B213F] dark:hover:text-white hover:bg-white dark:hover:bg-white/[0.08] active:scale-95 transition-colors duration-150"
              title="Thu gọn thanh bên"
              aria-label="Thu gọn thanh bên"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
              >
                dock_to_left
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Đóng thanh điều hướng"
            className="md:hidden grid size-9 shrink-0 place-items-center rounded-full text-[#425260] dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08]"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Expand toggle in collapsed mode */}
        {isCollapsed && (
          <div className="hidden md:flex justify-center pt-1 pb-2">
            <button
              type="button"
              onClick={toggleSidebar}
              className="size-9 rounded-xl bg-white dark:bg-white/[0.05] border border-[#E6EEF5] dark:border-white/10 text-[#64748B] hover:text-[#0B213F] dark:hover:text-white shadow-2xs active:scale-95 flex items-center justify-center transition-colors duration-150"
              title="Mở rộng thanh bên"
              aria-label="Mở rộng thanh bên"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
              >
                dock_to_right
              </span>
            </button>
          </div>
        )}

        {/* Role-scoped Navigation */}
        <div className="relative flex-1 min-h-0 flex flex-col">
        <div className="flex-1 overflow-y-auto px-3 pt-3.5 pb-8 hide-scrollbar">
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
                      className="w-full flex items-center justify-between px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-[#8392A5] dark:text-slate-500 hover:text-[#475569] dark:hover:text-slate-300 transition-colors duration-150"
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
                        style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                        aria-hidden="true"
                      >
                        expand_more
                      </span>
                    </button>
                  ) : (
                    <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-[#8392A5] dark:text-slate-500">
                      {section.title}
                    </div>
                  )
                ) : (
                  sectionIdx > 0 && <div className="mx-auto my-2.5 h-px w-6 bg-[#E2EAF2] dark:bg-white/10" />
                )}

                {!isSectionClosed && (
                  <div className="flex flex-col gap-1">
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
                          className={`group relative flex min-h-10 md:min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] leading-none transition-all duration-150 active:scale-[0.985] ${
                            isCollapsed ? 'md:justify-center md:px-0' : ''
                          } ${
                            active
                              ? 'bg-white dark:bg-[#152236] font-semibold text-[#0A54C2] dark:text-[#8EC5FF] shadow-[0_2px_8px_-2px_rgba(15,35,80,0.08),0_0_0_1px_rgba(10,84,194,0.10)] dark:shadow-[0_0_0_1px_rgba(142,197,255,0.16)]'
                              : 'font-medium text-[#475569] dark:text-slate-300/85 hover:bg-white/75 dark:hover:bg-white/[0.06] hover:text-[#0F2350] dark:hover:text-white'
                          }`}
                        >
                          <span
                            className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors duration-150 ${
                              active
                                ? 'bg-[#EAF3FD] dark:bg-[#1C3860] text-[#0A54C2] dark:text-[#8EC5FF]'
                                : 'text-[#74859A] dark:text-slate-400 group-hover:text-[#0A54C2] dark:group-hover:text-white'
                            }`}
                            aria-hidden="true"
                          >
                            <span
                              className="material-symbols-outlined text-[18px]"
                              style={
                                active
                                  ? { fontVariationSettings: "'FILL' 1, 'wght' 400" }
                                  : { fontVariationSettings: "'FILL' 0, 'wght' 300" }
                              }
                            >
                              {item.icon}
                            </span>
                          </span>
                          <span className={`truncate flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
                            {item.label}
                          </span>
                          {!isCollapsed && badge > 0 && (
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                active
                                  ? 'bg-[#0A54C2] text-white dark:bg-[#60A5FA] dark:text-[#0B111A]'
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[#F7F9FC] dark:from-[#0C131E] to-transparent"
        />
        </div>

        {/* Bottom Dock: Soft Elevated User Card */}
        <div className="shrink-0 px-3 pb-3 pt-1">
          {isCollapsed ? (
            <div className="hidden md:flex flex-col items-center gap-1.5">
              <Link
                href={ROUTES.profile}
                title={`${user?.name || 'Hồ sơ cá nhân'} · ${roleMeta.label}`}
                aria-label="Hồ sơ cá nhân"
                className={`size-9 rounded-xl border flex items-center justify-center text-xs font-bold transition-colors ${avatarTone}`}
              >
                {initials}
              </Link>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="size-8 rounded-xl flex items-center justify-center text-[#64748B] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                >
                  logout
                </span>
              </button>
            </div>
          ) : (
            <Link
              href={ROUTES.profile}
              onClick={closeMobile}
              className={`flex items-center gap-2.5 min-w-0 rounded-2xl border p-2.5 transition-all duration-150 ${
                profileActive
                  ? 'border-[#B8D7F4] bg-white dark:border-[#244975] dark:bg-[#132A47] shadow-xs'
                  : 'border-[#E6EEF5] dark:border-white/10 bg-white dark:bg-white/[0.04] hover:border-[#CFE0F5] hover:shadow-[0_4px_12px_-6px_rgba(15,35,80,0.12)]'
              }`}
              title="Mở hồ sơ cá nhân"
            >
              <div
                className={`size-9 shrink-0 rounded-xl border flex items-center justify-center text-xs font-bold ${avatarTone}`}
              >
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-[#0F2350] dark:text-white leading-tight">
                  {user?.name || 'Thành viên'}
                </div>
                <div className="truncate text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-tight">
                  {roleMeta.label}
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[17px] text-[#94A3B8] shrink-0"
                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                aria-hidden="true"
              >
                chevron_right
              </span>
            </Link>
          )}
        </div>
      </nav>
    </>
  )
}
