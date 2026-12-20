'use client'

import React, { useEffect, useRef } from 'react'
import type { EventEffectsIntensity, EventParticleKind } from '@/lib/eventConcepts'

interface EventCanvasEffectsProps {
  kind: EventParticleKind
  direction: 'fall' | 'rise'
  colors: [string, string, string]
  intensity: EventEffectsIntensity
  /** Ultra-calm edge-weighted layout on LMS dashboard pages */
  isDashboard?: boolean
  /** Render inside a relative preview stage instead of fixed viewport */
  contained?: boolean
  className?: string
}

interface NaturalParticle {
  x: number
  y: number
  /** Base horizontal & vertical terminal velocity */
  vx: number
  vy: number
  /** 0 = far lens mist, 1 = crisp mid plane, 2 = close soft bokeh */
  depth: 0 | 1 | 2
  size: number
  rot: number
  rotSpeed: number
  /** Aerodynamic pitch/flutter angle for petals & leaves */
  flutterPhase: number
  flutterFreq: number
  flutterAmp: number
  pitch: number
  pitchSpeed: number
  alpha: number
  colorIdx: number
  seed: number
  /** Slight natural irregularity ratio */
  aspect: number
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').replace('#', '').trim()
  if (clean.length !== 6) return [255, 255, 255]
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ]
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`
}

function createNaturalParticle(
  w: number,
  h: number,
  kind: EventParticleKind,
  direction: 'fall' | 'rise',
  initialScatter: boolean,
  contained: boolean
): NaturalParticle {
  const r = Math.random()
  // Natural depth distribution: mostly delicate far/mid specks, few soft foreground lens bokeh
  const depth: 0 | 1 | 2 = r < 0.48 ? 0 : r < 0.87 ? 1 : 2
  const scale = contained ? 0.82 : 1
  const isSnow = kind === 'snow' || kind === 'snow_heavy'
  const isPetal = kind === 'blossom' || kind === 'leaf'

  let size: number
  if (isSnow) {
    // Real snow: fine natural flakes (1.4px–7.5px), NOT giant cartoon symbols
    size =
      depth === 0
        ? (1.4 + Math.random() * 1.4) * scale
        : depth === 1
        ? (2.4 + Math.random() * 2.2) * scale
        : (4.6 + Math.random() * 3.2) * scale
  } else if (isPetal) {
    // Organic curved petals & autumn leaves
    size =
      depth === 0
        ? (2.2 + Math.random() * 1.8) * scale
        : depth === 1
        ? (5.2 + Math.random() * 3.2) * scale
        : (7.6 + Math.random() * 3.4) * scale
  } else {
    // Champagne dust, soft embers, subtle silk glints
    size =
      depth === 0
        ? (1.2 + Math.random() * 1.3) * scale
        : depth === 1
        ? (2.2 + Math.random() * 2.0) * scale
        : (4.0 + Math.random() * 2.4) * scale
  }

  // Real terminal velocity scales naturally with depth plane
  const speedBase =
    depth === 0
      ? 0.22 + Math.random() * 0.2
      : depth === 1
      ? 0.45 + Math.random() * 0.34
      : 0.72 + Math.random() * 0.42

  const kindSpeedMul =
    kind === 'snow_heavy'
      ? 1.08
      : kind === 'snow'
      ? 0.78
      : kind === 'blossom'
      ? 0.76
      : kind === 'leaf'
      ? 0.88
      : 0.62

  const vy = (direction === 'rise' ? -1 : 1) * speedBase * kindSpeedMul * (contained ? 0.78 : 1)
  const vx =
    kind === 'snow_heavy'
      ? (0.14 + Math.random() * 0.26) * (depth * 0.28 + 0.55)
      : kind === 'blossom' || kind === 'leaf'
      ? (0.12 + Math.random() * 0.24) * (Math.random() < 0.72 ? 1 : -0.5)
      : (Math.random() - 0.5) * 0.16

  const margin = 20
  const x = Math.random() * (w + margin * 2) - margin
  const y = initialScatter
    ? Math.random() * h
    : direction === 'rise'
    ? h + margin + Math.random() * 28
    : -margin - Math.random() * 28

  const alpha = isSnow
    ? depth === 0
      ? 0.38 + Math.random() * 0.28
      : depth === 1
      ? 0.58 + Math.random() * 0.28
      : 0.34 + Math.random() * 0.22 // foreground lens bokeh stays soft & translucent
    : depth === 0
    ? 0.34 + Math.random() * 0.24
    : depth === 1
    ? 0.62 + Math.random() * 0.26
    : 0.48 + Math.random() * 0.22

  return {
    x,
    y,
    vx,
    vy,
    depth,
    size,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * (isPetal ? 0.022 : 0.008),
    flutterPhase: Math.random() * Math.PI * 2,
    flutterFreq: 0.0008 + Math.random() * 0.0011,
    flutterAmp: isPetal ? 0.55 + Math.random() * 0.55 : 0.16 + Math.random() * 0.24,
    pitch: Math.random() * Math.PI * 2,
    pitchSpeed: 0.012 + Math.random() * 0.022,
    alpha,
    colorIdx: Math.floor(Math.random() * 3),
    seed: Math.random() * 100,
    aspect: 0.78 + Math.random() * 0.36,
  }
}

/**
 * Photographic camera-lens snow particle:
 * Soft bright white core + whisper-thin cool ice-slate rim so it looks completely natural
 * both over dark photography (luminous white snow) and over light white surfaces (delicate frost).
 */
function drawNaturalSnow(
  ctx: CanvasRenderingContext2D,
  p: NaturalParticle,
  tintRgb: [number, number, number],
  alpha: number
) {
  const r = p.size
  if (p.depth === 2) {
    // Out-of-focus foreground snow bokeh (soft optical blur)
    const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.45)
    grad.addColorStop(0, rgba([255, 255, 255], alpha * 0.92))
    grad.addColorStop(0.55, rgba(tintRgb, alpha * 0.45))
    grad.addColorStop(1, rgba(tintRgb, 0))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 1.45, r * 1.45 * p.aspect, 0, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  // Soft icy halo for natural contrast on both dark and light areas
  const outerR = r * 1.65
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR)
  grad.addColorStop(0, rgba([255, 255, 255], alpha))
  grad.addColorStop(0.45, rgba([241, 248, 255], alpha * 0.82))
  grad.addColorStop(0.75, rgba(tintRgb, alpha * 0.34))
  grad.addColorStop(1, rgba(tintRgb, 0))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.ellipse(0, 0, outerR, outerR * (0.86 + (p.aspect - 0.78) * 0.3), 0, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Organic single Vietnamese apricot (hoa mai) or peach (hoa đào) petal.
 * Asymmetric natural curve + subtle translucent gradient + 3D wind tumble.
 */
function drawNaturalPetal(
  ctx: CanvasRenderingContext2D,
  p: NaturalParticle,
  rgb: [number, number, number],
  alpha: number
) {
  const s = p.size
  // 3D tumble squash + natural light reflection as petal turns
  const cosPitch = Math.cos(p.pitch)
  const squash = 0.28 + 0.72 * Math.abs(cosPitch)
  ctx.scale(1, squash)

  const highlight: [number, number, number] = [
    Math.min(255, rgb[0] + 45),
    Math.min(255, rgb[1] + 42),
    Math.min(255, rgb[2] + 35),
  ]
  const shade: [number, number, number] = [
    Math.max(0, rgb[0] - 28),
    Math.max(0, rgb[1] - 32),
    Math.max(0, rgb[2] - 18),
  ]

  const grad = ctx.createLinearGradient(-s * 0.4, -s * 0.9, s * 0.5, s * 0.85)
  grad.addColorStop(0, rgba(cosPitch >= 0 ? highlight : rgb, alpha * 0.94))
  grad.addColorStop(0.55, rgba(rgb, alpha * 0.88))
  grad.addColorStop(1, rgba(shade, alpha * 0.78))
  ctx.fillStyle = grad

  // Asymmetric organic heart-teardrop petal contour (not geometric clipart)
  ctx.beginPath()
  ctx.moveTo(0, s * 0.85)
  ctx.bezierCurveTo(-s * 0.72, s * 0.42, -s * 0.82, -s * 0.48, -s * 0.14, -s * 0.88)
  ctx.quadraticCurveTo(s * 0.04, -s * 0.64, s * 0.22, -s * 0.82)
  ctx.bezierCurveTo(s * 0.84, -s * 0.42, s * 0.64, s * 0.45, 0, s * 0.85)
  ctx.closePath()
  ctx.fill()
}

function drawSoftMote(
  ctx: CanvasRenderingContext2D,
  radius: number,
  rgb: [number, number, number],
  alpha: number
) {
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.8)
  grad.addColorStop(0, rgba([255, 252, 240], alpha * 0.95))
  grad.addColorStop(0.4, rgba(rgb, alpha * 0.6))
  grad.addColorStop(1, rgba(rgb, 0))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, radius * 1.8, 0, Math.PI * 2)
  ctx.fill()
}

function drawNaturalLeaf(
  ctx: CanvasRenderingContext2D,
  p: NaturalParticle,
  rgb: [number, number, number],
  alpha: number
) {
  const s = p.size
  const squash = 0.34 + 0.66 * Math.abs(Math.cos(p.pitch))
  ctx.scale(1, squash)
  const grad = ctx.createLinearGradient(-s, -s, s, s)
  grad.addColorStop(0, rgba([Math.min(255, rgb[0] + 32), Math.min(255, rgb[1] + 24), rgb[2]], alpha * 0.9))
  grad.addColorStop(1, rgba([Math.max(0, rgb[0] - 32), Math.max(0, rgb[1] - 26), Math.max(0, rgb[2] - 10)], alpha * 0.82))
  ctx.fillStyle = grad

  ctx.beginPath()
  ctx.moveTo(0, -s)
  ctx.bezierCurveTo(s * 0.66, -s * 0.45, s * 0.68, s * 0.36, 0, s * 0.95)
  ctx.bezierCurveTo(-s * 0.56, s * 0.32, -s * 0.62, -s * 0.52, 0, -s)
  ctx.closePath()
  ctx.fill()
}

function drawSilkGlint(
  ctx: CanvasRenderingContext2D,
  p: NaturalParticle,
  rgb: [number, number, number],
  alpha: number
) {
  const tilt = Math.cos(p.pitch)
  const w = p.size * 1.7
  const h = Math.max(1.2, p.size * 0.52 * Math.abs(tilt))
  const grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
  grad.addColorStop(0, rgba(rgb, alpha * 0.72))
  grad.addColorStop(
    0.5,
    rgba(
      [Math.min(255, rgb[0] + 70), Math.min(255, rgb[1] + 70), Math.min(255, rgb[2] + 70)],
      alpha * (tilt > 0 ? 0.95 : 0.75)
    )
  )
  grad.addColorStop(1, rgba(rgb, alpha * 0.72))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.5)
  ctx.fill()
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

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const motionMul = reducedMotion ? 0.68 : 1
    const densityMul = reducedMotion ? 0.8 : 1

    const rgbPalette: [
      [number, number, number],
      [number, number, number],
      [number, number, number]
    ] = [hexToRgbTuple(colors[0]), hexToRgbTuple(colors[1]), hexToRgbTuple(colors[2])]

    // Subtle cool snow tint for natural visibility on light & dark surfaces
    const snowRimRgb: [number, number, number] =
      kind === 'snow' || kind === 'snow_heavy'
        ? [
            Math.round((rgbPalette[0][0] + 148) / 2),
            Math.round((rgbPalette[0][1] + 184) / 2),
            Math.round((rgbPalette[0][2] + 220) / 2),
          ]
        : rgbPalette[0]

    let width = 0
    let height = 0
    let dpr = 1
    let particles: NaturalParticle[] = []
    let rafId = 0
    let lastTime = performance.now()
    let paused = document.hidden

    const pointer = { x: -9999, y: -9999, vx: 0, active: false }
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    const desiredCount = (() => {
      const isHeavySnow = kind === 'snow_heavy'
      const isSnow = kind === 'snow'
      if (contained) {
        if (isHeavySnow) return Math.round((intensity === 'festive' ? 78 : 50) * densityMul)
        if (isSnow) return Math.round((intensity === 'festive' ? 48 : 30) * densityMul)
        return Math.round((intensity === 'festive' ? 30 : 18) * densityMul)
      }
      if (isDashboard) {
        // Keep LMS dashboard ultra-calm & unobtrusive
        return Math.round((intensity === 'festive' ? 22 : 13) * densityMul)
      }
      if (isHeavySnow) return Math.round((intensity === 'festive' ? 115 : 72) * densityMul)
      if (isSnow) return Math.round((intensity === 'festive' ? 68 : 42) * densityMul)
      return Math.round((intensity === 'festive' ? 42 : 24) * densityMul)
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
          createNaturalParticle(width, height, kind, direction, true, contained)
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
      pointer.vx = Math.max(-18, Math.min(18, e.clientX - pointer.x)) * 0.08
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

      // Smooth non-harmonic natural wind breeze (never repeats robotically)
      const gust =
        Math.sin(now * 0.00027) * 0.24 +
        Math.cos(now * 0.00063) * 0.12 +
        Math.sin(now * 0.00011) * 0.16

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]

        // Spatial wind eddy so nearby flakes move with gentle organic cohesion
        const eddy =
          Math.sin(now * 0.00035 + p.y * 0.0034 + p.seed * 0.07) * 0.22 +
          Math.cos(now * p.flutterFreq + p.flutterPhase) * p.flutterAmp

        const isPetal = kind === 'blossom' || kind === 'leaf'
        // Petals slow slightly as they glide sideways, just like real falling petals
        const flutterBrake = isPetal ? 0.72 + 0.28 * Math.abs(Math.sin(now * p.flutterFreq + p.flutterPhase)) : 1

        p.x += (p.vx + eddy + gust * (p.depth * 0.3 + 0.35)) * dt
        p.y += p.vy * flutterBrake * dt
        p.rot += (p.rotSpeed + (isPetal ? eddy * 0.015 : 0)) * dt
        p.pitch += p.pitchSpeed * dt

        // Soft ambient air wake around desktop cursor (extremely subtle)
        if (pointer.active && !contained) {
          const dx = p.x - pointer.x
          const dy = p.y - pointer.y
          const distSq = dx * dx + dy * dy
          const radius = 95
          if (distSq > 1 && distSq < radius * radius) {
            const dist = Math.sqrt(distSq)
            const falloff = (radius - dist) / radius
            p.x += ((dx / dist) * 0.28 + pointer.vx * 0.35) * falloff * dt
            p.y += (dy / dist) * 0.16 * falloff * dt
          }
        }

        const pad = 22
        if (direction === 'fall' && p.y > height + pad) {
          particles[i] = createNaturalParticle(width, height, kind, direction, false, contained)
          continue
        }
        if (direction === 'rise' && p.y < -pad) {
          particles[i] = createNaturalParticle(width, height, kind, direction, false, contained)
          continue
        }
        if (p.x < -pad * 1.5) p.x = width + pad
        if (p.x > width + pad * 1.5) p.x = -pad

        // Smooth top/bottom viewport feathering
        const fadeBand = Math.min(64, height * 0.16)
        const vFade =
          p.y < fadeBand
            ? Math.max(0, p.y / fadeBand)
            : p.y > height - fadeBand
            ? Math.max(0, (height - p.y) / fadeBand)
            : 1

        // On LMS dashboard pages, keep center work area extra quiet
        let quietMul = 1
        if (isDashboard && !contained) {
          const distFromCenter = Math.abs(p.x / width - 0.56)
          quietMul = distFromCenter < 0.3 ? 0.32 : 0.68
        }

        const shimmer = 0.82 + 0.18 * Math.sin(now * 0.0018 + p.seed)
        const alpha = p.alpha * vFade * quietMul * shimmer
        if (alpha <= 0.015) continue

        const rgb = rgbPalette[p.colorIdx]

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)

        if (kind === 'snow' || kind === 'snow_heavy') {
          if (kind === 'snow' && p.depth === 0 && p.colorIdx === 2 && p.seed > 78) {
            // Rare warm candlelight dust bokeh in Noel 1
            drawSoftMote(ctx, p.size * 0.9, [253, 224, 138], alpha * 0.72)
          } else {
            drawNaturalSnow(ctx, p, snowRimRgb, alpha)
          }
        } else if (kind === 'blossom') {
          if (p.depth === 0) {
            // Subtle sunlit golden dust motes
            drawSoftMote(ctx, p.size * 0.75, [250, 214, 110], alpha * 0.75)
          } else {
            drawNaturalPetal(ctx, p, rgb, alpha)
          }
        } else if (kind === 'leaf') {
          if (p.depth === 0) {
            drawSoftMote(ctx, p.size * 0.75, [251, 191, 96], alpha * 0.65)
          } else {
            drawNaturalLeaf(ctx, p, rgb, alpha)
          }
        } else if (kind === 'sparkle' || kind === 'diamond') {
          if (p.depth === 1 && p.seed > 62) {
            drawSilkGlint(ctx, p, rgb, alpha * 0.8)
          } else {
            drawSoftMote(ctx, p.size, rgb, alpha)
          }
        } else if (kind === 'star') {
          if (p.depth === 0) {
            drawSoftMote(ctx, p.size * 0.9, rgb, alpha * 0.78)
          } else {
            drawSilkGlint(ctx, p, rgb, alpha * 0.85)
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
