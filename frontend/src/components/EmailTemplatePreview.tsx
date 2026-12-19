'use client'

import React from 'react'

export interface EmailTemplatePreviewProps {
  badge?: string
  subject: string
  greeting?: string
  message: string
  calloutTitle?: string
  calloutContent?: string
  otpCode?: string
  ctaLabel?: string
  ctaHref?: string
  recipientEmail?: string
  compact?: boolean
}

/**
 * Renders an exact visual replica of the TQ ACADEMY institutional HTML email
 * (600px editorial card, warm stone outer frame, crisp white header for navy/emerald logo,
 * warm gold accent bar, structured callout, and academic footer).
 */
export default function EmailTemplatePreview({
  badge = 'THÔNG BÁO HỌC VỤ',
  subject,
  greeting,
  message,
  calloutTitle,
  calloutContent,
  otpCode,
  ctaLabel = 'Truy cập Cổng Học viên',
  ctaHref = 'https://tqacademy.click/dashboard',
  recipientEmail,
  compact = false,
}: EmailTemplatePreviewProps) {
  const paragraphs = (message || '')
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  return (
    <div className="rounded-xl border border-outline-variant dark:border-white/10 bg-surface-container-low dark:bg-[#0D131A] p-3 sm:p-5 overflow-hidden">
      {/* Simulated Gmail Envelope Header */}
      <div className="mb-3 rounded-lg bg-white/90 dark:bg-[#141C26] border border-[#E6E1D6] dark:border-white/10 px-3.5 py-2.5 text-xs space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-[#086fb5] dark:text-white truncate">
            {subject || '[TQ ACADEMY] Tiêu đề thư học vụ'}
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 text-[10px] font-semibold text-[#3385F0] dark:text-[#7DB1F5]">
            Xem trước hộp thư đến
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-on-surface-variant dark:text-slate-400">
          <span>
            Từ: <strong className="text-on-surface dark:text-slate-200">TQ ACADEMY</strong>{' '}
            &lt;no-reply@tqacademy.click&gt;
          </span>
          {recipientEmail && (
            <span>
              Đến: <span className="text-on-surface dark:text-slate-200">{recipientEmail}</span>
            </span>
          )}
        </div>
      </div>

      {/* 600px Editorial Email Card */}
      <div className="mx-auto max-w-[600px] overflow-hidden rounded-xl border border-[#E6E1D6] bg-white text-[#1E293B] shadow-xs">
        {/* Top Brand Accent Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#086fb5] via-[#f05a28] to-[#B88E2F]" />

        {/* Light Brand Header (ensures #086fb5 & #f05a28 logo stays razor sharp) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] bg-white px-5 py-4 sm:px-7">
          <img
            src="/tq-academy-header.png"
            alt="TQ ACADEMY"
            className="h-7 sm:h-8 w-auto object-contain"
          />
          <span className="inline-block rounded-full border border-[#E8D5B0] bg-[#FFF8EB] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#9A7320]">
            {badge}
          </span>
        </div>

        {/* Body */}
        <div className={`${compact ? 'px-5 py-5' : 'px-5 py-6 sm:px-7 sm:py-7'} bg-white space-y-4`}>
          <h3 className="text-lg sm:text-[20px] font-bold leading-snug text-[#086fb5]">
            {subject || 'Thông báo từ Ban Đào tạo TQ Academy'}
          </h3>

          {greeting && (
            <p className="text-[14px] leading-relaxed text-[#334155]">{greeting}</p>
          )}

          {paragraphs.length > 0 ? (
            <div className="space-y-3">
              {paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className="text-[14px] leading-[1.7] text-[#334155] whitespace-pre-line"
                >
                  {para}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-[14px] italic text-[#94A3B8]">
              Nội dung chi tiết của email sẽ hiển thị tại đây...
            </p>
          )}

          {otpCode && (
            <div className="rounded-xl border border-[#E5DEC9] bg-[#FAF8F5] px-5 py-4 text-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Mã xác thực bảo mật (6 chữ số)
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.35em] text-[#086fb5]">
                {otpCode}
              </div>
              <div className="mt-1.5 text-[11px] text-[#64748B]">
                Mã có hiệu lực trong 15 phút. Tuyệt đối không chia sẻ mã này cho người khác.
              </div>
            </div>
          )}

          {(calloutTitle || calloutContent) && (
            <div className="rounded-lg border border-[#EAE4D7] border-l-[3px] border-l-[#B88E2F] bg-[#FAF8F5] px-4 py-3.5 space-y-1">
              {calloutTitle && (
                <div className="text-xs font-bold uppercase tracking-wider text-[#9A7320]">
                  {calloutTitle}
                </div>
              )}
              {calloutContent && (
                <div className="text-[13px] leading-relaxed text-[#334155] whitespace-pre-line">
                  {calloutContent}
                </div>
              )}
            </div>
          )}

          {ctaLabel && (
            <div className="pt-2">
              <span
                style={{ color: '#FFFFFF' }}
                className="inline-block rounded-lg bg-[#086fb5] px-5 py-2.5 text-[13px] font-semibold text-white"
              >
                {ctaLabel} →
              </span>
              {ctaHref && (
                <p className="mt-2 text-[11px] text-[#64748B]">
                  Hoặc mở trực tiếp liên kết:{' '}
                  <span className="text-[#086fb5] underline">{ctaHref}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Institutional Footer */}
        <div className="border-t border-[#EFECE6] bg-[#FAF8F5] px-5 py-4 sm:px-7 text-[11px] leading-relaxed text-[#64748B] space-y-1.5">
          <div className="font-bold text-[#086fb5]">
            Trung tâm Đào tạo Thực chiến TQ ACADEMY
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#475569]">
            <span>Trang chủ: tqacademy.click</span>
            <span>·</span>
            <span>Lịch học &amp; Khóa học</span>
            <span>·</span>
            <span>Kho Video &amp; Học liệu</span>
          </div>
          <div className="text-[10.5px] text-[#94A3B8]">
            Email được gửi từ hệ thống học vụ tự động (no-reply@tqacademy.click). Cần hỗ trợ trực tiếp vui lòng phản hồi qua Cổng học viên hoặc trang Liên hệ.
          </div>
        </div>
      </div>
    </div>
  )
}
