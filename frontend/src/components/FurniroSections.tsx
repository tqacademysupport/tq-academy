'use client'

import Image from 'next/image'
import Link from 'next/link'
import { DEFAULT_PUBLIC_UI_CMS, type FeatureGuaranteeItem } from '@/lib/publicUiCms'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'

export function FurniroPageBanner({
  title,
  bannerKey,
  crumbs,
}: {
  title: string
  bannerKey?: 'academyBannerTitle' | 'documentsBannerTitle' | 'contactBannerTitle'
  crumbs: { label: string; href?: string }[]
}) {
  const { cms } = usePublicUiCms()
  const resolvedTitle = (bannerKey && cms[bannerKey]) || title

  return (
    <section className="relative isolate grid h-44 place-items-center overflow-hidden text-center sm:h-52 lg:h-56">
      <Image
        src="/images/furniro/page-banner.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-10 scale-110 object-cover opacity-85"
      />
      <div className="px-5">
        <div className="mx-auto mb-1.5 flex justify-center">
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#FFF3E3] text-[#B88E2F] shadow-xs">
            <span className="material-symbols-outlined text-[18px]">school</span>
          </span>
        </div>
        <h1 className="furniro-h1 mb-0 font-semibold text-[#000000] dark:text-white">
          {resolvedTitle}
        </h1>
        <nav aria-label="Đường dẫn trang" className="mt-1.5">
          <ol className="mb-0 flex list-none flex-wrap items-center justify-center gap-x-1 ps-0 text-xs sm:text-sm text-[#000000] dark:text-slate-200">
            {crumbs.map((crumb, i) => (
              <li key={crumb.label} className="flex items-center gap-1">
                {i > 0 && (
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chevron_right
                  </span>
                )}
                {crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="font-semibold text-[#000000] dark:text-white no-underline hover:text-[#B88E2F] transition-colors"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-normal text-[#4D4D4D] dark:text-slate-300">
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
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
      className="bg-[var(--furniro-highlight)] py-8 lg:py-11 border-t border-black/[0.04] dark:border-white/5"
      aria-label="Cam kết đào tạo TQ Academy"
    >
      <ul className="furniro-container mb-0 grid list-none gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4 ps-0">
        {features.map((f, idx) => (
          <li key={`${f.title}-${idx}`} className="flex items-center gap-3">
            <span
              className="material-symbols-outlined text-[34px] xl:text-[38px] shrink-0 text-[#B88E2F]"
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              {f.icon || 'verified'}
            </span>
            <div className="min-w-0">
              <h2 className="mb-0 text-[0.95rem] xl:text-base leading-[1.35] font-semibold text-[#242424] dark:text-white">
                {f.title}
              </h2>
              <p className="mb-0 text-xs sm:text-[0.8125rem] leading-[1.45] font-medium text-[#7A7A7A] dark:text-slate-400">
                {f.text}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
