'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import {
  MENU_STUDENT_STUDY,
  MENU_STUDENT_ACADEMIC,
  MENU_INSTRUCTOR_TEACH,
  MENU_INSTRUCTOR_CAMPUS,
  MENU_ADMIN_ACADEMIC,
  MENU_ADMIN_OPERATIONS,
  SIDEBAR_FOOTER_ITEMS,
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
  const { role, user, logout, settings } = useRole()
  const roleMeta = getAcademicRoleMeta(role)

  const isActive = (href?: string) => {
    if (!href || href === '#') return false
    if (href === '/dashboard') return pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const sections: SidebarSection[] =
    roleMeta.key === 'ADMIN'
      ? [
          { title: 'QUẢN TRỊ ĐÀO TẠO', items: MENU_ADMIN_ACADEMIC },
          { title: 'VẬN HÀNH & HỌC VỤ', items: MENU_ADMIN_OPERATIONS },
        ]
      : roleMeta.key === 'INSTRUCTOR'
      ? [
          { title: 'GIẢNG DẠY', items: MENU_INSTRUCTOR_TEACH },
          { title: 'ĐÀO TẠO & HỌC VỤ', items: MENU_INSTRUCTOR_CAMPUS },
        ]
      : [
          { title: 'HỌC TẬP', items: MENU_STUDENT_STUDY },
          { title: 'HỌC PHÍ & HỌC VỤ', items: MENU_STUDENT_ACADEMIC },
        ]

  const sidebarWidth = isCollapsed ? 'w-64 md:w-[80px]' : 'w-64'

  return (
    <>
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40 transition-opacity"
          onClick={closeMobile}
        />
      )}

      <nav
        className={`flex flex-col h-screen py-5 gap-2 bg-surface fixed left-0 border-r border-outline-variant/50 z-50 transition-all duration-200 ease-in-out ${sidebarWidth} ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Brand + Collapse button */}
        <div className={`px-4 mb-3 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
          <Link href="/" className={`flex items-center group ${isCollapsed ? 'justify-center' : ''}`}>
            {isCollapsed ? (
              <div className="w-9 h-9 rounded-xl bg-[#EDF7F0] text-[#1A8742] font-extrabold text-sm flex items-center justify-center border border-[#D3EBD9]">
                TQ
              </div>
            ) : (
              <img
                src="/tq-academy-header.svg"
                alt="TQ Academy"
                className="h-7 w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded-lg"
              />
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
        </div>

        {/* Role Identity Card */}
        {!isCollapsed ? (
          <div className="mx-3 mb-2 px-3 py-3 border-y border-outline-variant/40">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${roleMeta.badgeClass}`}
              >
                <span className="material-symbols-outlined text-[14px]">{roleMeta.icon}</span>
                {roleMeta.label}
              </span>
            </div>
            <div className="text-xs font-semibold text-on-surface truncate mt-2">
              {user?.name || 'Thành viên'}
            </div>
            <div className="text-[11px] text-on-surface-variant truncate">{user?.email || ''}</div>
          </div>
        ) : (
          <div className="flex justify-center mb-2">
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
              {!isCollapsed && (
                <div className="px-3 mb-1.5">
                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {section.title}
                  </span>
                </div>
              )}
              <div className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const active = isActive(item.href)
                  return (
                    <Link
                      key={item.label}
                      href={item.href || '/dashboard'}
                      title={isCollapsed ? item.label : undefined}
                      onClick={closeMobile}
                      className={
                        active
                          ? `grid items-center px-3 py-2.5 text-on-primary bg-primary text-[14px] font-semibold ${
                              isCollapsed
                                ? 'grid-cols-1 justify-items-center rounded-lg border-l-0'
                                : 'grid-cols-[22px_1fr] gap-3 rounded-r-xl text-left'
                            }`
                          : `grid items-center px-3 py-2.5 text-on-surface-variant border-l-2 border-transparent hover:bg-surface-variant/50 hover:text-on-surface transition-all duration-200 text-[14px] font-medium ${
                              isCollapsed
                                ? 'grid-cols-1 justify-items-center rounded-lg'
                                : 'grid-cols-[22px_1fr] gap-3 rounded-r-xl text-left'
                            }`
                      }
                    >
                      <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                        <span
                          className="material-symbols-outlined text-[20px]"
                          style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          {item.icon}
                        </span>
                      </div>
                      {!isCollapsed && (
                        <span className="whitespace-nowrap overflow-hidden text-ellipsis">
                          {item.label}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Items */}
        <div className="mt-auto px-2 pt-3 pb-2 border-t border-outline-variant/30 flex flex-col gap-1">
          {SIDEBAR_FOOTER_ITEMS.map((item) => {
            if (item.icon === 'logout') {
              return (
                <button
                  key={item.label}
                  onClick={logout}
                  title={isCollapsed ? item.label : undefined}
                  className={`grid items-center px-3 py-2.5 text-red-400 hover:bg-red-500/10 transition-colors text-[14px] font-medium w-full text-left rounded-xl ${
                    isCollapsed ? 'grid-cols-1 justify-items-center' : 'grid-cols-[22px_1fr] gap-3'
                  }`}
                >
                  <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  </div>
                  {!isCollapsed && <span className="whitespace-nowrap">{item.label}</span>}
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
                className={`grid items-center px-3 py-2.5 transition-colors text-[14px] font-medium rounded-xl ${
                  active
                    ? 'text-on-surface bg-surface-variant/60'
                    : 'text-on-surface-variant hover:bg-surface-variant/50 hover:text-on-surface'
                } ${isCollapsed ? 'grid-cols-1 justify-items-center' : 'grid-cols-[22px_1fr] gap-3'}`}
              >
                <div className="w-6 h-6 flex items-center justify-center justify-self-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                </div>
                {!isCollapsed && <span className="whitespace-nowrap">{item.label}</span>}
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
