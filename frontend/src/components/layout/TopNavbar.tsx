'use client'

import Link from 'next/link'
import { Suspense, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import SurfaceLink from '@/components/SurfaceLink'
import '@/components/store/store.css'
import '@/components/store/sample.css'

// Ô tìm ở header hiển thị đúng ?q= khi đang ở trang khóa học.
function HeaderSearchSync({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const pathname = usePathname()
  const q = useSearchParams().get('q') || ''

  useEffect(() => {
    if (pathname === '/academy' && inputRef.current) inputRef.current.value = q
  }, [pathname, q, inputRef])

  return null
}

export default function TopNavbar() {
  const pathname = usePathname()
  const router = useRouter()
  const cart = useCart()
  const { user, hasLmsAccess, settings } = useRole()
  const [menuOpen, setMenuOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') || '').trim()
    router.push(q ? `/academy?q=${encodeURIComponent(q)}` : '/academy')
  }
  const current = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined)

  return (
    <div className="ref provided-fe ref-chrome">
      <header className="site-header">
        <div className="header-inner">
          <SurfaceLink surface="storefront" href="/" className="brand" aria-label="TQ Academy trang chủ">
            {settings?.ui_logo && !settings.ui_logo.endsWith('tq-academy-header.svg') ? (
              <img src={settings.ui_logo} alt="TQ Academy" style={{ height: 36, width: 'auto' }} />
            ) : (
              <>
                <span className="brand-mark" aria-hidden="true">TQ</span>
                <span className="brand-name">Academy</span>
              </>
            )}
          </SurfaceLink>
          <div
            className="reference-categories"
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false) }}
            onKeyDown={(e) => { if (e.key === 'Escape') setMenuOpen(false) }}
          >
            <button type="button" aria-label="Danh mục và điều hướng" aria-expanded={menuOpen} aria-controls="course-navigation" onClick={() => setMenuOpen((v) => !v)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
            </button>
            <nav id="course-navigation" className="reference-category-menu" aria-label="Danh mục TQ Academy" hidden={!menuOpen} onClick={() => setMenuOpen(false)}>
              <SurfaceLink surface="storefront" href="/academy">Tất cả khóa học</SurfaceLink>
              <SurfaceLink surface="storefront" href="/documents">Kho tài liệu</SurfaceLink>
              <SurfaceLink surface="storefront" href="/about">Giảng viên &amp; trung tâm</SurfaceLink>
              <SurfaceLink surface="storefront" href="/contact">Liên hệ</SurfaceLink>
            </nav>
          </div>
          <form className="header-search" role="search" onSubmit={search}>
            <input ref={searchRef} name="q" type="search" maxLength={200} placeholder="Tìm khóa học, giảng viên" aria-label="Tìm khóa học hoặc giảng viên" autoComplete="off" />
            <button type="submit" aria-label="Tìm">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
            </button>
          </form>
          <Suspense fallback={null}>
            <HeaderSearchSync inputRef={searchRef} />
          </Suspense>
          <nav className="reference-primary-nav" aria-label="Điều hướng chính">
            <SurfaceLink surface="storefront" href="/academy" aria-current={current('/academy')}>Khóa học</SurfaceLink>
            {hasLmsAccess && <SurfaceLink surface="lms" href="/dashboard">Cổng LMS</SurfaceLink>}
          </nav>
          <div className="account-nav">
            <SurfaceLink surface="storefront" className="header-cart" href="/cart" aria-label={`Giỏ hàng, ${cart.ids.length} khóa`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2 3h3l3 13h11l3-10H6M9 21h.01M18 21h.01" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {cart.ids.length > 0 && <span className="cart-count" aria-hidden="true">{cart.ids.length}</span>}
            </SurfaceLink>
            {user ? (
              hasLmsAccess ? (
                <SurfaceLink surface="lms" href="/dashboard" className="button">
                  <span className="account-name">Vào học</span>
                </SurfaceLink>
              ) : (
                <SurfaceLink surface="lms" href="/dashboard/orders" className="button">
                  <span className="account-name">Đơn hàng</span>
                </SurfaceLink>
              )
            ) : (
              <Link href="/login" className="button">
                <span className="account-name">Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>
    </div>
  )
}
