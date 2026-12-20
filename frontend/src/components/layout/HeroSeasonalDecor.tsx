'use client'

import React from 'react'
import { EVENT_CONCEPTS, type ResolvedEventConceptId } from '@/lib/eventConcepts'

/**
 * Editorial seasonal Hero backdrop layer.
 * Uses real studio-lit seasonal photography (for Noel 1, Noel 2, Tết) with a smooth
 * left-side gradient scrim for razor-sharp typography, replacing robotic SVG clipart.
 */
export default function HeroSeasonalDecor({
  conceptId,
  hasCustomColors = false,
}: {
  conceptId: ResolvedEventConceptId
  hasCustomColors?: boolean
}) {
  if (conceptId === 'default') return null

  const meta = EVENT_CONCEPTS[conceptId]
  const photoUrl = !hasCustomColors ? meta?.heroImage : undefined

  if (photoUrl) {
    return (
      <div className="tq-hero-decor" aria-hidden="true">
        <img
          src={photoUrl}
          alt=""
          className="tq-hero-photo"
          loading="eager"
          decoding="async"
        />
        <div
          className="tq-hero-photo-scrim"
          style={{ background: meta.heroScrim }}
        />
      </div>
    )
  }

  return (
    <div className="tq-hero-decor" aria-hidden="true">
      <div className="tq-hero-aurora" />
    </div>
  )
}
