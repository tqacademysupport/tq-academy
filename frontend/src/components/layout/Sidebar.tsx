'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  MENU_STUDENT_STUDY,
  MENU_STUDENT_ACADEMIC,
  MENU_INSTRUCTOR_TEACH,
  MENU_INSTRUCTOR_CAMPUS,
  MENU_ADMIN_ACADEMIC,
  MENU_ADMIN_TEACHING,
  MENU_ADMIN_OPERATIONS,
  ROUTES,
  NavItem,
  getAcademicRoleMeta,
} from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { invalidateClientCache } from '@/lib/clientCache'

interface SidebarSection {
  id: string
  title: string
  items: NavItem[]
  collapsible?: boolean
  defaultOpen?: boolean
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

  const isActive = (href?: string) => {
    if (!href || href === '#') return false
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const sections: SidebarSection[] =
    roleMeta.key === 'ADMIN'
      ? [
          { id: 'admin-core', title: 'Quản trị chính', items: MENU_ADMIN_ACADEMIC },
          {
            id: 'admin-teach',
            title: 'Giảng dạy & Học vụ',
            items: MENU_ADMIN_TEACHING,
            collapsible: true,
            defaultOpen: true,
          },
          {
            id: 'admin-ops',
            title: 'Kinh doanh & Hệ thống',
            items: MENU_ADMIN_OPERATIONS,
            collapsible: true,
            defaultOpen: false,
          },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          { id: 'inst-teach', title: 'Giảng dạy', items: MENU_INSTRUCTOR_TEACH },
          { id: 'inst-campus', title: 'Học viện', items: MENU_INSTRUCTOR_CAMPUS },
        ]
      : [
          { id: 'stu-study', title: 'Học tập', items: MENU_STUDENT_STUDY },
          { id: 'stu-more', title: 'Học vụ & Tài khoản', items: MENU_STUDENT_ACADEMIC },
        ]

  const [openMap, setOpenMap] = useState<Record<string, boolean>>({
    'admin-teach': true,
    'admin-ops': false,
  })

  const isSectionOpen = (sec: SidebarSection) => {
    if (!sec.collapsible || isCollapsed) return true
    if (sec.items.some((i) => isActive(i.href))) return true
    return openMap[sec.id] ?? sec.defaultOpen ?? true
  }

  const initials = (user?.name || user?.email || 'TQ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const widthClass = isCollapsed ? 'w-64 lg:w-[72px]' : 'w-64 lg:w-[252px]'

  return (
    <>
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={closeMobile}
        />
      )}

      <aside
        id="dashboard-navigation"
        aria-label="Điều hướng cổng đào tạo"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && isMobileOpen) closeMobile()
        }}
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] flex-col border-r border-outline-variant bg-surface transition-[width,transform] duration-200 lg:static lg:z-auto lg:h-full lg:shrink-0 ${widthClass} ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Brand Row */}
        <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-outline-variant/80 px-4">
          <Link
            href="/"
            className={`flex items-center gap-2.5 min-w-0 ${isCollapsed ? 'lg:mx-auto' : ''}`}
            aria-label="TQ Academy — Về trang chủ"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px_10px_10px_3px] bg-[#086fb5] text-xs font-extrabold tracking-tight !text-white shadow-sm">
              TQ
            </div>
            <div className={`min-w-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div className="truncate text-[15px] font-extrabold tracking-tight leading-none">
                <span className="text-[#f05a28]">TQ</span>{' '}
                <span className="text-[#086fb5] dark:text-[#7dc1ff]">Academy</span>
              </div>
              <div className="mt-1 truncate text-[10.5px] font-medium text-on-surface-variant">
                {roleMeta.key === 'ADMIN'
                  ? 'Cổng Quản trị'
                  : roleMeta.key === 'INSTRUCTOR'
                  ? 'Cổng Giảng viên'
                  : 'Cổng Học viên'}
              </div>
            </div>
          </Link>

          {!isCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              title="Thu gọn menu"
              aria-label="Thu gọn menu"
            >
              <span className="material-symbols-outlined text-[18px]">left_panel_close</span>
            </button>
          )}

          <button
            type="button"
            onClick={closeMobile}
            aria-label="Đóng menu"
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Expand Button when Collapsed */}
        {isCollapsed && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={toggleSidebar}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              title="Mở rộng menu"
              aria-label="Mở rộng menu"
            >
              <span className="material-symbols-outlined text-[18px]">left_panel_open</span>
            </button>
          </div>
        )}

        {/* Navigation Sections */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3.5 space-y-4 scrollbar-hide">
          {sections.map((section, sectionIdx) => {
            const expanded = isSectionOpen(section)
            return (
              <div
                key={section.id}
                className={sectionIdx > 0 ? 'pt-3 border-t border-outline-variant/60' : ''}
              >
                {section.collapsible ? (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMap((prev) => ({ ...prev, [section.id]: !expanded }))
                    }
                    className={`mb-1.5 flex w-full items-center justify-between rounded-md px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.07em] text-on-surface-variant/85 hover:text-on-surface transition-colors ${
                      isCollapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    <span>{section.title}</span>
                    <span className="material-symbols-outlined text-[15px] opacity-75">
                      {expanded ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                ) : (
                  <div
                    className={`mb-1.5 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.07em] text-on-surface-variant/85 ${
                      isCollapsed ? 'lg:hidden' : ''
                    }`}
                  >
                    {section.title}
                  </div>
                )}

                {expanded && (
                  <ul className="space-y-0.5">
                    {section.items.map((item) => {
                      const active = isActive(item.href)
                      return (
                        <li key={item.href + item.label}>
                          <Link
                            href={item.href || '/dashboard'}
                            onClick={closeMobile}
                            title={isCollapsed ? item.label : undefined}
                            aria-current={active ? 'page' : undefined}
                            className={`relative group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all ${
                              isCollapsed ? 'lg:justify-center lg:px-0' : ''
                            } ${
                              active
                                ? 'bg-primary-container text-on-primary-container font-semibold'
                                : 'font-medium text-on-surface-variant hover:bg-surface-container/75 hover:text-on-surface'
                            }`}
                          >
                            {active && !isCollapsed && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#086fb5] dark:bg-[#3b9eff]"
                              />
                            )}
                            <span
                              className={`material-symbols-outlined text-[18px] shrink-0 transition-colors ${
                                active
                                  ? 'text-primary'
                                  : 'text-on-surface-variant/75 group-hover:text-on-surface'
                              }`}
                              style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                            >
                              {item.icon}
                            </span>
                            <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>
                              {item.label}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </nav>

        {/* Bottom User Card */}
        <div className="shrink-0 border-t border-outline-variant/80 p-3">
          <div
            className={`flex items-center gap-2.5 rounded-xl border border-outline-variant/75 bg-background/80 p-2 ${
              isCollapsed ? 'lg:justify-center lg:border-0 lg:bg-transparent lg:p-0' : ''
            }`}
          >
            <Link
              href={ROUTES.profile}
              onClick={closeMobile}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#086fb5] text-xs font-bold !text-white"
              title="Hồ sơ cá nhân"
            >
              {initials}
            </Link>

            <Link
              href={ROUTES.profile}
              onClick={closeMobile}
              className={`min-w-0 flex-1 ${isCollapsed ? 'lg:hidden' : ''}`}
            >
              <div className="truncate text-xs font-semibold text-on-surface leading-tight">
                {user?.name || 'Thành viên'}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                {user?.studentCode ? `Mã HV: ${user.studentCode}` : roleMeta.label}
              </div>
            </Link>

            <button
              type="button"
              onClick={() => {
                closeMobile()
                invalidateClientCache()
                localStorage.removeItem('tq_user')
                logout()
              }}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors ${
                isCollapsed ? 'lg:hidden' : ''
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">logout</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
