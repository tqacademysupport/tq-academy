'use client'

import Link from 'next/link'
import type { FormEvent } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { TOP_NAV_ITEMS } from '@/lib/constants'
import { useTheme } from '@/context/ThemeContext'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import '@/components/store/store.css'

export default function TopNavbar() {
  const pathname = usePathname()
  const router = useRouter()
  const cart = useCart()
  const { theme, toggleTheme } = useTheme()
  const { user, settings } = useRole()
  const isCurrent = (href: string) =>
    pathname === href || (pathname.startsWith(`${href}/`) && href !== '/')

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') || '').trim()
    router.push(q ? `/academy?q=${encodeURIComponent(q)}` : '/academy')
  }
  return (
    <header className="tqs tqs-header">
      <div className="tqs-header-inner">
        <Link href="/" className="tqs-brand">
          {settings?.ui_logo ? (
            <img src={settings.ui_logo} alt="TQ Academy" className="dark:bg-white dark:px-2 dark:py-1 dark:rounded-md" />
          ) : (
            <>
              <span className="tqs-brand-mark" aria-hidden="true">TQ</span>
              <span>TQ <b>Academy</b></span>
            </>
          )}
        </Link>
        <form className="tqs-search" role="search" onSubmit={search}>
          <input name="q" type="search" maxLength={200} placeholder="Tìm khóa học, giảng viên…" aria-label="Tìm khóa học hoặc giảng viên" />
          <button type="submit" aria-label="Tìm">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">search</span>
          </button>
        </form>
        <div className="tqs-account">
          <Link href="/cart" className="tqs-icon-btn" aria-label={`Giỏ hàng, ${cart.ids.length} khóa`}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">shopping_cart</span>
            {cart.ids.length > 0 && <span aria-hidden="true" className="tqs-badge">{cart.ids.length}</span>}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="tqs-icon-btn"
            aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          <Link href={user ? '/dashboard' : '/login'} className="tqs-btn green">
            {user ? 'Cổng học viên' : 'Đăng nhập'}
          </Link>
        </div>
        <nav aria-label="Điều hướng chính" className="tqs-nav">
          {TOP_NAV_ITEMS.map((item) => (
            <Link
              key={item.label}
              href={item.href || '/'}
              aria-current={isCurrent(item.href || '/') ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
