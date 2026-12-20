'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import {
  EVENT_CONCEPT_PREVIEW_EVENT,
  EVENT_CONCEPT_UPDATED_EVENT,
  EVENT_EFFECTS_MUTED_KEY,
  applyCustomEventColors,
  parseEventConceptSettings,
  resolveActiveEventConcept,
  sanitizeEventHref,
  type EventConceptSettings,
  type EventParticleKind,
} from '@/lib/eventConcepts'
import './event-concepts.css'

interface ParticleSpec {
  id: number
  leftVw: number
  size: number
  durationSec: number
  delaySec: number
  driftPx: number
  rotMid: number
  rotEnd: number
  opacity: number
  colorIdx: number
  variant: number
}

// Deterministic particle layout so hydration & re-renders never jump.
function buildParticles(count: number, isDashboard: boolean): ParticleSpec[] {
  const list: ParticleSpec[] = []
  const golden = 0.61803398875
  for (let i = 0; i < count; i += 1) {
    const spread = ((i * golden) % 1) * 94 + 3
    const size = 11 + ((i * 7) % 10)
    const durationSec = 11 + ((i * 5) % 10)
    const delaySec = -(((i * 3.7) % durationSec))
    const driftPx = (i % 2 === 0 ? 1 : -1) * (16 + ((i * 9) % 26))
    const rotMid = (i % 2 === 0 ? 1 : -1) * (95 + ((i * 23) % 85))
    const rotEnd = rotMid * 2
    const baseOpacity = isDashboard ? 0.24 + ((i % 3) * 0.05) : 0.42 + ((i % 4) * 0.09)
    list.push({
      id: i,
      leftVw: Number(spread.toFixed(2)),
      size,
      durationSec,
      delaySec: Number(delaySec.toFixed(2)),
      driftPx,
      rotMid,
      rotEnd,
      opacity: Number(baseOpacity.toFixed(2)),
      colorIdx: i % 3,
      variant: i % 2,
    })
  }
  return list
}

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
  if (kind === 'snow') {
    if (variant === 1) {
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill={color} fillOpacity="0.85" />
          <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.2" strokeOpacity="0.45" />
        </svg>
      )
    }
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
        <path d="M10 4.5L12 6.5l2-2M10 19.5l2-2 2 2M4.5 10l2 2-2 2M19.5 10l-2 2 2 2" />
      </svg>
    )
  }

  if (kind === 'blossom') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5c1.7 0 2.6 2 2.1 4.2 2-.8 4.2-.2 4.7 1.4.5 1.6-.9 3.1-3.1 3.4 1.5 1.6 1.7 3.8.3 4.8-1.4 1-3.3.1-4-2-.7 2.1-2.6 3-4 2-1.4-1-1.2-3.2.3-4.8-2.2-.3-3.6-1.8-3.1-3.4.5-1.6 2.7-2.2 4.7-1.4C9.4 5.5 10.3 3.5 12 3.5Z"
          fill={color}
          fillOpacity="0.88"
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
          fillOpacity="0.9"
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
          fillOpacity="0.88"
        />
      </svg>
    )
  }

  if (kind === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l8 9-8 9-8-9 8-9Z" fill={color} fillOpacity="0.85" />
        <path d="M12 7l4.5 5-4.5 5-4.5-5L12 7Z" fill="#FFFFFF" fillOpacity="0.32" />
      </svg>
    )
  }

  if (kind === 'leaf') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M19.5 4.5C13 4.5 6.8 7.6 5.2 14.4c-.3 1.3-.4 2.6-.2 3.8 1.3.2 2.7.1 4-.3 6.6-1.9 10.5-7.4 10.5-13.4Z"
          fill={color}
          fillOpacity="0.85"
        />
        <path d="M5.5 18.5C9 14.5 13 11 18.5 6" stroke="#FFF7ED" strokeWidth="1.2" strokeOpacity="0.6" strokeLinecap="round" />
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
  const [effectsMuted, setEffectsMuted] = useState(false)
  const [ribbonDismissedKey, setRibbonDismissedKey] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
    try {
      setEffectsMuted(localStorage.getItem(EVENT_EFFECTS_MUTED_KEY) === '1')
    } catch {}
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
    root.dataset.eventConcept = activeConcept.id
    if (activeConcept.hasCustomColors && Boolean(effectiveConfig.primaryColor)) {
      root.dataset.eventCustomColor = '1'
    } else {
      delete root.dataset.eventCustomColor
    }
    root.style.setProperty('--event-accent', activeConcept.accent)
    root.style.setProperty('--event-accent-strong', activeConcept.accentStrong)
    root.style.setProperty('--event-accent-soft', activeConcept.accentSoft)
    root.style.setProperty('--event-border', activeConcept.border)
    root.style.setProperty('--event-banner-bg', activeConcept.bannerBg)
    root.style.setProperty('--event-banner-text', activeConcept.bannerText)
    root.style.setProperty('--event-cta-bg', activeConcept.bannerCtaBg)
    root.style.setProperty('--event-cta-text', activeConcept.bannerCtaText)
    root.style.setProperty('--event-hero-bg', activeConcept.heroBg)
    root.style.setProperty('--event-hero-em', activeConcept.heroEmColor)
    root.style.setProperty('--event-hero-tint', activeConcept.heroTint)
  }, [isReady, activeConcept, effectiveConfig.primaryColor])

  const isDashboard = pathname.startsWith('/dashboard')
  const isQuiet = isQuietFocusRoute(pathname)
  const isSeasonalActive = activeConcept.id !== 'default'
  const showTopHairline = isReady && !isQuiet && (isSeasonalActive || activeConcept.hasCustomColors)

  const particleCount = useMemo(() => {
    if (!isReady || !isSeasonalActive || isQuiet || effectsMuted) return 0
    if (effectiveConfig.intensity === 'off' || activeConcept.particleKind === 'none') return 0
    if (effectiveConfig.intensity === 'festive') {
      return isDashboard ? 12 : 22
    }
    return isDashboard ? 7 : 13
  }, [isReady, isSeasonalActive, isQuiet, effectsMuted, effectiveConfig.intensity, activeConcept.particleKind, isDashboard])

  const particles = useMemo(
    () => (particleCount > 0 ? buildParticles(particleCount, isDashboard) : []),
    [particleCount, isDashboard]
  )

  const dismissKey = `${activeConcept.id}:${effectiveConfig.bannerText || activeConcept.defaultBannerText}`
  const ribbonText = (effectiveConfig.bannerText || activeConcept.defaultBannerText).trim()
  const ctaLabel = (effectiveConfig.bannerCtaLabel || activeConcept.defaultCtaLabel).trim()
  const ctaHref = sanitizeEventHref(effectiveConfig.bannerCtaHref || activeConcept.defaultCtaHref)

  const showRibbon =
    isReady &&
    (isSeasonalActive || Boolean(effectiveConfig.bannerText.trim())) &&
    effectiveConfig.bannerEnabled &&
    !isDashboard &&
    !isQuiet &&
    Boolean(ribbonText) &&
    ribbonDismissedKey !== dismissKey

  const toggleMuteEffects = () => {
    setEffectsMuted((prev) => {
      const next = !prev
      try {
        localStorage.setItem(EVENT_EFFECTS_MUTED_KEY, next ? '1' : '0')
      } catch {}
      return next
    })
  }

  if (!isReady || (!isSeasonalActive && !activeConcept.hasCustomColors)) {
    return null
  }

  const ribbonFg = activeConcept.bannerText

  return (
    <>
      {/* Subtle 3px seasonal hairline along top viewport edge */}
      {showTopHairline && <div className="tq-event-hairline" aria-hidden="true" />}

      {/* Slim seasonal announcement bar on Storefront pages */}
      {showRibbon && (
        <aside
          className="tq-event-ribbon"
          aria-label={`Thông báo sự kiện ${activeConcept.label}`}
        >
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide"
                style={{
                  backgroundColor:
                    ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.16)' : 'rgba(17,24,39,0.12)',
                  color: ribbonFg,
                }}
              >
                <EventEmblemSvg kind={activeConcept.particleKind} color={ribbonFg} size={13} />
                <span>{activeConcept.shortTag}</span>
              </span>
              <p className="truncate font-medium" style={{ color: ribbonFg }}>
                {ribbonText}
              </p>
              {ctaLabel && (
                <Link
                  href={ctaHref}
                  className="tq-event-ribbon-cta hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                >
                  <span>{ctaLabel}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {effectiveConfig.intensity !== 'off' && (
                <button
                  type="button"
                  onClick={toggleMuteEffects}
                  title={effectsMuted ? 'Bật hiệu ứng sự kiện' : 'Tắt hiệu ứng rơi'}
                  style={{ color: ribbonFg }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium opacity-85 hover:opacity-100 hover:bg-black/10 transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {effectsMuted ? 'visibility_off' : 'auto_awesome'}
                  </span>
                  <span className="hidden md:inline">
                    {effectsMuted ? 'Bật hiệu ứng' : 'Tắt hiệu ứng'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setRibbonDismissedKey(dismissKey)}
                aria-label="Ẩn thanh thông báo sự kiện"
                style={{ color: ribbonFg }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md opacity-80 hover:opacity-100 hover:bg-black/10 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* GPU-composited ambient particles (pointer-events-none) */}
      {particles.length > 0 && (
        <div className="tq-event-particles" aria-hidden="true">
          {particles.map((p) => {
            const color = activeConcept.particleColors[p.colorIdx]
            const style = {
              '--p-x': `${p.leftVw}vw`,
              '--p-drift': `${p.driftPx}px`,
              '--p-rot-mid': `${p.rotMid}deg`,
              '--p-rot-end': `${p.rotEnd}deg`,
              '--p-opacity': String(p.opacity),
              animationDuration: `${p.durationSec}s`,
              animationDelay: `${p.delaySec}s`,
            } as React.CSSProperties
            return (
              <span
                key={`${activeConcept.id}-${p.id}`}
                className={`tq-event-particle ${
                  activeConcept.particleDirection === 'rise' ? 'is-rising' : ''
                }`}
                style={style}
              >
                <EventEmblemSvg
                  kind={activeConcept.particleKind}
                  color={color}
                  size={p.size}
                  variant={p.variant}
                />
              </span>
            )
          })}
        </div>
      )}
    </>
  )
}
