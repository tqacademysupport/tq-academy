'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TOP_NAV_ITEMS } from '@/lib/constants'
import { useTheme } from '@/context/ThemeContext'
import { useRole } from '@/context/RoleContext'

export default function TopNavbar() {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const { user, isLoading } = useRole()

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-[1220px] mx-auto px-5 md:px-8 h-[72px] flex items-center justify-between gap-6">
        {/* Brand Logo (Exact Horizontal Lockup) */}
        <Link href="/" className="flex items-center shrink-0">
          <img
            src="/tq-academy-header.svg"
            alt="TQ Academy"
            className="h-8 sm:h-9 w-auto object-contain dark:bg-white dark:px-2.5 dark:py-1 dark:rounded-lg"
          />
        </Link>

        {/* Center Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {TOP_NAV_ITEMS.map((item) => {
            const href = item.href || '/'
            const active = pathname === href || (href !== '/' && pathname.startsWith(href))
            return (
              <Link
                key={item.label}
                href={href}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#EDF7F0] text-[#1A8742] dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B213F] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center text-slate-600 dark:text-slate-300"
            title={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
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
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1A8742] hover:bg-[#157336] text-white text-sm font-bold transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[17px]">dashboard</span>
              Vào lớp học
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="px-4 py-2 rounded-lg text-sm font-semibold text-[#0B213F] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex items-center px-4 py-2.5 rounded-lg bg-[#1A8742] hover:bg-[#157336] text-white text-sm font-bold transition-colors whitespace-nowrap shadow-sm"
              >
                Đăng ký học
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
