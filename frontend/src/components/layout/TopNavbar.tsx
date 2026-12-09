'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TOP_NAV_ITEMS } from '@/lib/constants'
import { useTheme } from '@/context/ThemeContext'
import { useRole } from '@/context/RoleContext'

const iconLink =
  'relative grid size-9 place-items-center rounded-md text-[#1B2124] dark:text-white transition-colors hover:text-[#B88E2F] hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'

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
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#121110]/95 backdrop-blur supports-[backdrop-filter]:bg-white/90 border-b border-black/[0.06] dark:border-white/10"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menuOpen) return
        setOpenOnPath(null)
        menuButton.current?.focus()
      }}
    >
      <div className="furniro-container flex h-16 lg:h-[4.5rem] items-center justify-between gap-4">
        {/* Left: Crisp Scaled Brand Logo */}
        <Link
          href="/"
          onClick={() => setOpenOnPath(null)}
          className="flex items-center gap-2 text-[#000000] dark:text-white no-underline shrink-0"
        >
          <img
            src={logoSrc}
            alt="TQ Academy"
            className="h-7 lg:h-[1.95rem] w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded"
          />
        </Link>

        {/* Center: Calibrated Navigation (14.5px, balanced 36px-44px gap) */}
        <nav aria-label="Điều hướng chính" className="hidden lg:block">
          <ul className="mb-0 flex list-none items-center gap-8 ps-0 xl:gap-11">
            {TOP_NAV_ITEMS.map((item) => {
              const href = item.href || '/'
              const active = isCurrent(href)
              return (
                <li key={item.label}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative text-[0.9375rem] font-medium text-[#1B2124] dark:text-white no-underline transition-colors hover:text-[#B88E2F] after:absolute after:inset-x-0 after:-bottom-1 after:h-[2px] after:origin-left after:bg-[#B88E2F] after:transition-transform after:duration-300 ${
                      active ? 'text-[#B88E2F] font-semibold after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Right: Refined 20px Action Icons */}
        <div className="flex items-center gap-1 sm:gap-2 lg:gap-3">
          <Link
            href={user ? '/dashboard' : '/login'}
            className={iconLink}
            title={user ? 'Cổng học viên của tôi' : 'Đăng nhập / Đăng ký'}
            aria-label={user ? 'Cổng học viên của tôi' : 'Đăng nhập tài khoản'}
          >
            <span className="material-symbols-outlined text-[21px]">
              {user ? 'account_circle' : 'person'}
            </span>
          </Link>

          <Link
            href="/academy"
            className={iconLink}
            title="Tìm kiếm khóa học"
            aria-label="Tìm kiếm khóa học"
          >
            <span className="material-symbols-outlined text-[21px]">search</span>
          </Link>

          <Link
            href="/dashboard/schedule"
            className={`${iconLink} hidden sm:grid`}
            title="Lịch học trực tuyến"
            aria-label="Lịch học trực tuyến"
          >
            <span className="material-symbols-outlined text-[20px]">calendar_month</span>
          </Link>

          <Link
            href="/documents"
            className={`${iconLink} hidden sm:grid`}
            title="Kho giáo trình & học liệu"
            aria-label="Kho giáo trình và học liệu"
          >
            <span className="material-symbols-outlined text-[20px]">menu_book</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className={`${iconLink} hidden md:grid`}
            title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
            aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          >
            <span className="material-symbols-outlined text-[19px]">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          <button
            ref={menuButton}
            type="button"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={menuOpen}
            aria-controls="public-navigation"
            onClick={() => setOpenOnPath(menuOpen ? null : pathname)}
            className={`${iconLink} lg:hidden`}
          >
            <span className="material-symbols-outlined text-[23px]" aria-hidden="true">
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
        } lg:hidden border-t border-black/10 dark:border-white/10 bg-white dark:bg-[#181614] px-5 pb-5 pt-2 shadow-xl`}
      >
        <ul className="mb-0 list-none ps-0 divide-y divide-black/10 dark:divide-white/10">
          {TOP_NAV_ITEMS.map((item) => {
            const href = item.href || '/'
            const active = isCurrent(href)
            return (
              <li key={item.label}>
                <Link
                  href={href}
                  onClick={() => setOpenOnPath(null)}
                  aria-current={active ? 'page' : undefined}
                  className={`block py-3 text-[0.9375rem] font-medium no-underline ${
                    active ? 'text-[#B88E2F] font-semibold' : 'text-[#000000] dark:text-white hover:text-[#B88E2F]'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Link
            href={user ? '/dashboard' : '/login'}
            onClick={() => setOpenOnPath(null)}
            className="furniro-btn-gold h-10 px-5 text-xs uppercase tracking-wider flex-1 text-center"
            style={{ color: '#FFFFFF' }}
          >
            {user ? 'Vào cổng học viên' : 'Đăng nhập / Ghi danh'}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-10 px-3.5 border border-black/15 dark:border-white/20 text-xs font-medium text-[#333333] dark:text-white"
          >
            {theme === 'dark' ? 'Sáng' : 'Tối'}
          </button>
        </div>
      </nav>
    </header>
  )
}
