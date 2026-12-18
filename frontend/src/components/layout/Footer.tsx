'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRole } from '@/context/RoleContext'
import '@/components/store/store.css'

export default function Footer() {
  const { settings } = useRole()
  const [subEmail, setSubEmail] = useState('')
  const [subStatus, setSubStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const logoSrc = settings?.ui_logo || '/tq-academy-header.svg'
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
    { title: 'Khám phá', links: [['Tất cả khóa học', '/academy'], ['Giỏ hàng', '/cart'], ['Tài liệu', '/documents'], ['Về trung tâm', '/about'], ['Liên hệ', '/contact']] },
    { title: 'Cổng học viên', links: [['Đăng nhập', '/login'], ['Lịch học', '/dashboard/schedule'], ['Video buổi học', '/dashboard/recordings'], ['Điều khoản', '/terms'], ['Bảo mật', '/privacy']] },
  ]

  return (
    <footer className="tqs tqs-footer">
      <div className="tqs-footer-grid">
        <div>
          <h2>TQ Academy</h2>
          <p>Học có lộ trình. Tiến bộ mỗi ngày.</p>
          {(address || hotline || email) && (
            <ul>
              {address && <li>{address}</li>}
              {hotline && <li>Hotline: <a href={`tel:${hotline.replace(/[^\d+]/g, '')}`}>{hotline}</a></li>}
              {email && <li><a href={`mailto:${email}`}>{email}</a></li>}
            </ul>
          )}
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2>{column.title}</h2>
            <ul>
              {column.links.map(([label, href]) => (
                <li key={href}><Link href={href}>{label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
        <div>
          <h2>Nhận lịch khai giảng</h2>
          <form onSubmit={handleSubscribe} noValidate className="flex gap-2">
            <label htmlFor="newsletter-email" className="sr-only">Địa chỉ Gmail của bạn</label>
            <input
              id="newsletter-email"
              type="email"
              value={subEmail}
              onChange={(e) => setSubEmail(e.target.value)}
              disabled={isSubmitting}
              placeholder="Nhập Gmail của bạn…"
            />
            <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className="tqs-btn">
              {isSubmitting ? 'Đang gửi…' : 'Đăng ký'}
            </button>
          </form>
          {subStatus && (
            <p role="status" style={{ marginTop: 8, color: subStatus.ok ? '#8fd3b0' : '#ffb4a1' }}>{subStatus.text}</p>
          )}
        </div>
      </div>
      <div className="tqs-footer-legal">{copyright}</div>
    </footer>
  )
}
