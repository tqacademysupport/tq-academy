'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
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
  const [openOnPath, setOpenOnPath] = useState<string | null>(null)
  const menuOpen = openOnPath === pathname
  const menuButton = useRef<HTMLButtonElement>(null)
  const isCurrent = (href: string) =>
    pathname === href || (pathname.startsWith(`${href}/`) && href !== '/')
  const logoSrc = settings?.ui_logo || '/tq-academy-header.svg'

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') || '').trim()
    setOpenOnPath(null)
    router.push(q ? `/academy?q=${encodeURIComponent(q)}` : '/academy')
  }
  const links = TOP_NAV_ITEMS.map((item) => (
    <Link
      key={item.label}
      href={item.href || '/'}
      onClick={() => setOpenOnPath(null)}
      aria-current={isCurrent(item.href || '/') ? 'page' : undefined}
    >
      {item.label}
    </Link>
  ))

  return (
    <header
      className="tqs tqs-header"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menuOpen) return
        setOpenOnPath(null)
        menuButton.current?.focus()
      }}
    >
      <div className="tqs-header-inner">
        <Link href="/" onClick={() => setOpenOnPath(null)} className="shrink-0">
          <img src={logoSrc} alt="TQ Academy" className="h-8 w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded-md" />
        </Link>
        <form className="tqs-search" role="search" onSubmit={search}>
          <input name="q" type="search" maxLength={200} placeholder="Tìm khóa học, giảng viên…" aria-label="Tìm khóa học hoặc giảng viên" />
          <button type="submit" aria-label="Tìm">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">search</span>
          </button>
        </form>
        <nav aria-label="Điều hướng chính" className="tqs-nav">{links}</nav>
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
          <Link href={user ? '/dashboard' : '/login'} className="tqs-desktop tqs-btn green">
            {user ? 'Cổng học viên' : 'Đăng nhập'}
          </Link>
          <button
            ref={menuButton}
            type="button"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={menuOpen}
            aria-controls="public-navigation"
            onClick={() => setOpenOnPath(menuOpen ? null : pathname)}
            className="tqs-icon-btn tqs-menu-toggle"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {menuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>
      <nav id="public-navigation" aria-label="Điều hướng trên điện thoại" className="tqs-mobile" hidden={!menuOpen}>
        {links}
        <Link href={user ? '/dashboard' : '/login'} onClick={() => setOpenOnPath(null)}>
          {user ? 'Cổng học viên' : 'Đăng nhập'}
        </Link>
      </nav>
    </header>
  )
}
