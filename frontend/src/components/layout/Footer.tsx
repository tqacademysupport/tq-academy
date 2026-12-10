'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRole } from '@/context/RoleContext'

export default function Footer() {
  const { settings } = useRole()
  const [subEmail, setSubEmail] = useState('')
  const [subStatus, setSubStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const logoSrc = settings?.ui_logo || '/tq-academy-header.svg'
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
    <footer className="border-t border-slate-200/90 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0B111B]">
      <div className="furniro-container pt-11 lg:pt-14">
        <div className="grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_10.5rem_11.5rem_minmax(0,1.3fr)]">
          {/* Column 1: Brand & Verified Office Info */}
          <div className="sm:col-span-2 lg:col-span-1 lg:pe-4">
            <Link href="/" className="inline-flex items-center no-underline">
              <img
                src={logoSrc}
                alt="TQ Academy"
                className="h-8 w-auto object-contain dark:bg-white dark:px-2 dark:py-1 dark:rounded-md"
              />
            </Link>
            <p className="mt-3.5 mb-0 text-xs sm:text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
              Hệ thống đào tạo thực chiến theo lịch cố định, sửa bài trực tiếp 1–1 cùng giảng viên và lưu trữ trọn bộ video buổi học 24/7.
            </p>
            <address className="mt-4 text-xs sm:text-[13px] leading-6 text-slate-600 dark:text-slate-400 not-italic space-y-1.5">
              <span className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#19864C] mt-0.5 shrink-0">
                  location_on
                </span>
                <span>{address}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#102A4C] dark:text-sky-400 shrink-0">
                  call
                </span>
                <span>
                  Hotline học vụ: <strong className="text-[#0F2942] dark:text-white">{hotline}</strong>
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#19864C] shrink-0">
                  mail
                </span>
                <span>{email}</span>
              </span>
            </address>
          </div>

          {/* Column 2: Navigation */}
          <nav aria-label="Điều hướng">
            <h2 className="mb-0 text-[11px] font-bold uppercase tracking-[0.12em] text-[#102A4C] dark:text-slate-300">
              Điều hướng
            </h2>
            <ul className="mt-4 mb-0 list-none space-y-3 ps-0">
              {[
                { label: 'Trang chủ', href: '/' },
                { label: 'Khóa học & Lịch học', href: '/academy' },
                { label: 'Thư viện Học liệu', href: '/documents' },
                { label: 'Liên hệ Học vụ', href: '/contact' },
              ].map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm font-medium text-slate-600 dark:text-slate-300 no-underline transition-colors hover:text-[#19864C]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 3: Student Portal */}
          <nav aria-label="Cổng học viên">
            <h2 className="mb-0 text-[11px] font-bold uppercase tracking-[0.12em] text-[#102A4C] dark:text-slate-300">
              Cổng học viên
            </h2>
            <ul className="mt-4 mb-0 list-none space-y-3 ps-0">
              {[
                { label: 'Đăng nhập lớp học', href: '/login' },
                { label: 'Thời khóa biểu ca tối', href: '/dashboard/schedule' },
                { label: 'Kho video buổi học', href: '/dashboard/recordings' },
                { label: 'Chính sách bảo mật', href: '/privacy' },
              ].map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm font-medium text-slate-600 dark:text-slate-300 no-underline transition-colors hover:text-[#19864C]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 4: Clean Academic Newsletter Card */}
          <div className="sm:col-span-2 lg:col-span-1">
            <div className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,41,66,0.03)]">
              <h2 className="mb-1 text-xs font-bold uppercase tracking-[0.1em] text-[#19864C]">
                Nhận lịch khai giảng mới
              </h2>
              <p className="mb-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Để lại Gmail để nhận thông báo lịch mở ca học mới và tài liệu nhập môn miễn phí.
              </p>
              <form onSubmit={handleSubscribe} noValidate>
                <div className="flex flex-col sm:flex-row gap-2">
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
                    placeholder="Nhập Gmail của bạn..."
                    className="h-10 flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] px-3 text-xs sm:text-[13px] text-[#0F2942] dark:text-white placeholder:text-slate-400 focus:border-[#102A4C] focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="h-10 shrink-0 cursor-pointer rounded-lg bg-[#102A4C] hover:bg-[#163863] px-4 text-xs font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ color: '#FFFFFF' }}
                  >
                    {isSubmitting ? 'Đang gửi...' : 'Đăng ký'}
                  </button>
                </div>
                {subStatus && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`mt-2.5 mb-0 text-xs font-medium ${
                      subStatus.ok ? 'text-[#19864C]' : 'text-rose-600'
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
        <div className="mt-9 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-200/85 dark:border-white/10 py-5">
          <p className="mb-0 text-xs text-slate-600 dark:text-slate-400">{copyright}</p>
          <p className="mb-0 text-xs font-medium text-slate-500 dark:text-slate-400">
            Trung tâm Đào tạo Thực chiến · Hệ thống Học vụ Trực tuyến
          </p>
        </div>
      </div>
    </footer>
  )
}
