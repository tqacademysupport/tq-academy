'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import { fetchPublicSettings } from '@/lib/clientCache'
import { getAcademicRoleMeta, getPortalMeta, PORTAL_STUDENT, ROUTES } from '@/lib/constants'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import TqBrandLogo from '@/components/layout/TqBrandLogo'

function activePath(pathname: string, href?: string) {
  return Boolean(href && (pathname === href || (href !== ROUTES.dashboard && pathname.startsWith(`${href}/`))))
}

export function StaffRail() {
  const { role } = useRole()
  const pathname = usePathname()
  const portal = getPortalMeta(getAcademicRoleMeta(role).key)
  return (
    <nav className="lms-icon-rail" aria-label="Không gian làm việc">
      <Link href={ROUTES.dashboard} className="lms-rail-brand" aria-label="TQ Academy, tổng quan"><TqBrandLogo compact size="sm" /></Link>
      {portal.sections.map((section) => {
        const selected = section.items.some((item) => activePath(pathname, item.href))
        return (
          <a key={section.id} href={`#nav-${section.id}`} title={section.title}
            aria-label={section.title} aria-current={selected ? 'location' : undefined}
            className="lms-rail-link">
            <DuotoneIcon name={section.items[0]?.icon || 'folder_open'} size={21} />
          </a>
        )
      })}
      <Link href={ROUTES.profile} className="lms-rail-link mt-auto" title="Hồ sơ" aria-label="Hồ sơ">
        <DuotoneIcon name="manage_accounts" size={21} />
      </Link>
    </nav>
  )
}

export function CampusBrand() {
  return (
    <Link href={ROUTES.dashboard} className="lms-campus-brand" aria-label="TQ Academy, tổng quan">
      <TqBrandLogo variant="auto" size="sm" />
      <small>KHÔNG GIAN HỌC TẬP</small>
    </Link>
  )
}

export function StudentCampusNavigation() {
  const pathname = usePathname()
  const [affiliateEnabled, setAffiliateEnabled] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => {
    let cancelled = false
    fetchPublicSettings().then((settings) => {
      if (!cancelled) setAffiliateEnabled(settings?.affiliate_enabled === 'true')
    }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  useEffect(() => { setMoreOpen(false) }, [pathname])
  useEffect(() => {
    if (!moreOpen) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMoreOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [moreOpen])
  const primary = [
    { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
    { label: 'Lớp của tôi', href: ROUTES.my_courses, icon: 'local_library' },
    { label: 'Lịch học', href: ROUTES.schedule, icon: 'calendar_month' },
    { label: 'Bài tập', href: ROUTES.assignments, icon: 'assignment' },
  ]
  const extraActive = !primary.some((item) => activePath(pathname, item.href))
  return (
    <>
      <nav className="lms-campus-tabs" aria-label="Điều hướng học tập">
        {primary.map((item) => (
          <Link key={item.href} href={item.href} aria-current={activePath(pathname, item.href) ? 'page' : undefined}>
            <DuotoneIcon name={item.icon} size={20} /><span>{item.label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setMoreOpen((value) => !value)}
          aria-expanded={moreOpen} aria-controls="campus-all-pages" data-active={extraActive || undefined}>
          <DuotoneIcon name={moreOpen ? 'close' : 'apps'} size={20} /><span>Thêm</span>
        </button>
      </nav>
      {moreOpen && (
        <section id="campus-all-pages" className="lms-campus-directory" aria-label="Tất cả trang học tập">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2>Không gian của bạn</h2>
            <button type="button" onClick={() => setMoreOpen(false)} className="lms-directory-close" aria-label="Đóng danh mục">Đóng ×</button>
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            {PORTAL_STUDENT.sections.map((section) => (
              <div key={section.id}>
                <h3>{section.title}</h3>
                {section.items.filter((item) => item.href !== ROUTES.affiliate || affiliateEnabled).map((item) => (
                  <Link key={item.href} href={item.href || ROUTES.dashboard}
                    aria-current={activePath(pathname, item.href) ? 'page' : undefined}>
                    <DuotoneIcon name={item.icon} size={18} />{item.label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
