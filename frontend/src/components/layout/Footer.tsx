'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { useRole } from '@/context/RoleContext'
import SurfaceLink from '@/components/SurfaceLink'
import { isLmsPath } from '@/lib/siteSurface'
import '@/components/store/sample.css'

// Màn hẹp: các nhóm liên kết thu gọn được; màn rộng luôn mở.
const COMPACT_QUERY = '(max-width: 640px)'
const subscribeCompact = (onChange: () => void) => {
  const media = window.matchMedia(COMPACT_QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export default function Footer() {
  const { settings } = useRole()
  const compact = useSyncExternalStore(subscribeCompact, () => window.matchMedia(COMPACT_QUERY).matches, () => false)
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
              : 'Đã đăng ký nhận thông báo lịch khai giảng mới qua Gmail!'),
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
    { title: 'Về TQ Academy', links: [['Khám phá khóa học', '/academy'], ['Đội ngũ giảng viên', '/about'], ['Tra cứu chứng chỉ', '/verify'], ['Liên hệ và hỗ trợ', '/contact'], ['Điều khoản', '/terms'], ['Bảo mật', '/privacy']] },
    { title: 'Cổng LMS học tập', links: [['Khóa học của tôi', '/dashboard/my-courses'], ['Lịch học trực tuyến', '/dashboard/schedule'], ['Video buổi học', '/dashboard/recordings'], ['Kho tài liệu', '/documents']] },
  ]

  return (
    <div className="ref provided-fe ref-chrome">
      <footer className="academy-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <Link href="/" className="brand" aria-label="TQ Academy trang chủ">
              <span className="brand-mark" aria-hidden="true">TQ</span>
              <span className="brand-name">Academy</span>
            </Link>
            <p>Học online cùng chuyên gia</p>
            <span className="footer-description">Video tự học, lớp trực tuyến và lộ trình học tập dành cho bạn.</span>
            {address && <span className="footer-description">{address}</span>}
            {hotline && <span className="footer-description">Hotline: <a href={`tel:${hotline.replace(/[^\d+]/g, '')}`}>{hotline}</a></span>}
            {email && <span className="footer-description"><a href={`mailto:${email}`}>{email}</a></span>}
          </div>
          {columns.map((column) => (
            <details key={column.title} className="footer-group" open={!compact || undefined}>
              <summary onClick={(event) => { if (!compact) event.preventDefault() }}>
                {column.title}<span className="footer-chevron" aria-hidden="true" />
              </summary>
              <nav className="footer-links" aria-label={column.title}>
                {column.links.map(([label, href]) =>
                  isLmsPath(href) ? (
                    <SurfaceLink key={href} surface="lms" href={href}>{label}</SurfaceLink>
                  ) : (
                    <Link key={href} href={href}>{label}</Link>
                  )
                )}
              </nav>
            </details>
          ))}
          <div className="reference-footer-access">
            <h3>Nhận lịch khai giảng</h3>
            <form onSubmit={handleSubscribe} noValidate>
              <label htmlFor="newsletter-email" className="sr-only">Địa chỉ Gmail của bạn</label>
              <input id="newsletter-email" type="email" value={subEmail} onChange={(e) => setSubEmail(e.target.value)} disabled={isSubmitting} placeholder="Nhập Gmail của bạn…" />
              <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className="button">
                {isSubmitting ? 'Đang gửi…' : 'Đăng ký →'}
              </button>
            </form>
            {subStatus && <p role="status" style={{ color: subStatus.ok ? '#8fd3b0' : '#ffb4a1' }}>{subStatus.text}</p>}
          </div>
        </div>
        <div className="footer-legal"><span>{copyright}</span><span>Học từ chuyên gia · Tiến bộ mỗi ngày</span></div>
      </footer>
    </div>
  )
}
