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
    <section className="tq-hero-surface relative overflow-hidden border-b border-slate-200/85 dark:border-white/10">
      <div className="furniro-container relative py-7 sm:py-8 lg:py-9 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl space-y-2">
          <nav aria-label="Đường dẫn trang">
            <ol className="mb-0 flex list-none flex-wrap items-center gap-1.5 ps-0 text-xs text-slate-500 dark:text-slate-400">
              {crumbs.map((crumb, i) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  {i > 0 && (
                    <span className="text-slate-300 dark:text-slate-600 select-none" aria-hidden="true">
                      /
                    </span>
                  )}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="font-medium text-slate-600 dark:text-slate-300 no-underline hover:text-[#19864C] transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="font-semibold text-[#0F2942] dark:text-white">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          <div className="pt-0.5">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.13em] text-[#19864C]">
              {meta.eyebrow}
            </p>
            <h1 className="mb-0 text-[1.7rem] sm:text-[2rem] lg:text-[2.25rem] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#0F2942] dark:text-white">
              {resolvedTitle}
            </h1>
          </div>

          <p className="mb-0 text-xs sm:text-[0.92rem] leading-[1.6] text-slate-600 dark:text-slate-300">
            {resolvedSubtitle}
          </p>
        </div>

        {/* Right Architectural Academic Stamp */}
        <div className="hidden lg:flex items-center gap-3.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] px-4 py-3 shadow-[0_2px_12px_rgba(15,41,66,0.04)] shrink-0">
          <span className="inline-flex size-10 items-center justify-center rounded-lg bg-[#19864C]/10 dark:bg-[#19864C]/20 border border-[#19864C]/20 text-[#19864C] dark:text-emerald-300">
            <span className="material-symbols-outlined text-[20px]">{meta.stampIcon}</span>
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0F2942] dark:text-white leading-snug">
              {meta.stampTitle}
            </div>
            <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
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
      className="bg-white dark:bg-[#0D1522] py-8 lg:py-10 border-t border-slate-200/85 dark:border-white/10"
      aria-label="Cam kết đào tạo TQ Academy"
    >
      <ul className="furniro-container mb-0 grid list-none gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4 ps-0">
        {features.map((f, idx) => (
          <li
            key={`${f.title}-${idx}`}
            className="flex items-start gap-3.5 rounded-xl border border-slate-200/75 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#131C2B] p-4"
          >
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[#19864C] shadow-2xs">
              <span
                className="material-symbols-outlined text-[21px]"
                aria-hidden="true"
              >
                {f.icon || 'verified'}
              </span>
            </span>
            <div className="min-w-0">
              <h2 className="mb-0.5 text-[0.9rem] leading-[1.35] font-bold text-[#0F2942] dark:text-white">
                {f.title}
              </h2>
              <p className="mb-0 text-xs leading-[1.5] text-slate-500 dark:text-slate-400">
                {f.text}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
