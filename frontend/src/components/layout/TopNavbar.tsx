'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TOP_NAV_ITEMS } from '@/lib/constants'
import { useTheme } from '@/context/ThemeContext'
import { useRole } from '@/context/RoleContext'

export default function TopNavbar() {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const { user, isLoading } = useRole()
  const [openOnPath, setOpenOnPath] = useState<string | null>(null)
  const menuOpen = openOnPath === pathname
  const menuButton = useRef<HTMLButtonElement>(null)
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`) && href !== '/'

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-surface border-b border-outline-variant" onKeyDown={event => {
      if (event.key !== 'Escape' || !menuOpen) return
      setOpenOnPath(null)
      menuButton.current?.focus()
    }}>
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 lg:px-12 h-[72px] flex items-center justify-between gap-2 lg:gap-5">
        <Link href="/" onClick={() => setOpenOnPath(null)} className="flex items-center shrink-0">
          <Image
            src="/tq-academy-header.svg"
            alt="TQ Academy"
            width={164}
            height={38}
            className="h-7 sm:h-9 w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded-md"
          />
        </Link>

        {/* Center Nav */}
        <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-1">
          {TOP_NAV_ITEMS.map((item) => {
            const href = item.href || '/'
            const active = isCurrent(href)
            return (
              <Link
                key={item.label}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 min-w-0 sm:gap-2.5">
          <button
            onClick={toggleTheme}
            className="hidden sm:flex w-10 h-10 rounded-lg btn-social items-center justify-center"
            title={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
            aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          >
            <span className="material-symbols-outlined text-[18px]">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          {isLoading ? (
            <div className="w-28 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : user ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center min-h-10 px-2.5 sm:px-4 rounded-lg btn-primary text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              Vào lớp
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="px-2.5 sm:px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex items-center min-h-10 px-4 rounded-lg btn-primary text-sm font-semibold whitespace-nowrap"
              >
                Đăng ký học
              </Link>
            </>
          )}
          <button ref={menuButton} type="button" aria-label={menuOpen ? 'Đóng điều hướng' : 'Mở điều hướng'} aria-expanded={menuOpen} aria-controls="public-navigation" onClick={() => setOpenOnPath(menuOpen ? null : pathname)} className="lg:hidden grid size-10 shrink-0 place-items-center rounded-lg btn-social">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{menuOpen ? 'close' : 'menu'}</span>
          </button>
        </div>
      </div>
      <nav id="public-navigation" aria-label="Điều hướng trên điện thoại" className={`${menuOpen ? 'grid' : 'hidden'} lg:hidden gap-1 border-t border-outline-variant px-4 py-3`}>
        {TOP_NAV_ITEMS.map(item => {
          const href = item.href || '/'
          return <Link key={item.label} href={href} onClick={() => setOpenOnPath(null)} aria-current={isCurrent(href) ? 'page' : undefined} className={`rounded-lg px-3 py-2.5 text-sm font-medium ${isCurrent(href) ? 'bg-primary-container text-on-primary-container' : 'hover:bg-surface-container'}`}>{item.label}</Link>
        })}
        {!user && !isLoading && <Link href="/register" onClick={() => setOpenOnPath(null)} className="sm:hidden rounded-lg px-3 py-2.5 text-sm font-semibold text-primary">Đăng ký học</Link>}
        <button type="button" onClick={toggleTheme} className="sm:hidden rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-container">{theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}</button>
      </nav>
    </header>
  )
}
