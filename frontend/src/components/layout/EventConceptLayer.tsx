'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import EventCanvasEffects from '@/components/layout/EventCanvasEffects'
import {
  EVENT_CONCEPT_PREVIEW_EVENT,
  EVENT_CONCEPT_UPDATED_EVENT,
  applyCustomEventColors,
  parseEventConceptSettings,
  resolveActiveEventConcept,
  sanitizeEventHref,
  type EventConceptSettings,
  type EventParticleKind,
} from '@/lib/eventConcepts'
import './event-concepts.css'

export function EventEmblemSvg({
  kind,
  color = 'currentColor',
  size = 16,
  variant = 0,
}: {
  kind: EventParticleKind
  color?: string
  size?: number
  variant?: number
}) {
  if (kind === 'snow' || kind === 'snow_heavy') {
    if (variant === 1 || kind === 'snow_heavy') {
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
          <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5M4.5 9.5L7 12l-2.5 2.5M19.5 9.5L17 12l2.5 2.5" />
          <circle cx="12" cy="12" r="2.2" fill={color} stroke="none" />
        </svg>
      )
    }
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
        <path d="M12 2.5v19M3.8 7.25l16.4 9.5M20.2 7.25l-16.4 9.5" />
        <path d="M10 4.8L12 6.8l2-2M10 19.2l2-2 2 2" />
      </svg>
    )
  }

  if (kind === 'blossom') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5c1.7 0 2.6 2 2.1 4.2 2-.8 4.2-.2 4.7 1.4.5 1.6-.9 3.1-3.1 3.4 1.5 1.6 1.7 3.8.3 4.8-1.4 1-3.3.1-4-2-.7 2.1-2.6 3-4 2-1.4-1-1.2-3.2.3-4.8-2.2-.3-3.6-1.8-3.1-3.4.5-1.6 2.7-2.2 4.7-1.4C9.4 5.5 10.3 3.5 12 3.5Z"
          fill={color}
          fillOpacity="0.92"
        />
        <circle cx="12" cy="11.8" r="2.1" fill="#FEF08A" />
      </svg>
    )
  }

  if (kind === 'sparkle') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1L12 2Z"
          fill={color}
          fillOpacity="0.92"
        />
      </svg>
    )
  }

  if (kind === 'star') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2.5l2.7 5.7 6.3.9-4.5 4.4 1.1 6.2L12 16.8l-5.6 2.9 1.1-6.2L3 9.1l6.3-.9L12 2.5Z"
          fill={color}
          fillOpacity="0.92"
        />
      </svg>
    )
  }

  if (kind === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l8 9-8 9-8-9 8-9Z" fill={color} fillOpacity="0.9" />
        <path d="M12 7l4.5 5-4.5 5-4.5-5L12 7Z" fill="#FFFFFF" fillOpacity="0.34" />
      </svg>
    )
  }

  if (kind === 'leaf') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M19.5 4.5C13 4.5 6.8 7.6 5.2 14.4c-.3 1.3-.4 2.6-.2 3.8 1.3.2 2.7.1 4-.3 6.6-1.9 10.5-7.4 10.5-13.4Z"
          fill={color}
          fillOpacity="0.88"
        />
        <path d="M5.5 18.5C9 14.5 13 11 18.5 6" stroke="#FFF7ED" strokeWidth="1.2" strokeOpacity="0.65" strokeLinecap="round" />
      </svg>
    )
  }

  return null
}

function isQuietFocusRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/dashboard/exams') ||
    pathname.startsWith('/dashboard/learn') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/maintenance')
  )
}

export default function EventConceptLayer() {
  const pathname = usePathname() || '/'
  const { settings, settingsLoaded, refreshUser } = useRole()
  const [mounted, setMounted] = useState(false)
  const [previewOverride, setPreviewOverride] = useState<EventConceptSettings | null>(null)
  const [savedOverride, setSavedOverride] = useState<EventConceptSettings | null>(null)
  const [ribbonDismissedKey, setRibbonDismissedKey] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Listen to live preview & saved updates from Admin Settings
  useEffect(() => {
    const onPreview = (ev: Event) => {
      const detail = (ev as CustomEvent<EventConceptSettings | null>).detail
      setPreviewOverride(detail || null)
      if (detail) setRibbonDismissedKey(null)
    }
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<EventConceptSettings | null>).detail
      setPreviewOverride(null)
      if (detail) setSavedOverride(detail)
      void refreshUser()
    }
    window.addEventListener(EVENT_CONCEPT_PREVIEW_EVENT, onPreview)
    window.addEventListener(EVENT_CONCEPT_UPDATED_EVENT, onUpdated)
    return () => {
      window.removeEventListener(EVENT_CONCEPT_PREVIEW_EVENT, onPreview)
      window.removeEventListener(EVENT_CONCEPT_UPDATED_EVENT, onUpdated)
    }
  }, [refreshUser])

  const effectiveConfig = useMemo<EventConceptSettings>(() => {
    if (previewOverride) return previewOverride
    if (savedOverride) return savedOverride
    return parseEventConceptSettings(settings)
  }, [previewOverride, savedOverride, settings])

  const activeConcept = useMemo(() => {
    const base = resolveActiveEventConcept(effectiveConfig.concept)
    return applyCustomEventColors(base, effectiveConfig)
  }, [effectiveConfig])

  const isReady = mounted && (settingsLoaded || Boolean(previewOverride) || Boolean(savedOverride))

  // Sync document data-attribute & CSS custom properties cleanly
  useEffect(() => {
    if (!isReady) return
    const root = document.documentElement
    const seasonalOn = activeConcept.id !== 'default'
    root.dataset.eventConcept = activeConcept.id
    if (activeConcept.hasCustomColors) {
      root.dataset.eventCustomColor = '1'
    } else {
      delete root.dataset.eventCustomColor
    }
    if (effectiveConfig.applyGlobalColors && (seasonalOn || activeConcept.hasCustomColors)) {
      root.dataset.eventGlobalColors = '1'
    } else {
      delete root.dataset.eventGlobalColors
    }
    root.style.setProperty('--event-accent', activeConcept.accent)
    root.style.setProperty('--event-accent-strong', activeConcept.accentStrong)
    root.style.setProperty('--event-accent-soft', activeConcept.accentSoft)
    root.style.setProperty('--event-border', activeConcept.border)
    root.style.setProperty('--event-btn-bg', activeConcept.effectiveButton)
    root.style.setProperty('--event-btn-hover', activeConcept.effectiveButtonHover)
    root.style.setProperty('--event-btn-text', activeConcept.effectiveButtonText)
    root.style.setProperty('--event-banner-bg', activeConcept.bannerBg)
    root.style.setProperty('--event-banner-text', activeConcept.bannerText)
    root.style.setProperty('--event-cta-bg', activeConcept.bannerCtaBg)
    root.style.setProperty('--event-cta-text', activeConcept.bannerCtaText)
    root.style.setProperty('--event-hero-bg', activeConcept.heroBg)
    root.style.setProperty('--event-hero-em', activeConcept.heroEmColor)
    root.style.setProperty('--event-hero-tint', activeConcept.heroTint)
    root.style.setProperty('--event-hero-glow', activeConcept.heroGlow)
    root.style.setProperty('--event-hero-screen-bg', activeConcept.heroScreenBg)
    root.style.setProperty('--event-hero-screen-border', activeConcept.heroScreenBorder)
    root.style.setProperty('--event-cta-banner-bg', activeConcept.ctaBannerBg)
  }, [isReady, activeConcept, effectiveConfig.applyGlobalColors])

  const isDashboard = pathname.startsWith('/dashboard')
  const isQuiet = isQuietFocusRoute(pathname)
  const isSeasonalActive = activeConcept.id !== 'default'

  // Effects are strictly controlled ON/OFF by Admin (no end-user mute toggle cluttering taskbars)
  const showCanvasEffects =
    isReady &&
    isSeasonalActive &&
    !isQuiet &&
    effectiveConfig.intensity !== 'off' &&
    activeConcept.particleKind !== 'none'

  const dismissKey = `${activeConcept.id}:${effectiveConfig.bannerText || activeConcept.defaultBannerText}`
  const ribbonText = (effectiveConfig.bannerText || activeConcept.defaultBannerText).trim()
  const ctaLabel = (effectiveConfig.bannerCtaLabel || activeConcept.defaultCtaLabel).trim()
  const ctaHref = sanitizeEventHref(effectiveConfig.bannerCtaHref || activeConcept.defaultCtaHref)

  // Clean slim announcement bar ONLY on Storefront when Admin enables it (never clutters LMS taskbar)
  const showRibbon =
    isReady &&
    (isSeasonalActive || Boolean(effectiveConfig.bannerText.trim())) &&
    effectiveConfig.bannerEnabled &&
    !isDashboard &&
    !isQuiet &&
    Boolean(ribbonText) &&
    ribbonDismissedKey !== dismissKey

  if (!isReady || (!isSeasonalActive && !activeConcept.hasCustomColors)) {
    return null
  }

  const ribbonFg = activeConcept.bannerText

  return (
    <>
      {showRibbon && (
        <aside
          className="tq-event-ribbon"
          aria-label={`Thông báo sự kiện ${activeConcept.label}`}
        >
          <div className="tq-event-ribbon-sheen" aria-hidden="true" />
          <div className="relative mx-auto flex max-w-[1248px] items-center justify-center gap-3 px-10 py-1.5 text-[12px] sm:px-12">
            <span
              className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tracking-wide"
              style={{
                backgroundColor:
                  ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.12)' : 'rgba(17,24,39,0.08)',
                borderColor:
                  ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.22)' : 'rgba(17,24,39,0.15)',
                color: ribbonFg,
              }}
            >
              <EventEmblemSvg kind={activeConcept.particleKind} color={ribbonFg} size={12} />
              <span>{activeConcept.shortTag}</span>
            </span>
            <p className="truncate font-medium tracking-[0.005em]" style={{ color: ribbonFg }}>
              {ribbonText}
            </p>
            {ctaLabel && (
              <Link
                href={ctaHref}
                className="tq-event-ribbon-cta hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              >
                <span>{ctaLabel}</span>
                <span className="tq-event-ribbon-arrow" aria-hidden="true">→</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setRibbonDismissedKey(dismissKey)}
              aria-label="Đóng thông báo sự kiện"
              style={{ color: ribbonFg }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-full opacity-70 hover:opacity-100 hover:bg-black/15 transition-opacity"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
            </button>
          </div>
        </aside>
      )}

      {showCanvasEffects && (
        <EventCanvasEffects
          kind={activeConcept.particleKind}
          direction={activeConcept.particleDirection}
          colors={activeConcept.particleColors}
          intensity={effectiveConfig.intensity}
          isDashboard={isDashboard}
        />
      )}
    </>
  )
}
