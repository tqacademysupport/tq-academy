'use client'

import React, { useEffect, useRef } from 'react'
import type { EventEffectsIntensity, EventParticleKind } from '@/lib/eventConcepts'

interface EventCanvasEffectsProps {
  kind: EventParticleKind
  direction: 'fall' | 'rise'
  colors: [string, string, string]
  intensity: EventEffectsIntensity
  /** Quiet lower-density layout on LMS dashboard pages */
  isDashboard?: boolean
  /** Render inside a relative container (e.g., Admin Settings live preview) instead of fixed viewport */
  contained?: boolean
  className?: string
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  /** 0 = far bokeh, 1 = mid crisp motif, 2 = near hero motif */
  layer: 0 | 1 | 2
  size: number
  rot: number
  rotSpeed: number
  pitch: number
  pitchSpeed: number
  swayPhase: number
  swayFreq: number
  swayAmp: number
  twinklePhase: number
  twinkleSpeed: number
  baseAlpha: number
  colorIdx: number
  subtype: 0 | 1 | 2
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#60a5fa').replace('#', '').trim()
  if (clean.length !== 6) return [96, 165, 250]
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ]
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`
}

function createParticle(
  w: number,
  h: number,
  kind: EventParticleKind,
  direction: 'fall' | 'rise',
  initialScatter: boolean,
  contained: boolean
): Particle {
  const r = Math.random()
  const layer: 0 | 1 | 2 = r < 0.42 ? 0 : r < 0.84 ? 1 : 2
  const scaleMod = contained ? 0.8 : 1

  const baseSize =
    layer === 0
      ? (3.2 + Math.random() * 3.8) * scaleMod
      : layer === 1
      ? (6.5 + Math.random() * 5.2) * scaleMod
      : (10.5 + Math.random() * 5.5) * scaleMod

  const speedBase =
    layer === 0
      ? 0.24 + Math.random() * 0.22
      : layer === 1
      ? 0.48 + Math.random() * 0.36
      : 0.78 + Math.random() * 0.44

  const speedMul =
    kind === 'leaf'
      ? 0.92
      : kind === 'blossom'
      ? 0.86
      : kind === 'snow_heavy'
      ? 1.05
      : kind === 'sparkle'
      ? 0.72
      : kind === 'diamond'
      ? 0.78
      : 0.82

  const vy = (direction === 'rise' ? -1 : 1) * speedBase * speedMul * (contained ? 0.72 : 1)
  const vx =
    kind === 'diamond'
      ? (0.28 + Math.random() * 0.3) * (layer + 0.7) * 0.45
      : kind === 'snow_heavy'
      ? (0.18 + Math.random() * 0.28) * (layer * 0.35 + 0.5)
      : (Math.random() - 0.5) * 0.25

  const margin = 24
  const x = Math.random() * (w + margin * 2) - margin
  const y = initialScatter
    ? Math.random() * h
    : direction === 'rise'
    ? h + margin + Math.random() * 40
    : -margin - Math.random() * 40

  const baseAlpha =
    layer === 0
      ? 0.32 + Math.random() * 0.26
      : layer === 1
      ? 0.56 + Math.random() * 0.28
      : 0.68 + Math.random() * 0.24

  const subtypeRoll = Math.random()
  const subtype: 0 | 1 | 2 = subtypeRoll < 0.45 ? 0 : subtypeRoll < 0.82 ? 1 : 2

  return {
    x,
    y,
    vx,
    vy,
    layer,
    size: baseSize,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * (kind === 'snow' ? 0.012 : 0.022),
    pitch: Math.random() * Math.PI * 2,
    pitchSpeed: 0.014 + Math.random() * 0.024,
    swayPhase: Math.random() * Math.PI * 2,
    swayFreq: 0.0007 + Math.random() * 0.0009,
    swayAmp: (layer === 0 ? 0.14 : layer === 1 ? 0.34 : 0.52) * (kind === 'leaf' ? 1.45 : 1),
    twinklePhase: Math.random() * Math.PI * 2,
    twinkleSpeed: 0.0018 + Math.random() * 0.0026,
    baseAlpha,
    colorIdx: Math.floor(Math.random() * 3),
    subtype,
  }
}

function drawBokehOrb(
  ctx: CanvasRenderingContext2D,
  radius: number,
  rgb: [number, number, number],
  alpha: number
) {
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  grad.addColorStop(0, rgba([255, 255, 255], alpha * 0.95))
  grad.addColorStop(0.35, rgba(rgb, alpha * 0.72))
  grad.addColorStop(1, rgba(rgb, 0))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fill()
}

function drawSnowCrystal(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number,
  detailed: boolean
) {
  // Subtle frost halo so snowflake looks luminous on dark hero AND crisp on white page
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.45)
  halo.addColorStop(0, rgba([255, 255, 255], alpha * 0.55))
  halo.addColorStop(0.55, rgba(rgb, alpha * 0.26))
  halo.addColorStop(1, rgba(rgb, 0))
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(0, 0, size * 1.45, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = rgba(rgb, alpha * 0.92)
  ctx.lineWidth = Math.max(0.95, size * 0.115)
  ctx.lineCap = 'round'

  for (let i = 0; i < 6; i += 1) {
    ctx.save()
    ctx.rotate((i * Math.PI) / 3)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -size)
    ctx.stroke()

    if (detailed) {
      const b1 = -size * 0.56
      const arm1 = size * 0.28
      ctx.beginPath()
      ctx.moveTo(-arm1 * 0.78, b1 - arm1 * 0.62)
      ctx.lineTo(0, b1)
      ctx.lineTo(arm1 * 0.78, b1 - arm1 * 0.62)
      ctx.stroke()

      const b2 = -size * 0.8
      const arm2 = size * 0.17
      ctx.beginPath()
      ctx.moveTo(-arm2 * 0.75, b2 - arm2 * 0.6)
      ctx.lineTo(0, b2)
      ctx.lineTo(arm2 * 0.75, b2 - arm2 * 0.6)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Luminous frost core dot
  ctx.fillStyle = rgba([255, 255, 255], alpha * 0.92)
  ctx.beginPath()
  ctx.arc(0, 0, Math.max(1.2, size * 0.18), 0, Math.PI * 2)
  ctx.fill()
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number,
  pitch: number,
  isSinglePetal: boolean
) {
  const squash = 0.42 + 0.58 * Math.abs(Math.cos(pitch))
  ctx.scale(1, squash)

  if (isSinglePetal) {
    // Graceful curved apricot/peach single petal with soft tonal gradient
    const grad = ctx.createLinearGradient(0, -size, 0, size * 0.8)
    grad.addColorStop(0, rgba([255, 248, 232], alpha * 0.95))
    grad.addColorStop(0.45, rgba(rgb, alpha * 0.92))
    grad.addColorStop(1, rgba([Math.max(0, rgb[0] - 28), Math.max(0, rgb[1] - 32), Math.max(0, rgb[2] - 20)], alpha * 0.86))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(0, size * 0.78)
    ctx.bezierCurveTo(-size * 0.78, size * 0.25, -size * 0.68, -size * 0.72, 0, -size * 0.92)
    ctx.bezierCurveTo(size * 0.68, -size * 0.72, size * 0.78, size * 0.25, 0, size * 0.78)
    ctx.fill()
    return
  }

  // Full 5-petal mai/đào blossom
  const petalR = size * 0.48
  const dist = size * 0.46
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5
    const px = Math.cos(a) * dist
    const py = Math.sin(a) * dist
    const pGrad = ctx.createRadialGradient(px * 0.55, py * 0.55, 0, px, py, petalR * 1.15)
    pGrad.addColorStop(0, rgba([255, 250, 235], alpha * 0.95))
    pGrad.addColorStop(0.65, rgba(rgb, alpha * 0.9))
    pGrad.addColorStop(1, rgba(rgb, alpha * 0.72))
    ctx.fillStyle = pGrad
    ctx.beginPath()
    ctx.arc(px, py, petalR, 0, Math.PI * 2)
    ctx.fill()
  }

  // Warm amber-gold flower center
  ctx.fillStyle = rgba([217, 119, 6], alpha * 0.95)
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = rgba([254, 240, 138], alpha * 0.95)
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.11, 0, Math.PI * 2)
  ctx.fill()
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number
) {
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.6)
  glow.addColorStop(0, rgba(rgb, alpha * 0.45))
  glow.addColorStop(1, rgba(rgb, 0))
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, 0, size * 1.6, 0, Math.PI * 2)
  ctx.fill()

  const inner = size * 0.2
  ctx.fillStyle = rgba(rgb, alpha * 0.94)
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.quadraticCurveTo(inner * 0.6, -inner * 0.6, size, 0)
  ctx.quadraticCurveTo(inner * 0.6, inner * 0.6, 0, size)
  ctx.quadraticCurveTo(-inner * 0.6, inner * 0.6, -size, 0)
  ctx.quadraticCurveTo(-inner * 0.6, -inner * 0.6, 0, -size)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = rgba([255, 255, 255], alpha * 0.95)
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2)
  ctx.fill()
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number
) {
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.55)
  glow.addColorStop(0, rgba(rgb, alpha * 0.42))
  glow.addColorStop(1, rgba(rgb, 0))
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, 0, size * 1.55, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = rgba(rgb, alpha * 0.94)
  ctx.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? size : size * 0.42
    const ang = -Math.PI / 2 + (i * Math.PI) / 5
    const x = Math.cos(ang) * rad
    const y = Math.sin(ang) * rad
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
}

function drawSilkRibbon(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number,
  pitch: number
) {
  const tilt = Math.cos(pitch)
  const w = size * 1.35
  const h = Math.max(1.6, size * 0.46 * Math.abs(tilt))
  const sheen = tilt > 0 ? 0.32 : 0.08
  const grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
  grad.addColorStop(0, rgba(rgb, alpha * 0.85))
  grad.addColorStop(0.5, rgba([Math.min(255, rgb[0] + 65), Math.min(255, rgb[1] + 65), Math.min(255, rgb[2] + 65)], alpha * (0.8 + sheen)))
  grad.addColorStop(1, rgba(rgb, alpha * 0.85))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.45)
  ctx.fill()
}

function drawFacetedDiamond(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number,
  pitch: number
) {
  const w = size * 0.72 * (0.45 + 0.55 * Math.abs(Math.cos(pitch)))
  const h = size * 1.15
  // Left facet (bright specular)
  ctx.fillStyle = rgba([Math.min(255, rgb[0] + 55), Math.min(255, rgb[1] + 55), Math.min(255, rgb[2] + 55)], alpha * 0.92)
  ctx.beginPath()
  ctx.moveTo(0, -h)
  ctx.lineTo(-w, 0)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
  // Right facet (deeper metallic tone)
  ctx.fillStyle = rgba(rgb, alpha * 0.86)
  ctx.beginPath()
  ctx.moveTo(0, -h)
  ctx.lineTo(w, 0)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
}

function drawAutumnLeaf(
  ctx: CanvasRenderingContext2D,
  size: number,
  rgb: [number, number, number],
  alpha: number,
  pitch: number
) {
  const squash = 0.42 + 0.58 * Math.abs(Math.cos(pitch))
  ctx.scale(1, squash)
  const grad = ctx.createLinearGradient(-size, -size, size, size)
  grad.addColorStop(0, rgba([Math.min(255, rgb[0] + 35), Math.min(255, rgb[1] + 30), rgb[2]], alpha * 0.94))
  grad.addColorStop(1, rgba([Math.max(0, rgb[0] - 32), Math.max(0, rgb[1] - 24), Math.max(0, rgb[2] - 12)], alpha * 0.88))
  ctx.fillStyle = grad

  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.bezierCurveTo(size * 0.72, -size * 0.52, size * 0.78, size * 0.35, 0, size)
  ctx.bezierCurveTo(-size * 0.78, size * 0.35, -size * 0.72, -size * 0.52, 0, -size)
  ctx.closePath()
  ctx.fill()

  // Delicate center vein
  ctx.strokeStyle = rgba([255, 247, 237], alpha * 0.5)
  ctx.lineWidth = Math.max(0.8, size * 0.08)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -size * 0.76)
  ctx.lineTo(0, size * 0.92)
  ctx.stroke()
}

export default function EventCanvasEffects({
  kind,
  direction,
  colors,
  intensity,
  isDashboard = false,
  contained = false,
  className = '',
}: EventCanvasEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const colorKey = colors.join('|')

  useEffect(() => {
    if (kind === 'none' || intensity === 'off') return
    if (typeof window === 'undefined') return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const motionMul = reducedMotion ? 0.62 : 1
    const densityMul = reducedMotion ? 0.72 : 1

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rgbPalette: [
      [number, number, number],
      [number, number, number],
      [number, number, number]
    ] = [hexToRgbTuple(colors[0]), hexToRgbTuple(colors[1]), hexToRgbTuple(colors[2])]

    let width = 0
    let height = 0
    let dpr = 1
    let particles: Particle[] = []
    let rafId = 0
    let lastTime = performance.now()
    let paused = document.hidden

    const pointer = { x: -9999, y: -9999, active: false }
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    const desiredCount = (() => {
      const snowHeavyMul = kind === 'snow_heavy' ? 1.52 : 1
      if (contained) return Math.round((intensity === 'festive' ? 42 : 26) * snowHeavyMul * densityMul)
      if (isDashboard) return Math.round((intensity === 'festive' ? 28 : 16) * (kind === 'snow_heavy' ? 1.25 : 1) * densityMul)
      return Math.round((intensity === 'festive' ? 72 : 44) * snowHeavyMul * densityMul)
    })()

    const resize = () => {
      const rect = contained
        ? canvas.parentElement?.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight }
      width = Math.max(120, Math.round(rect?.width || window.innerWidth))
      height = Math.max(100, Math.round(rect?.height || window.innerHeight))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (particles.length === 0) {
        particles = Array.from({ length: desiredCount }, () =>
          createParticle(width, height, kind, direction, true, contained)
        )
      }
    }

    resize()

    const onResize = () => resize()
    const onVisibility = () => {
      paused = document.hidden
      if (!paused) lastTime = performance.now()
    }
    const onPointerMove = (e: PointerEvent) => {
      if (contained) return
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.active = true
    }
    const onPointerLeave = () => {
      pointer.active = false
    }

    window.addEventListener('resize', onResize, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    if (isFinePointer && !contained) {
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    }

    const step = (now: number) => {
      rafId = window.requestAnimationFrame(step)
      if (paused) return

      const dtMs = Math.min(48, Math.max(8, now - lastTime))
      lastTime = now
      const dt = (dtMs / 16.667) * motionMul

      ctx.clearRect(0, 0, width, height)

      // Gentle global wind breeze oscillation
      const breeze = Math.sin(now * 0.00042) * 0.24 + Math.sin(now * 0.00105) * 0.1

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]

        // Organic sinusoidal drift + global wind
        const sway = Math.sin(now * p.swayFreq + p.swayPhase) * p.swayAmp
        p.x += (p.vx + sway + breeze * (p.layer * 0.35 + 0.35)) * dt
        p.y += p.vy * dt
        p.rot += p.rotSpeed * dt
        p.pitch += p.pitchSpeed * dt

        // Soft desktop mouse air-current (subtle, calm deflection)
        if (pointer.active && !contained) {
          const dx = p.x - pointer.x
          const dy = p.y - pointer.y
          const distSq = dx * dx + dy * dy
          const radius = 115
          if (distSq > 1 && distSq < radius * radius) {
            const dist = Math.sqrt(distSq)
            const force = ((radius - dist) / radius) * 0.55 * (p.layer * 0.25 + 0.5)
            p.x += (dx / dist) * force * dt
            p.y += (dy / dist) * force * 0.4 * dt
          }
        }

        // Seamless wrap-around
        const pad = 28
        if (direction === 'fall' && p.y > height + pad) {
          particles[i] = createParticle(width, height, kind, direction, false, contained)
          continue
        }
        if (direction === 'rise' && p.y < -pad) {
          particles[i] = createParticle(width, height, kind, direction, false, contained)
          continue
        }
        if (p.x < -pad * 1.5) p.x = width + pad
        if (p.x > width + pad * 1.5) p.x = -pad

        // Edge fade-in/out vertically so particles never pop abruptly
        const fadeEdge = Math.min(72, height * 0.16)
        const edgeFade =
          p.y < fadeEdge
            ? Math.max(0, p.y / fadeEdge)
            : p.y > height - fadeEdge
            ? Math.max(0, (height - p.y) / fadeEdge)
            : 1

        // On LMS dashboard pages, soften center-reading-column particles slightly
        let dashboardFade = 1
        if (isDashboard && !contained) {
          const centerNorm = Math.abs(p.x / width - 0.55)
          dashboardFade = centerNorm < 0.28 ? 0.45 : 0.78
        }

        const twinkle =
          kind === 'sparkle' || p.layer === 0
            ? 0.55 + 0.45 * Math.sin(now * p.twinkleSpeed + p.twinklePhase)
            : 0.84 + 0.16 * Math.sin(now * p.twinkleSpeed + p.twinklePhase)

        const alpha = p.baseAlpha * edgeFade * dashboardFade * twinkle
        if (alpha <= 0.015) continue

        const rgb = rgbPalette[p.colorIdx]

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)

        if (kind === 'snow' || kind === 'snow_heavy') {
          if (p.layer === 0) {
            const bokehRgb = kind === 'snow_heavy' ? rgbPalette[0] : p.colorIdx === 2 ? rgb : rgbPalette[0]
            drawBokehOrb(ctx, p.size * (kind === 'snow_heavy' ? 1.45 : 1.25), bokehRgb, alpha * 0.9)
          } else if (kind === 'snow_heavy' && p.subtype === 1) {
            // Soft fluffy snow puff with icy luminous rim (distinctive winter storm depth)
            const puffR = p.size * 0.76
            const puffGrad = ctx.createRadialGradient(-puffR * 0.2, -puffR * 0.2, 0, 0, 0, puffR * 1.25)
            puffGrad.addColorStop(0, rgba([255, 255, 255], alpha * 0.98))
            puffGrad.addColorStop(0.55, rgba(rgbPalette[1], alpha * 0.8))
            puffGrad.addColorStop(1, rgba(rgbPalette[0], 0))
            ctx.fillStyle = puffGrad
            ctx.beginPath()
            ctx.arc(0, 0, puffR * 1.25, 0, Math.PI * 2)
            ctx.fill()
          } else {
            const snowRgb =
              kind === 'snow' && p.colorIdx === 2 && p.subtype === 2
                ? rgbPalette[2]
                : rgbPalette[p.colorIdx % 2]
            if (kind === 'snow' && p.colorIdx === 2 && p.subtype === 2) {
              drawFourPointStar(ctx, p.size * 0.68, snowRgb, alpha * 0.88)
            } else {
              drawSnowCrystal(
                ctx,
                p.size * (kind === 'snow_heavy' ? 1.08 : 1),
                snowRgb,
                alpha,
                p.layer === 2 || p.subtype === 0
              )
            }
          }
        } else if (kind === 'blossom') {
          if (p.layer === 0 && p.subtype === 2) {
            drawFourPointStar(ctx, p.size * 0.9, [250, 204, 21], alpha * 0.9)
          } else if (p.layer === 0) {
            drawBokehOrb(ctx, p.size * 1.2, rgb, alpha * 0.8)
          } else {
            drawBlossom(ctx, p.size, rgb, alpha, p.pitch, p.subtype !== 0)
          }
        } else if (kind === 'sparkle') {
          if (p.layer === 0 && p.subtype !== 0) {
            drawBokehOrb(ctx, p.size * 1.5, rgb, alpha * 0.85)
          } else {
            drawFourPointStar(ctx, p.size * 0.92, rgb, alpha)
          }
        } else if (kind === 'star') {
          if (p.layer === 0) {
            drawBokehOrb(ctx, p.size * 1.35, rgb, alpha * 0.8)
          } else if (p.subtype === 1) {
            drawSilkRibbon(ctx, p.size, rgb, alpha * 0.88, p.pitch)
          } else {
            drawFivePointStar(ctx, p.size * 0.78, rgb, alpha)
          }
        } else if (kind === 'diamond') {
          if (p.layer === 0) {
            drawBokehOrb(ctx, p.size * 1.2, rgb, alpha * 0.85)
          } else if (p.subtype === 2) {
            drawFourPointStar(ctx, p.size * 0.72, rgb, alpha * 0.92)
          } else {
            drawFacetedDiamond(ctx, p.size * 0.78, rgb, alpha, p.pitch)
          }
        } else if (kind === 'leaf') {
          if (p.layer === 0) {
            drawBokehOrb(ctx, p.size * 1.25, [251, 191, 36], alpha * 0.72)
          } else {
            drawAutumnLeaf(ctx, p.size * 0.92, rgb, alpha, p.pitch)
          }
        }

        ctx.restore()
      }
    }

    rafId = window.requestAnimationFrame(step)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      if (isFinePointer && !contained) {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerleave', onPointerLeave)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, direction, colorKey, intensity, isDashboard, contained])

  if (kind === 'none' || intensity === 'off') return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        contained
          ? `pointer-events-none absolute inset-0 z-10 ${className}`
          : `tq-event-canvas ${className}`
      }
    />
  )
}
