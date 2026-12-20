'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { useRole } from '@/context/RoleContext'
import SurfaceLink from '@/components/SurfaceLink'
import TqBrandLogo from '@/components/layout/TqBrandLogo'
import { isLmsPath } from '@/lib/siteSurface'
import '@/components/store/storefront-v2.css'

const COMPACT_QUERY = '(max-width: 640px)'
const subscribeCompact = (onChange: () => void) => {
  const media = window.matchMedia(COMPACT_QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export default function Footer() {
  const { settings } = useRole()
  const compact = useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false
  )
  const [subEmail, setSubEmail] = useState('')
  const [subStatus, setSubStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const address = settings.contact_address
  const hotline = settings.contact_hotline
  const email = settings.contact_email
  const copyright =
    settings.footer_copyright || '© 2026 TQ Academy. Bảo lưu mọi quyền đào tạo.'

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const trimmedEmail = subEmail.trim()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSubStatus({ ok: false, text: 'Vui lòng nhập địa chỉ Gmail hợp lệ.' })
      return
    }

    setIsSubmitting(true)
    setSubStatus(null)
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      })
      const data = await res.json().catch(() => ({}))

      if (res.ok && data?.success) {
        setSubStatus({
          ok: true,
          text:
            data.message ||
            (data.alreadySubscribed
              ? 'Email này đã đăng ký nhận lịch khai giảng trước đó.'
              : 'Đã đăng ký nhận thông báo lịch khai giảng mới qua Gmail.'),
        })
        setSubEmail('')
      } else {
        setSubStatus({
          ok: false,
          text: data?.error || 'Không thể đăng ký lúc này. Vui lòng thử lại sau.',
        })
      }
    } catch {
      setSubStatus({
        ok: false,
        text: 'Lỗi kết nối máy chủ. Vui lòng thử lại sau.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns = [
    {
      title: 'Về TQ Academy',
      links: [
        ['Khám phá khóa học', '/academy'],
        ['Đội ngũ giảng viên', '/about'],
        ['Tra cứu chứng chỉ', '/verify'],
        ['Liên hệ học vụ', '/contact'],
        ['Điều khoản sử dụng', '/terms'],
        ['Chính sách bảo mật', '/privacy'],
      ],
    },
    {
      title: 'Cổng LMS học tập',
      links: [
        ['Khóa học của tôi', '/dashboard/my-courses'],
        ['Lịch học trực tuyến', '/dashboard/schedule'],
        ['Video buổi học', '/dashboard/recordings'],
        ['Kho tài liệu', '/documents'],
      ],
    },
  ]

  return (
    <div className="tq-sf-scope ref-chrome">
      <footer className="tq-sf-footer">
        <div className="tq-sf-container">
          <div className="tq-sf-footer-grid">
            <div>
              <Link href="/" className="tq-sf-brand" aria-label="TQ Academy trang chủ">
                <TqBrandLogo customLogoUrl={settings?.ui_logo} variant="dark" size="lg" />
              </Link>
              <p className="tq-sf-footer-tagline">Đào tạo thực chiến cùng giảng viên</p>
              <p className="tq-sf-footer-desc">
                Lớp trực tuyến theo ca cố định, video ghi hình trọn buổi và không gian học tập chuyên sâu trên Cổng LMS.
              </p>
              {(address || hotline || email) && (
                <div className="tq-sf-footer-contact">
                  {address && <span>{address}</span>}
                  {hotline && (
                    <span>
                      Hotline:{' '}
                      <a href={`tel:${hotline.replace(/[^\d+]/g, '')}`}>{hotline}</a>
                    </span>
                  )}
                  {email && (
                    <span>
                      Email: <a href={`mailto:${email}`}>{email}</a>
                    </span>
                  )}
                </div>
              )}
            </div>

            {columns.map((column) => (
              <details key={column.title} className="tq-sf-footer-col" open={!compact || undefined}>
                <summary
                  onClick={(event) => {
                    if (!compact) event.preventDefault()
                  }}
                >
                  {column.title}
                </summary>
                <nav className="tq-sf-footer-links" aria-label={column.title}>
                  {column.links.map(([label, href]) =>
                    isLmsPath(href) ? (
                      <SurfaceLink key={href} surface="lms" href={href}>
                        {label}
                      </SurfaceLink>
                    ) : (
                      <Link key={href} href={href}>
                        {label}
                      </Link>
                    )
                  )}
                </nav>
              </details>
            ))}

            <div className="tq-sf-footer-news">
              <h3>Nhận lịch khai giảng mới</h3>
              <p>Để lại Gmail để nhận thông báo các đợt khai giảng và tài liệu thực hành mới nhất.</p>
              <form className="tq-sf-news-form" onSubmit={handleSubscribe} noValidate>
                <label htmlFor="newsletter-email" className="sr-only">
                  Địa chỉ Gmail của bạn
                </label>
                <input
                  id="newsletter-email"
                  type="email"
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Nhập Gmail của bạn..."
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  aria-busy={isSubmitting}
                  className="tq-sf-btn-primary"
                  style={{ width: '100%' }}
                >
                  {isSubmitting ? 'Đang gửi...' : 'Đăng ký nhận lịch →'}
                </button>
              </form>
              {subStatus && (
                <p
                  role="status"
                  style={{
                    marginTop: 10,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: subStatus.ok ? '#86efac' : '#fca5a5',
                  }}
                >
                  {subStatus.text}
                </p>
              )}
            </div>
          </div>

          <div className="tq-sf-footer-legal">
            <span>{copyright}</span>
            <span>Storefront www.tqacademy.click · Học tập lms.tqacademy.click</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
