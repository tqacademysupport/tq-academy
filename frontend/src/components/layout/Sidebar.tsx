'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { fetchPublicSettings } from '@/lib/clientCache'
import SurfaceLink from '@/components/SurfaceLink'
import {
  MENU_STUDENT_STUDY,
  MENU_STUDENT_ACADEMIC,
  MENU_INSTRUCTOR_TEACH,
  MENU_INSTRUCTOR_CAMPUS,
  MENU_ADMIN_ACADEMIC,
  MENU_ADMIN_OPERATIONS,
  SIDEBAR_FOOTER_ITEMS,
  ROUTES,
  NavItem,
  getAcademicRoleMeta,
} from '@/lib/constants'
import { useRole } from '@/context/RoleContext'

interface SidebarSection {
  title: string
  items: NavItem[]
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
  const isStudentSchedule = roleMeta.key === 'STUDENT' && pathname === ROUTES.schedule
  const [affiliateEnabled, setAffiliateEnabled] = useState(false)

  // Trang giới thiệu tự chuyển về tổng quan khi tính năng tắt, nên chỉ hiện liên kết khi đang bật.
  useEffect(() => {
    if (roleMeta.key !== 'STUDENT') return
    fetchPublicSettings()
      .then(settings => setAffiliateEnabled(settings?.affiliate_enabled === 'true'))
      .catch(() => {})
  }, [roleMeta.key])

  const isActive = (href?: string) => {
    if (!href || href === '#') return false
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const sections: SidebarSection[] =
    roleMeta.key === 'ADMIN'
      ? [
          { title: 'Quản trị đào tạo', items: MENU_ADMIN_ACADEMIC },
          { title: 'Vận hành và học vụ', items: MENU_ADMIN_OPERATIONS },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          { title: 'Giảng dạy', items: MENU_INSTRUCTOR_TEACH },
          { title: 'Đào tạo và học vụ', items: MENU_INSTRUCTOR_CAMPUS },
        ]
      : [
          { title: 'Học tập', items: MENU_STUDENT_STUDY },
          { title: 'Học vụ', items: MENU_STUDENT_ACADEMIC.filter(item => affiliateEnabled || item.href !== ROUTES.affiliate) },
        ]

  const sidebarWidth = isCollapsed ? 'w-64 md:w-[80px]' : 'w-64'

  return (
    <>
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/45 z-40"
          onClick={closeMobile}
        />
      )}

      <nav
        id="dashboard-navigation"
        aria-label="Điều hướng cổng đào tạo"
        onKeyDown={event => { if (event.key === 'Escape' && isMobileOpen) closeMobile() }}
        className={`flex flex-col h-[100dvh] py-4 gap-2 bg-surface fixed left-0 border-r border-outline-variant z-50 motion-safe:transition-transform duration-200 ease-in-out ${sidebarWidth} ${
          isMobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full md:visible md:translate-x-0'
        }`}
      >
        {/* Brand + Collapse button */}
        <div className={`px-4 mb-2 flex items-center justify-between ${isCollapsed ? 'md:justify-center' : ''}`}>
          <Link href="/dashboard" className="flex items-center gap-1.5" aria-label="TQ Academy LMS, tổng quan học tập">
            {isCollapsed && (
              <div className="hidden size-9 items-center justify-center rounded-md border border-outline-variant bg-primary-container text-sm font-semibold text-on-primary-container md:flex">
                TQ
              </div>
            )}
            <span className={`text-xl font-extrabold tracking-tight ${isCollapsed ? 'md:hidden' : ''}`}>
              <span className="text-[#f05a28]">TQ</span>{' '}
              <span className="text-[#0872b6] dark:text-[#7DB1F5]">Academy</span>
            </span>
            {!isCollapsed && (
              <span className="rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#0872b6] dark:text-[#7DB1F5]">
                LMS
              </span>
            )}
          </Link>

          {!isCollapsed && (
            <button
              onClick={toggleSidebar}
              className="hidden md:flex w-8 h-8 rounded-lg items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors"
              title="Thu gọn thanh bên"
            >
              <span className="material-symbols-outlined text-[18px]">dock_to_left</span>
            </button>
          )}
          <button type="button" onClick={closeMobile} aria-label="Đóng thanh điều hướng" className="md:hidden grid size-10 shrink-0 place-items-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>

        {/* Role Identity Card */}
          <div className={`mx-3 mb-2 border-y border-outline-variant px-3 py-3 ${isCollapsed ? 'md:hidden' : ''}`}>
            <div className="truncate text-sm font-semibold text-on-surface">
              {user?.name || 'Thành viên'}
            </div>
            <div className="mt-1 truncate text-xs text-on-surface-variant">{roleMeta.label}</div>
          </div>
        {isCollapsed && (
          <div className="mb-2 hidden justify-center md:flex">
            <button
              onClick={toggleSidebar}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center ${roleMeta.badgeClass}`}
              title={`${roleMeta.label} — Mở rộng thanh bên`}
            >
              <span className="material-symbols-outlined text-[18px]">{roleMeta.icon}</span>
            </button>
          </div>
        )}

        {/* Role-scoped Navigation */}
        <div className="flex-1 overflow-y-auto px-2 flex flex-col gap-1 hide-scrollbar">
          {sections.map((section, sectionIdx) => (
            <div key={section.title} className={sectionIdx > 0 ? 'mt-5' : 'mt-1'}>
                <div className={`mb-2 px-3 ${isCollapsed ? 'md:hidden' : ''}`}>
                  <span className="text-xs font-medium text-on-surface-variant">
                    {section.title}
                  </span>
                </div>
              <div className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const active = isActive(item.href)
                  return (
                    <Link
                      key={item.label}
                      href={item.href || '/dashboard'}
                      title={isCollapsed ? item.label : undefined}
                      aria-label={isCollapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      onClick={closeMobile}
                      className={`grid min-h-10 grid-cols-[20px_minmax(0,1fr)] items-center gap-3 rounded-lg px-3.5 py-2 text-left text-[13.5px] transition-colors md:min-h-9 ${isCollapsed ? 'md:grid-cols-1 md:justify-items-center' : ''} ${active
                        ? isStudentSchedule
                          ? 'bg-[#E8F4EC] font-bold text-[#146B34] dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-[#EAF3FD] dark:bg-[#143560] font-bold text-[#3385F0] dark:text-[#7DB1F5]'
                        : 'font-medium text-[#4D595E] dark:text-slate-400 hover:bg-[#EBF2F5] dark:hover:bg-[#172130] hover:text-[#1B2124] dark:hover:text-white'}`}
                    >
                      <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                        <span
                          className="material-symbols-outlined text-[20px]"
                          style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          {item.icon}
                        </span>
                      </div>
                        <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
                          {item.label}
                        </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Aurora Bottom Mascot Academy Support Card */}
        {!isCollapsed && !isStudentSchedule && (
          <div data-promo className="mx-3 mt-2 mb-1 rounded-2xl border border-[#BBE4D5] dark:border-emerald-800/40 bg-[#E6F5F0]/65 dark:bg-emerald-950/30 p-3.5 text-center space-y-2 hidden md:block">
            <p className="text-xs font-bold text-[#1B2124] dark:text-white">Lịch học &amp; Học liệu</p>
            <img
              src="/images/aurora/5.webp"
              alt=""
              className="mx-auto h-14 w-auto object-contain"
            />
            <p className="text-[11px] text-[#4D595E] dark:text-slate-300 leading-snug">
              Nhắc ca học tự động qua Gmail &amp; lưu trữ video 24/7
            </p>
            <Link
              href="/dashboard/documents"
              className="block w-full rounded-lg bg-[#1B2124] hover:bg-[#262D30] py-1.5 text-xs font-bold text-white no-underline transition-colors"
              style={{ color: '#FFFFFF' }}
            >
              Mở Kho Tài Liệu
            </Link>
          </div>
        )}

        {/* Footer Items */}
        <div className="mt-auto px-2 pt-3 pb-2 border-t border-outline-variant/30 flex flex-col gap-1">
          <SurfaceLink
            surface="storefront"
            href="/academy"
            title={isCollapsed ? 'Khám phá khóa học mới' : undefined}
            onClick={closeMobile}
            className={`grid min-h-10 grid-cols-[22px_minmax(0,1fr)] items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#0872b6] dark:text-[#7DB1F5] transition-colors hover:bg-[#EAF3FD]/70 dark:hover:bg-[#143560]/50 ${isCollapsed ? 'md:grid-cols-1 md:justify-items-center' : ''}`}
          >
            <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">storefront</span>
            </div>
            <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>Khám phá khóa học ↗</span>
          </SurfaceLink>
          {SIDEBAR_FOOTER_ITEMS.map((item) => {
            if (item.icon === 'logout') {
              return (
                <button
                  key={item.label}
                  onClick={logout}
                  title={isCollapsed ? item.label : undefined}
                  className={`grid min-h-10 w-full grid-cols-[22px_minmax(0,1fr)] items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-error transition-colors hover:bg-error-container/35 ${isCollapsed ? 'md:grid-cols-1 md:justify-items-center' : ''}`}
                >
                  <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  </div>
                  <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
                </button>
              )
            }

            const active = isActive(item.href)
            return (
              <Link
                key={item.label}
                href={item.href!}
                title={isCollapsed ? item.label : undefined}
                onClick={closeMobile}
                className={`grid min-h-10 grid-cols-[22px_minmax(0,1fr)] items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'text-on-surface bg-surface-variant/60'
                    : 'text-on-surface-variant hover:bg-surface-variant/50 hover:text-on-surface'
                } ${isCollapsed ? 'md:grid-cols-1 md:justify-items-center' : ''}`}
              >
                <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                </div>
                <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
