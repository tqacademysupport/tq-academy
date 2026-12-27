'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { fetchPublicSettings } from '@/lib/clientCache'
import {
  ROUTES,
  getAcademicRoleMeta,
  getPortalMeta,
  type PortalSection,
} from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import TqBrandLogo from '@/components/layout/TqBrandLogo'
import DuotoneIcon from '@/components/ui/DuotoneIcon'

function getInitials(name?: string | null, email?: string | null) {
  const cleaned = (name || email || 'TQ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
  const parts = (cleaned || 'TQ').split(/\s+/).filter(Boolean)
  return parts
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
  const [adminBadges, setAdminBadges] = useState<{ schedules: number; competency: number; operations: number }>({
    schedules: 0,
    competency: 0,
    operations: 0,
  })
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    admin_academic: true,
    admin_ops: true,
    inst_class: true,
    inst_material: true,
    stu_support: true,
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
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined
    Promise.all([
      fetch('/api/admin/stats', { credentials: 'include', headers, cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/admin/grading-queue', { credentials: 'include', headers, cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ]).then(([stats, queue]) => {
      const waiting = Number(stats?.waitingClassCount || 0)
      const conflicts = Number(stats?.openScheduleConflictsCount || 0)
      const needsReview = Number(stats?.needsReviewOrdersCount || 0)
      const pendingGrading =
        Number(queue?.summary?.pendingManualCount || 0) +
        Number(queue?.summary?.openAppealsCount || 0) +
        Number(queue?.summary?.pendingAssignmentCount || 0)
      setAdminBadges({
        schedules: waiting + conflicts,
        competency: pendingGrading,
        operations: needsReview,
      })
    })
  }, [roleMeta.key, pathname])

  useEffect(() => {
    if (!isMobileOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobile()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isMobileOpen, closeMobile])

  const isActive = (href?: string) => {
    if (!href || href === '#') return false
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const portal = getPortalMeta(roleMeta.key)
  const sections: PortalSection[] = useMemo(
    () =>
      portal.sections.map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          if (item.href === ROUTES.admin_referrals || item.href === ROUTES.affiliate) return affiliateEnabled
          return true
        }),
      })),
    [portal, affiliateEnabled]
  )

  const getBadgeCount = (href?: string): number => {
    if (roleMeta.key !== 'ADMIN') return 0
    if (href === ROUTES.admin_schedules) return adminBadges.schedules
    if (href === ROUTES.competency) return adminBadges.competency
    if (href === ROUTES.admin_operations) return adminBadges.operations
    return 0
  }

  const toggleSection = (sectionId: string) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }))
  }

  const initials = getInitials(user?.name, user?.email)
  const avatarTone =
    roleMeta.key === 'ADMIN'
      ? 'bg-[#EAF4EE] text-[#106C3B] border-[#B9DDC7] dark:bg-[#153B2C] dark:text-[#83D6A4] dark:border-[#2B5B43]'
      : roleMeta.key === 'INSTRUCTOR'
      ? 'bg-[#E9F7F3] text-[#0E7A5F] border-[#BCE6D9] dark:bg-[#0E2F27] dark:text-[#6EE7B7] dark:border-[#1E594A]'
      : 'bg-[#EAF4EE] text-[#106C3B] border-[#B9DDC7] dark:bg-[#10283F] dark:text-[#83D6A4] dark:border-[#2B5B43]'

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
        className={`flex flex-col h-[100dvh] bg-[#F7F9FC] dark:bg-[#0C131E] fixed left-0 top-0 border-r border-[#E4EAF2] dark:border-white/10 z-50 motion-safe:transition-[transform,width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${sidebarWidth} ${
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
              <DuotoneIcon name="dock_to_left" size={18} />
            </button>
          )}
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Đóng thanh điều hướng"
            className="md:hidden grid size-9 shrink-0 place-items-center rounded-full text-[#425260] dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08]"
          >
            <DuotoneIcon name="close" size={20} />
          </button>
        </div>

        {/* Expand toggle in collapsed mode */}
        {isCollapsed && (
          <div className="hidden md:flex justify-center pt-1 pb-2">
            <button
              type="button"
              onClick={toggleSidebar}
              className="size-9 rounded-xl bg-white dark:bg-white/[0.05] border border-[#E4EAF2] dark:border-white/10 text-[#64748B] hover:text-[#106C3B] dark:hover:text-white shadow-sm active:scale-95 flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#106C3B]"
              title="Mở rộng thanh bên"
              aria-label="Mở rộng thanh bên"
            >
              <DuotoneIcon name="dock_to_right" size={18} />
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
              <div id={`nav-${section.id}`} tabIndex={-1} key={section.id} className={sectionIdx > 0 ? 'mt-5' : ''}>
                {/* Section header */}
                {!isCollapsed ? (
                  section.collapsible ? (
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      aria-expanded={!isSectionClosed}
                      className="w-full flex items-center justify-between px-3 mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#7A899D] dark:text-slate-500 hover:text-[#475569] dark:hover:text-slate-300 transition-colors duration-150"
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{section.title}</span>
                        {isSectionClosed && sectionBadge > 0 && (
                          <span className="rounded-full bg-[#FFF0E7] dark:bg-[#F05A28]/20 px-1.5 py-0 text-[10px] font-bold text-[#C2410C] dark:text-[#FF9C73] tabular-nums">
                            {sectionBadge}
                          </span>
                        )}
                      </span>
                      <span
                        className={`grid place-items-center transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${
                          isSectionClosed ? '-rotate-90' : ''
                        }`}
                        aria-hidden="true"
                      >
                        <DuotoneIcon name="expand_more" size={16} />
                      </span>
                    </button>
                  ) : (
                    <div className="px-3 mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#7A899D] dark:text-slate-500">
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
                          aria-label={isCollapsed ? (badge > 0 ? `${item.label}, ${badge} việc cần xử lý` : item.label) : undefined}
                          aria-current={active ? 'page' : undefined}
                          onClick={closeMobile}
                          className={`group relative flex min-h-10 md:min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-[13px] leading-none transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#106C3B] ${
                            isCollapsed ? 'md:justify-center md:px-0' : ''
                          } ${
                            active
                              ? 'bg-white dark:bg-[#173729] font-semibold text-[#106C3B] dark:text-[#83D6A4] border border-[#DCE4DF] dark:border-[#2B5B43] shadow-[0_1px_2px_rgba(24,32,51,0.04)]'
                              : 'border border-transparent font-medium text-[#475569] dark:text-slate-300/85 hover:bg-white/85 dark:hover:bg-white/[0.05] hover:text-[#182033] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full"
                              style={{ backgroundColor: portal.accent }}
                            />
                          )}
                          <span
                            className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors duration-150 ${
                              active
                                ? 'bg-[#EAF4EE] dark:bg-[#1B4933] text-[#106C3B] dark:text-[#83D6A4]'
                                : 'text-[#74859A] dark:text-slate-400 group-hover:text-[#106C3B] dark:group-hover:text-white'
                            }`}
                            aria-hidden="true"
                          >
                            <DuotoneIcon name={item.icon} size={19} active={active} />
                          </span>
                          <span className={`truncate flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
                            {item.label}
                          </span>
                          {isCollapsed && badge > 0 && (
                            <span
                              aria-hidden="true"
                              className="hidden md:block absolute right-1.5 top-1.5 size-2 rounded-full bg-[#F05A28]"
                            />
                          )}
                          {!isCollapsed && badge > 0 && (
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                                active
                                  ? 'bg-[#106C3B] text-white dark:bg-[#60A5FA] dark:text-[#0B111A]'
                                  : 'bg-[#FFF0E7] text-[#C2410C] border border-[#F05A28]/30 dark:bg-[#F05A28]/20 dark:text-[#FF9C73] dark:border-[#F05A28]/35'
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
                <DuotoneIcon name="logout" size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                href={ROUTES.profile}
                onClick={closeMobile}
                className={`flex flex-1 items-center gap-2.5 min-w-0 rounded-xl border p-2 transition-colors duration-150 active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#106C3B] ${
                  profileActive
                    ? 'border-[#B9DDC7] bg-white dark:border-[#2B5B43] dark:bg-[#153B2C]'
                    : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-white/[0.04] hover:border-[#B9DDC7]'
                }`}
                title="Mở hồ sơ cá nhân"
              >
                <div
                  className={`size-9 shrink-0 rounded-lg border flex items-center justify-center text-xs font-bold ${avatarTone}`}
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-semibold text-[#182033] dark:text-white leading-tight">
                    {user?.name || 'Thành viên'}
                  </div>
                  <div className="truncate text-[11px] text-[#5F6B7E] dark:text-slate-400 mt-0.5 leading-tight">
                    {roleMeta.label}
                  </div>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeMobile()
                  logout()
                }}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-white/[0.04] text-[#5F6B7E] dark:text-slate-300 hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#106C3B]"
              >
                <DuotoneIcon name="logout" size={17} />
              </button>
            </div>
          )}
        </div>
      </nav>
    </>
  )
}
