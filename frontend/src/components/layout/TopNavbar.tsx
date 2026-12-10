'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TOP_NAV_ITEMS } from '@/lib/constants'
import { useTheme } from '@/context/ThemeContext'
import { useRole } from '@/context/RoleContext'

export default function TopNavbar() {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const { user, settings } = useRole()
  const [openOnPath, setOpenOnPath] = useState<string | null>(null)
  const menuOpen = openOnPath === pathname
  const menuButton = useRef<HTMLButtonElement>(null)
  const isCurrent = (href: string) =>
    pathname === href || (pathname.startsWith(`${href}/`) && href !== '/')
  const logoSrc = settings?.ui_logo || '/tq-academy-header.svg'

  return (
    <header
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#0D1522]/95 backdrop-blur-md supports-[backdrop-filter]:bg-white/90 border-b border-slate-200 dark:border-white/10"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menuOpen) return
        setOpenOnPath(null)
        menuButton.current?.focus()
      }}
    >
      {/* Signature Academic Brand Hairline */}
      <div
        aria-hidden="true"
        className="h-[2.5px] w-full"
        style={{ background: 'linear-gradient(90deg, #102A4C 0%, #19864C 60%, #102A4C 100%)' }}
      />

      <div className="furniro-container flex h-16 lg:h-[4.35rem] items-center justify-between gap-4">
        {/* Left: Brand Logo + Institutional Tag */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/"
            onClick={() => setOpenOnPath(null)}
            className="flex items-center gap-2 text-[#0F2942] dark:text-white no-underline shrink-0"
          >
            <img
              src={logoSrc}
              alt="TQ Academy"
              className="h-7 lg:h-8 w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded-md"
            />
          </Link>
          <span className="hidden 2xl:inline-flex items-center gap-1.5 border-l border-slate-200 dark:border-white/15 pl-3 text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="size-1.5 rounded-full bg-[#19864C]" aria-hidden="true" />
            Đào tạo Thực chiến
          </span>
        </div>

        {/* Center: Segmented Pill Navigation */}
        <nav aria-label="Điều hướng chính" className="hidden lg:block shrink-0">
          <ul className="mb-0 flex list-none items-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.04] p-1 ps-1">
            {TOP_NAV_ITEMS.map((item) => {
              const href = item.href || '/'
              const active = isCurrent(href)
              return (
                <li key={item.label}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[0.875rem] whitespace-nowrap no-underline transition-all ${
                      active
                        ? 'bg-white dark:bg-[#18263A] text-[#102A4C] dark:text-white font-semibold shadow-[0_1px_3px_rgba(15,41,66,0.08)]'
                        : 'font-medium text-slate-600 dark:text-slate-300 hover:text-[#102A4C] dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {active && (
                      <span
                        className="size-1.5 rounded-full bg-[#19864C] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Right: Structured Utility + Clear Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/dashboard/schedule"
            className="hidden xl:inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap no-underline transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-[#102A4C] dark:hover:text-white"
            title="Lịch học trực tuyến"
          >
            <span className="material-symbols-outlined text-[18px] text-[#19864C]">
              calendar_month
            </span>
            <span>Lịch học</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="hidden sm:grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-200 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.08]"
            title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
            aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          >
            <span className="material-symbols-outlined text-[18px]">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          {user ? (
            <Link
              href="/dashboard"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102A4C] hover:bg-[#163863] px-4 text-xs font-semibold text-white whitespace-nowrap no-underline shadow-xs transition-all"
              style={{ color: '#FFFFFF' }}
            >
              <span className="material-symbols-outlined text-[17px]">school</span>
              <span>Vào Cổng Học Viên</span>
            </Link>
          ) : (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-transparent px-3.5 text-xs font-semibold text-[#102A4C] dark:text-white whitespace-nowrap no-underline transition-colors hover:border-[#102A4C] hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                Đăng nhập
              </Link>
              <Link
                href="/academy"
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#102A4C] hover:bg-[#163863] px-3.5 text-xs font-semibold text-white whitespace-nowrap no-underline shadow-xs transition-all"
                style={{ color: '#FFFFFF' }}
              >
                <span>Khám phá Khóa học</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </Link>
            </div>
          )}

          <button
            ref={menuButton}
            type="button"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={menuOpen}
            aria-controls="public-navigation"
            onClick={() => setOpenOnPath(menuOpen ? null : pathname)}
            className="grid size-9 place-items-center rounded-lg border border-slate-200 dark:border-white/15 text-[#102A4C] dark:text-white lg:hidden"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              {menuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      <nav
        id="public-navigation"
        aria-label="Điều hướng trên điện thoại"
        className={`${
          menuOpen ? 'block' : 'hidden'
        } lg:hidden border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F1724] px-5 pb-5 pt-2 shadow-xl`}
      >
        <ul className="mb-0 list-none ps-0 divide-y divide-slate-100 dark:divide-white/10">
          {TOP_NAV_ITEMS.map((item) => {
            const href = item.href || '/'
            const active = isCurrent(href)
            return (
              <li key={item.label}>
                <Link
                  href={href}
                  onClick={() => setOpenOnPath(null)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between py-3 text-[0.9375rem] no-underline ${
                    active
                      ? 'text-[#19864C] font-bold'
                      : 'font-medium text-[#0F2942] dark:text-white hover:text-[#19864C]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="material-symbols-outlined text-[17px] text-slate-400">
                    chevron_right
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Link
            href={user ? '/dashboard' : '/login'}
            onClick={() => setOpenOnPath(null)}
            className="furniro-btn-gold h-10 px-5 text-xs flex-1 text-center no-underline"
            style={{ color: '#FFFFFF' }}
          >
            {user ? 'Vào Cổng Học Viên' : 'Đăng nhập / Ghi danh'}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-white/20 text-xs font-semibold text-slate-700 dark:text-white"
          >
            {theme === 'dark' ? 'Sáng' : 'Tối'}
          </button>
        </div>
      </nav>
    </header>
  )
}
