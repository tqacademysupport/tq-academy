'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRole } from '@/context/RoleContext'

export default function Footer() {
  const { settings } = useRole()
  const [subEmail, setSubEmail] = useState('')
  const [subStatus, setSubStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const address =
    settings.contact_address ||
    '123 Đường Tôn Đức Thắng, Quận 1, TP. Hồ Chí Minh, Việt Nam'
  const hotline = settings.contact_hotline || '0853.111.999'
  const email = settings.contact_email || 'daotao@tqacademy.click'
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

  return (
    <footer className="border-t border-black/[0.1] dark:border-white/10 bg-white dark:bg-[#121110]">
      <div className="furniro-container pt-10 lg:pt-12">
        <div className="grid gap-x-8 gap-y-8 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] xl:grid-cols-[minmax(0,21rem)_11rem_12rem_minmax(0,1fr)]">
          {/* Column 1: Brand & Address */}
          <div className="sm:col-span-2 md:col-span-3 xl:col-span-1 xl:pe-6">
            <p className="mb-0 text-xl leading-7 font-bold text-[#000000] dark:text-white">
              TQ Academy.
            </p>
            <address className="mt-4 text-sm leading-6 text-[#898989] not-italic xl:mt-6 space-y-1">
              <span className="block">{address}</span>
              <span className="block">Hotline học vụ: {hotline}</span>
              <span className="block">{email}</span>
            </address>
          </div>

          {/* Column 2: Links */}
          <nav aria-label="Liên kết chính">
            <h2 className="mb-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#9F9F9F]">
              Liên kết
            </h2>
            <ul className="mt-4 mb-0 list-none space-y-3.5 ps-0 xl:mt-6">
              {[
                { label: 'Trang chủ', href: '/' },
                { label: 'Khóa học', href: '/academy' },
                { label: 'Tài liệu', href: '/documents' },
                { label: 'Liên hệ', href: '/contact' },
              ].map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm font-medium text-[#1B2124] dark:text-white no-underline transition-colors hover:text-[#B88E2F]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 3: Academic Help */}
          <nav aria-label="Học vụ">
            <h2 className="mb-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#9F9F9F]">
              Học vụ
            </h2>
            <ul className="mt-4 mb-0 list-none space-y-3.5 ps-0 xl:mt-6">
              {[
                { label: 'Cổng học viên', href: '/login' },
                { label: 'Lịch học trực tuyến', href: '/dashboard/schedule' },
                { label: 'Kho video buổi học', href: '/dashboard/recordings' },
                { label: 'Chính sách bảo mật', href: '/privacy' },
              ].map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm font-medium text-[#1B2124] dark:text-white no-underline transition-colors hover:text-[#B88E2F]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 4: Furniro Underline Newsletter Form */}
          <div className="sm:col-span-2 md:col-span-1">
            <h2 className="mb-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#9F9F9F]">
              Nhận lịch khai giảng
            </h2>
            <div className="mt-4 xl:mt-6">
              <form onSubmit={handleSubscribe} noValidate>
                <div className="flex flex-wrap sm:flex-nowrap items-end gap-3">
                  <label htmlFor="newsletter-email" className="sr-only">
                    Địa chỉ Gmail của bạn
                  </label>
                  <input
                    id="newsletter-email"
                    name="email"
                    type="email"
                    value={subEmail}
                    onChange={(e) => setSubEmail(e.target.value)}
                    disabled={isSubmitting}
                    placeholder="Nhập địa chỉ Gmail của bạn"
                    className="w-full max-w-[14rem] min-w-0 border-0 border-b border-[#333333] dark:border-white bg-transparent px-0 pb-1.5 text-xs sm:text-sm text-[#000000] dark:text-white placeholder:text-[#9F9F9F] focus:border-[#B88E2F] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="shrink-0 cursor-pointer border-0 border-b border-[#333333] dark:border-white bg-transparent px-0 pb-1.5 text-xs font-semibold text-[#000000] dark:text-white uppercase tracking-wider transition-colors hover:border-[#B88E2F] hover:text-[#B88E2F] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? 'ĐANG GỬI...' : 'ĐĂNG KÝ'}
                  </button>
                </div>
                {subStatus && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`mt-2 mb-0 text-xs font-medium ${
                      subStatus.ok ? 'text-[#2EC1AC]' : 'text-[#E97171]'
                    }`}
                  >
                    {subStatus.text}
                  </p>
                )}
              </form>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Rule */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#E5E5E5] dark:border-white/10 py-5 lg:mt-10">
          <p className="mb-0 text-xs sm:text-sm text-[#333333] dark:text-slate-200">{copyright}</p>
          <p className="mb-0 text-xs text-[#9F9F9F]">
            Trung tâm Đào tạo Thực chiến · Hệ thống Học vụ Trực tuyến
          </p>
        </div>
      </div>
    </footer>
  )
}
