'use client'

import Link from 'next/link'
import { Suspense, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import SurfaceLink from '@/components/SurfaceLink'
import TqBrandLogo from '@/components/layout/TqBrandLogo'
import '@/components/store/store.css'
import '@/components/store/storefront-v2.css'

function HeaderSearchSync({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const pathname = usePathname()
  const q = useSearchParams().get('q') || ''

  useEffect(() => {
    if (pathname === '/academy' && inputRef.current) inputRef.current.value = q
  }, [pathname, q, inputRef])

  return null
}

export default function TopNavbar() {
  const pathname = usePathname() || '/'
  const router = useRouter()
  const cart = useCart()
  const { user, hasLmsAccess, settings, logout } = useRole()
  const [mobileOpen, setMobileOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') || '').trim()
    setMobileOpen(false)
    router.push(q ? `/academy?q=${encodeURIComponent(q)}` : '/academy')
  }

  const isCurrent = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined

  const navItems: Array<{ label: string; href: string; surface: 'storefront' | 'lms' }> = [
    { label: 'Khóa học', href: '/academy', surface: 'storefront' },
    { label: 'Lịch khai giảng', href: '/academy?tab=schedule', surface: 'storefront' },
    { label: 'Học liệu', href: '/documents', surface: 'storefront' },
    { label: 'Giảng viên', href: '/about', surface: 'storefront' },
    ...(hasLmsAccess ? [{ label: 'Cổng LMS', href: '/dashboard', surface: 'lms' as const }] : []),
  ]

  return (
    <div className="tq-sf-scope ref-chrome">
      <header className="tq-sf-header">
        <div className="tq-sf-header-inner">
          <div className="tq-sf-header-left">
            <SurfaceLink surface="storefront" href="/" className="tq-sf-brand" aria-label="TQ Academy trang chủ">
              <TqBrandLogo customLogoUrl={settings?.ui_logo} variant="light" size="md" />
            </SurfaceLink>

            <nav className="tq-sf-nav" aria-label="Điều hướng chính">
              {navItems.map((item) => (
                <SurfaceLink
                  key={item.href}
                  surface={item.surface}
                  href={item.href}
                  aria-current={item.href.includes('?') ? undefined : isCurrent(item.href)}
                >
                  {item.label}
                </SurfaceLink>
              ))}
            </nav>
          </div>

          <div className="tq-sf-header-right">
            <form className="tq-sf-search" role="search" onSubmit={handleSearch}>
              <input
                ref={searchRef}
                name="q"
                type="search"
                maxLength={200}
                placeholder="Tìm khóa học, giảng viên..."
                aria-label="Tìm khóa học hoặc giảng viên"
                autoComplete="off"
              />
              <button type="submit" aria-label="Tìm kiếm">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m16 16 4.5 4.5" strokeLinecap="round" />
                </svg>
              </button>
            </form>
            <Suspense fallback={null}>
              <HeaderSearchSync inputRef={searchRef} />
            </Suspense>

            <SurfaceLink
              surface="storefront"
              className="tq-sf-icon-btn"
              href="/cart"
              aria-label={`Giỏ hàng, ${cart.ids.length} khóa`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M2.5 4h2.8l2.5 11.5h10.7l2.5-8.5H6.2M9 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM17.5 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {cart.ids.length > 0 && (
                <span className="tq-sf-cart-badge" aria-hidden="true">
                  {cart.ids.length}
                </span>
              )}
            </SurfaceLink>

            {user ? (
              <>
                {hasLmsAccess ? (
                  <SurfaceLink surface="lms" href="/dashboard" className="tq-sf-btn-primary">
                    Vào học
                  </SurfaceLink>
                ) : (
                  <SurfaceLink surface="lms" href="/dashboard/orders" className="tq-sf-btn-primary">
                    Đơn hàng
                  </SurfaceLink>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="tq-sf-btn-logout"
                  title={`Đăng xuất (${user.name || user.email})`}
                  aria-label="Đăng xuất"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <path d="m16 17 5-5-5-5" />
                    <path d="M21 12H9" />
                  </svg>
                  <span className="tq-sf-btn-logout-label">Đăng xuất</span>
                </button>
              </>
            ) : (
              <Link href="/login" className="tq-sf-btn-primary">
                Đăng nhập
              </Link>
            )}

            <button
              type="button"
              className="tq-sf-icon-btn tq-sf-mobile-toggle"
              aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                {mobileOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="tq-sf-mobile-drawer">
            <form className="tq-sf-search" style={{ width: '100%' }} role="search" onSubmit={handleSearch}>
              <input
                name="q"
                type="search"
                maxLength={200}
                placeholder="Tìm khóa học, giảng viên..."
                aria-label="Tìm khóa học hoặc giảng viên"
                autoComplete="off"
              />
              <button type="submit" aria-label="Tìm kiếm">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m16 16 4.5 4.5" strokeLinecap="round" />
                </svg>
              </button>
            </form>
            <nav className="tq-sf-mobile-links" aria-label="Điều hướng di động">
              {navItems.map((item) => (
                <SurfaceLink
                  key={item.href}
                  surface={item.surface}
                  href={item.href}
                  aria-current={item.href.includes('?') ? undefined : isCurrent(item.href)}
                  onClick={() => setMobileOpen(false)}
                >
                  {item.label}
                </SurfaceLink>
              ))}
              <SurfaceLink surface="storefront" href="/contact" onClick={() => setMobileOpen(false)}>
                Liên hệ học vụ
              </SurfaceLink>
              {user && (
                <button
                  type="button"
                  className="tq-sf-mobile-logout"
                  onClick={() => {
                    setMobileOpen(false)
                    logout()
                  }}
                >
                  Đăng xuất ({user.name || user.email})
                </button>
              )}
            </nav>
          </div>
        )}
      </header>
    </div>
  )
}
