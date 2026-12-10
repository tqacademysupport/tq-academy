'use client'

import Link from 'next/link'
import { DEFAULT_PUBLIC_UI_CMS, type FeatureGuaranteeItem } from '@/lib/publicUiCms'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'

const SUBPAGE_META: Record<
  'academyBannerTitle' | 'documentsBannerTitle' | 'contactBannerTitle',
  {
    eyebrow: string
    subtitle: string
    stampIcon: string
    stampTitle: string
    stampDesc: string
  }
> = {
  academyBannerTitle: {
    eyebrow: 'CHƯƠNG TRÌNH ĐÀO TẠO · TQ ACADEMY',
    subtitle:
      'Lộ trình học trực tuyến theo ca cố định, giảng viên hướng dẫn trực tiếp trên tài khoản thật và lưu trữ 100% video buổi học.',
    stampIcon: 'cast_for_education',
    stampTitle: 'Lớp Live theo ca cố định',
    stampDesc: 'Sửa bài 1-1 & xem lại Recording trọn khóa',
  },
  documentsBannerTitle: {
    eyebrow: 'THƯ VIỆN HỌC THUẬT · TQ ACADEMY',
    subtitle:
      'Hệ thống giáo trình nền tảng, slide thuyết giảng, bài tập thực hành và biểu mẫu tiêu chuẩn biên soạn theo từng học phần.',
    stampIcon: 'library_books',
    stampTitle: 'Học liệu chuẩn hóa theo buổi',
    stampDesc: 'Mở đọc trực tuyến & cập nhật liên tục',
  },
  contactBannerTitle: {
    eyebrow: 'VĂN PHÒNG HỌC VỤ · TQ ACADEMY',
    subtitle:
      'Tư vấn lộ trình học phù hợp, hỗ trợ xếp lịch ca tối và giải đáp trực tiếp các yêu cầu dành cho học viên.',
    stampIcon: 'support_agent',
    stampTitle: 'Hỗ trợ học vụ trực tiếp',
    stampDesc: 'Phản hồi nhanh qua Email & Hotline trung tâm',
  },
}

export function FurniroPageBanner({
  title,
  subtitle,
  bannerKey,
  crumbs,
}: {
  title: string
  subtitle?: string
  bannerKey?: 'academyBannerTitle' | 'documentsBannerTitle' | 'contactBannerTitle'
  crumbs: { label: string; href?: string }[]
}) {
  const { cms } = usePublicUiCms()
  const resolvedTitle = (bannerKey && cms[bannerKey]) || title
  const meta = bannerKey ? SUBPAGE_META[bannerKey] : SUBPAGE_META.contactBannerTitle
  const resolvedSubtitle = subtitle || meta.subtitle

  return (
    <section className="relative overflow-hidden border-b border-[#E6DFD3] dark:border-white/10 bg-[#FAF7F2] dark:bg-[#141311]">
      {/* Subtle warm editorial lighting — zero muddy gray photo blur */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_20%,rgba(184,142,47,0.08),transparent_48%),radial-gradient(circle_at_88%_80%,rgba(16,42,76,0.05),transparent_45%)]"
      />

      <div className="furniro-container relative py-7 sm:py-8 lg:py-9 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl space-y-2">
          <nav aria-label="Đường dẫn trang">
            <ol className="mb-0 flex list-none flex-wrap items-center gap-1.5 ps-0 text-xs text-[#6E6A63] dark:text-slate-400">
              {crumbs.map((crumb, i) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  {i > 0 && (
                    <span className="text-[#B8B0A2] dark:text-slate-600 select-none" aria-hidden="true">
                      /
                    </span>
                  )}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="font-medium text-[#57534E] dark:text-slate-300 no-underline hover:text-[#B88E2F] transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="font-semibold text-[#102A4C] dark:text-white">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          <div className="pt-0.5">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#B88E2F]">
              {meta.eyebrow}
            </p>
            <h1 className="mb-0 text-[1.65rem] sm:text-[1.95rem] lg:text-[2.2rem] font-bold leading-[1.22] tracking-[-0.02em] text-[#102A4C] dark:text-white">
              {resolvedTitle}
            </h1>
          </div>

          <p className="mb-0 text-xs sm:text-[0.9rem] leading-[1.6] text-[#57534E] dark:text-slate-300">
            {resolvedSubtitle}
          </p>
        </div>

        {/* Right Architectural Academic Stamp */}
        <div className="hidden lg:flex items-center gap-3.5 rounded-xl border border-[#E6DFD3] dark:border-white/10 bg-white/90 dark:bg-[#1B1917] px-4 py-3 shadow-[0_2px_12px_rgba(16,42,76,0.04)] shrink-0">
          <span className="inline-flex size-10 items-center justify-center rounded-lg bg-[#FFF8EB] dark:bg-[#2A2215] border border-[#EAD7B3] dark:border-[#B88E2F]/30 text-[#B88E2F]">
            <span className="material-symbols-outlined text-[20px]">{meta.stampIcon}</span>
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#102A4C] dark:text-white leading-snug">
              {meta.stampTitle}
            </div>
            <div className="text-[11.5px] text-[#6E6A63] dark:text-slate-400 mt-0.5">
              {meta.stampDesc}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export function FurniroFeaturesStrip({
  items,
}: {
  items?: FeatureGuaranteeItem[]
}) {
  const hasCustomItems = Boolean(items && items.length > 0)
  const { cms } = usePublicUiCms({ enabled: !hasCustomItems })
  const features = hasCustomItems ? items! : cms.features || DEFAULT_PUBLIC_UI_CMS.features

  return (
    <section
      className="bg-[#FAF7F2] dark:bg-[#141311] py-8 lg:py-10 border-t border-[#E6DFD3] dark:border-white/10"
      aria-label="Cam kết đào tạo TQ Academy"
    >
      <ul className="furniro-container mb-0 grid list-none gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4 ps-0">
        {features.map((f, idx) => (
          <li key={`${f.title}-${idx}`} className="flex items-start gap-3.5">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-[#1D1B18] border border-[#E6DFD3] dark:border-white/10 text-[#B88E2F] shadow-2xs">
              <span
                className="material-symbols-outlined text-[22px]"
                aria-hidden="true"
              >
                {f.icon || 'verified'}
              </span>
            </span>
            <div className="min-w-0">
              <h2 className="mb-0.5 text-[0.925rem] leading-[1.35] font-bold text-[#102A4C] dark:text-white">
                {f.title}
              </h2>
              <p className="mb-0 text-xs leading-[1.5] text-[#6E6A63] dark:text-slate-400">
                {f.text}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
