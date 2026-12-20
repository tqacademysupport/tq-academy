'use client'

import React from 'react'

const LEGACY_HEADER_LOGOS = new Set([
  '/tq-academy-header.svg',
  '/tq-academy-header.png',
  '/tq-academy-logo.png',
  '/logo.png',
])

export function isCustomBrandLogo(url?: string | null): boolean {
  const clean = String(url || '').trim()
  if (!clean) return false
  for (const legacy of LEGACY_HEADER_LOGOS) {
    if (clean === legacy || clean.endsWith(legacy)) return false
  }
  return true
}

export default function TqBrandLogo({
  customLogoUrl,
  variant = 'light',
  size = 'md',
  badge,
  compact = false,
}: {
  customLogoUrl?: string | null
  variant?: 'light' | 'dark' | 'auto'
  size?: 'sm' | 'md' | 'lg'
  badge?: string
  compact?: boolean
}) {
  if (isCustomBrandLogo(customLogoUrl)) {
    const height = size === 'lg' ? 38 : size === 'sm' ? 28 : 34
    return (
      <img
        src={customLogoUrl!}
        alt="TQ Academy"
        style={{ height, width: 'auto' }}
        className="object-contain"
      />
    )
  }

  const markSize = size === 'lg' ? 30 : size === 'sm' ? 22 : 27
  const nameSize = size === 'lg' ? 24 : size === 'sm' ? 18 : 21

  if (compact) {
    return (
      <span
        className="inline-flex items-center justify-center rounded-lg bg-[#0b1c36] px-2 py-1 leading-none select-none"
        aria-hidden="true"
      >
        <span
          className="tq-sf-brand-mark"
          style={{
            color: '#f05a28',
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: '-0.05em',
          }}
        >
          TQ
        </span>
      </span>
    )
  }

  const markColor = variant === 'dark' ? '#ff774e' : '#f05a28'
  const nameClass =
    variant === 'dark'
      ? 'tq-sf-brand-name'
      : variant === 'auto'
      ? 'text-[#0872b6] dark:text-white'
      : 'tq-sf-brand-name'

  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap select-none">
      <span className="inline-flex items-baseline gap-1" style={{ letterSpacing: '-0.04em' }}>
        <span
          className="tq-sf-brand-mark"
          style={{
            color: markColor,
            fontSize: markSize,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: '-0.05em',
          }}
        >
          TQ
        </span>
        <span
          className={nameClass}
          style={{
            color: variant === 'dark' ? '#ffffff' : variant === 'light' ? '#0872b6' : undefined,
            fontSize: nameSize,
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: '-0.03em',
          }}
        >
          Academy
        </span>
      </span>
      {badge && (
        <span className="self-center rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-1.5 py-0.5 text-[10px] font-semibold tracking-normal text-[#075992] dark:text-[#8EC5FF]">
          {badge}
        </span>
      )}
    </span>
  )
}
