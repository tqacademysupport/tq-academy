'use client'

import React, { useEffect, useRef, useState } from 'react'
import { EVENT_CONCEPTS, type ResolvedEventConceptId } from '@/lib/eventConcepts'

const DEFAULT_BURST_COLORS = ['#0872b6', '#f59e0b', '#10b981', '#ef4444', '#6366f1', '#ec4899']

interface ConfettiPiece {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  rot: number
  rotSpeed: number
  pitch: number
  pitchSpeed: number
  color: string
  shape: 'ribbon' | 'circle' | 'star'
  alpha: number
}

function getActiveBurstPalette(customColors?: string[]): string[] {
  if (customColors && customColors.length >= 2) return customColors
  if (typeof document !== 'undefined') {
    const id = document.documentElement.dataset.eventConcept as ResolvedEventConceptId | undefined
    if (id && id !== 'default' && EVENT_CONCEPTS[id]) {
      const meta = EVENT_CONCEPTS[id]
      return [
        meta.accent,
        meta.buttonBg,
        meta.heroEmColor,
        ...meta.particleColors,
        '#ffffff',
      ]
    }
  }
  return DEFAULT_BURST_COLORS
}

/**
 * Rare-tier physics-driven Canvas celebration burst (checkout paid / certificate issued / Admin test).
 * Uses real gravity, air drag & 3D ribbon flutter, auto-cleans cleanly after ~2.6s,
 * and stays silent when prefers-reduced-motion is enabled.
 */
export default function CelebrationBurst({
  active = false,
  triggerKey = 0,
  colors,
}: {
  active?: boolean
  triggerKey?: number
  colors?: string[]
}) {
  const [runId, setRunId] = useState(0)
  const activeFiredRef = useRef(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!active || activeFiredRef.current) return
    activeFiredRef.current = true
    setRunId((n) => n + 1)
  }, [active])

  useEffect(() => {
    if (triggerKey > 0) setRunId((n) => n + 1)
  }, [triggerKey])

  useEffect(() => {
    if (runId === 0 || typeof window === 'undefined') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced && triggerKey === 0) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const palette = getActiveBurstPalette(colors)
    const originX = width * 0.5
    const originY = height * 0.32
    const pieces: ConfettiPiece[] = []

    const count = 64
    for (let i = 0; i < count; i += 1) {
      const spreadAngle = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84
      const speed = 5.5 + Math.random() * 9.5
      const shapeRoll = Math.random()
      pieces.push({
        x: originX + (Math.random() - 0.5) * 48,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 2.4,
        w: 6 + Math.random() * 6,
        h: 3.5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.22,
        pitch: Math.random() * Math.PI * 2,
        pitchSpeed: 0.1 + Math.random() * 0.16,
        color: palette[i % palette.length],
        shape: shapeRoll < 0.62 ? 'ribbon' : shapeRoll < 0.84 ? 'circle' : 'star',
        alpha: 1,
      })
    }

    const startTime = performance.now()
    let lastTime = startTime
    let rafId = 0

    const draw = (now: number) => {
      const elapsed = now - startTime
      if (elapsed > 2600) {
        ctx.clearRect(0, 0, width, height)
        setRunId(0)
        return
      }

      const dt = Math.min(40, Math.max(8, now - lastTime)) / 16.667
      lastTime = now
      ctx.clearRect(0, 0, width, height)

      const fadeProgress = elapsed > 1700 ? Math.max(0, 1 - (elapsed - 1700) / 900) : 1

      for (const p of pieces) {
        p.vx *= Math.pow(0.985, dt)
        p.vy = p.vy * Math.pow(0.99, dt) + 0.27 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.rotSpeed * dt
        p.pitch += p.pitchSpeed * dt

        const alpha = p.alpha * fadeProgress
        if (alpha <= 0.02) continue

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color

        if (p.shape === 'ribbon') {
          const h = Math.max(1.4, p.h * Math.abs(Math.cos(p.pitch)))
          ctx.beginPath()
          ctx.roundRect(-p.w / 2, -h / 2, p.w, h, 1.5)
          ctx.fill()
        } else if (p.shape === 'circle') {
          ctx.beginPath()
          ctx.arc(0, 0, p.h * 0.6, 0, Math.PI * 2)
          ctx.fill()
        } else {
          const r = p.w * 0.52
          ctx.beginPath()
          ctx.moveTo(0, -r)
          ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r, 0)
          ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r)
          ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r, 0)
          ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }

      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [runId, colors])

  if (runId === 0) return null

  return <canvas ref={canvasRef} className="tq-celebration-canvas" aria-hidden="true" />
}
