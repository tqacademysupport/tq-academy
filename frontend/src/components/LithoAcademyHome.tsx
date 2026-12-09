'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ScrollSmoother } from 'gsap/ScrollSmoother'
import { SplitText } from 'gsap/SplitText'
import { useRole } from '@/context/RoleContext'
import './litho-home.css'

gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText)

const SHAPE_URLS = [
  // 0: Pavilion — Hero
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261127_083329_68b0ca3f-6258-4754-9fba-bd40cf713b1a.png&w=1200&q=90',
  // 1: Ribbed Dome — Chương trình
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261127_083327_11ed27de-4ed3-4b0e-84f7-b730a41b8777.png&w=1200&q=90',
  // 2: Ionic Column — Đội ngũ / Học viện
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261127_083329_f17edee0-14be-4e87-9f31-f75cf8a6157b.png&w=1200&q=90',
] as const

interface SampledCloud {
  positions: Float32Array
  normals: Float32Array
}

interface CourseApiItem {
  id?: string
  title?: string
  instructor?: string
  status?: string
  type?: string
}

interface GuildEntry {
  title: string
  meta: string
  href: string
}

const CRAFT_COLUMNS = [
  {
    index: '01',
    title: 'Lớp học trực tiếp',
    items: [
      { label: 'Lịch học cố định theo ca', href: '/dashboard/schedule' },
      { label: 'Xếp lớp theo trình độ', href: '/academy' },
      { label: 'Giảng viên kèm sát', href: '/academy' },
    ],
  },
  {
    index: '02',
    title: 'Tư liệu & Ghi hình',
    items: [
      { label: 'Kho tài liệu học thuật', href: '/documents' },
      { label: 'Video ghi hình buổi học', href: '/dashboard/recordings' },
      { label: 'Giáo trình thực tế', href: '/documents' },
    ],
  },
  {
    index: '03',
    title: 'Quản lý chuyên cần',
    items: [
      { label: 'Xin nghỉ có phép trực tuyến', href: '/dashboard/attendance' },
      { label: 'Giảng viên xác nhận nhanh', href: '/dashboard/attendance' },
      { label: 'Theo dõi tiến độ học', href: '/dashboard' },
    ],
  },
  {
    index: '04',
    title: 'Thông báo Gmail',
    items: [
      { label: 'Nhắc lịch học mỗi sáng', href: '/dashboard/notifications' },
      { label: 'Thông báo mở lớp mới', href: '/dashboard/notifications' },
      { label: 'Đăng nhập học viên', href: '/login' },
    ],
  },
] as const

const DEFAULT_GUILD_ENTRIES: GuildEntry[] = [
  { title: 'Lâm Trần Quân', meta: 'Giảng viên', href: '/academy' },
  { title: 'ADS Facebook', meta: 'Thực chiến', href: '/academy' },
  { title: 'Ads TikTok', meta: 'Chuyên sâu', href: '/academy' },
  { title: 'Reup Live TikTok', meta: 'Vận hành', href: '/academy' },
  { title: 'Kho Tài liệu', meta: 'Học thuật', href: '/documents' },
  { title: 'Video Recording', meta: 'Xem lại', href: '/dashboard/recordings' },
  { title: 'Lịch học & Ca học', meta: 'Quản lý', href: '/dashboard/schedule' },
  { title: 'Điểm danh & Nghỉ phép', meta: 'Xác nhận', href: '/dashboard/attendance' },
  { title: 'Thông báo Gmail', meta: 'Học vụ', href: '/dashboard/notifications' },
  { title: 'Giáo trình theo lớp', meta: 'Cập nhật', href: '/documents' },
  { title: 'Cố vấn chuyên môn', meta: 'Đồng hành', href: '/academy' },
  { title: 'Lộ trình học viên', meta: 'Bài bản', href: '/academy' },
]

// ============================================================================
// Image Loading, LITHO Sampling Algorithm & 3D Architectural Fallbacks
// ============================================================================

function loadImageWithTimeout(url: string, timeoutMs = 3400): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false
    const img = new Image()
    img.crossOrigin = 'anonymous'

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    const timer = window.setTimeout(() => finish(null), timeoutMs)
    img.onload = () => finish(img)
    img.onerror = () => finish(null)
    img.src = url
  })
}

function boxBlur2D(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const temp = new Float32Array(width * height)
  const out = new Float32Array(width * height)
  const r = Math.max(1, radius)

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width
    let sum = 0
    let count = 0
    for (let x = 0; x <= Math.min(r, width - 1); x++) {
      sum += src[row + x]
      count++
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum / count
      const addIdx = x + r + 1
      if (addIdx < width) {
        sum += src[row + addIdx]
        count++
      }
      const remIdx = x - r
      if (remIdx >= 0) {
        sum -= src[row + remIdx]
        count--
      }
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0
    let count = 0
    for (let y = 0; y <= Math.min(r, height - 1); y++) {
      sum += temp[y * width + x]
      count++
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / count
      const addY = y + r + 1
      if (addY < height) {
        sum += temp[addY * width + x]
        count++
      }
      const remY = y - r
      if (remY >= 0) {
        sum -= temp[remY * width + x]
        count--
      }
    }
  }

  return out
}

function normalizeAndPlaceCloud(
  rawPositions: Float32Array,
  count: number,
  mode: 'width' | 'height',
  targetSize: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number
): SampledCloud {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity

  for (let i = 0; i < count; i++) {
    const x = rawPositions[i * 3]
    const y = rawPositions[i * 3 + 1]
    const z = rawPositions[i * 3 + 2]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }

  const cx = (minX + maxX) * 0.5
  const cy = (minY + maxY) * 0.5
  const cz = (minZ + maxZ) * 0.5
  const spanX = Math.max(maxX - minX, 0.001)
  const spanY = Math.max(maxY - minY, 0.001)
  const scale = targetSize / (mode === 'width' ? spanX : spanY)

  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)

  for (let i = 0; i < count; i++) {
    const lx = (rawPositions[i * 3] - cx) * scale
    const ly = (rawPositions[i * 3 + 1] - cy) * scale
    const lz = (rawPositions[i * 3 + 2] - cz) * scale

    positions[i * 3] = lx + offsetX
    positions[i * 3 + 1] = ly + offsetY
    positions[i * 3 + 2] = lz + offsetZ

    const len = Math.hypot(lx, ly, lz) || 1
    normals[i * 3] = lx / len
    normals[i * 3 + 1] = ly / len
    normals[i * 3 + 2] = lz / len
  }

  return { positions, normals }
}

function buildProceduralPavilion(count: number, offsetY: number): SampledCloud {
  const raw = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const r = Math.random()
    let x = 0
    let y = 0
    let z = 0

    if (r < 0.24) {
      // Stepped stylobate plinth (3 steps)
      const step = Math.floor(Math.random() * 3)
      const halfW = 6.5 - step * 0.28
      const halfD = 2.6 - step * 0.16
      const onEdge = Math.random() < 0.65
      if (onEdge) {
        const side = Math.floor(Math.random() * 4)
        if (side === 0) {
          x = (Math.random() * 2 - 1) * halfW
          z = halfD
        } else if (side === 1) {
          x = (Math.random() * 2 - 1) * halfW
          z = -halfD
        } else if (side === 2) {
          x = -halfW
          z = (Math.random() * 2 - 1) * halfD
        } else {
          x = halfW
          z = (Math.random() * 2 - 1) * halfD
        }
      } else {
        x = (Math.random() * 2 - 1) * halfW
        z = (Math.random() * 2 - 1) * halfD
      }
      y = -2.8 + step * 0.32 + (Math.random() - 0.5) * 0.12
    } else if (r < 0.66) {
      // 6 fluted classical columns
      const colIdx = Math.floor(Math.random() * 6)
      const colX = -5.0 + colIdx * 2.0
      const rowZ = Math.random() < 0.72 ? 1.5 : -1.5
      const h = Math.random() * 4.2
      const angle = Math.random() * Math.PI * 2
      const flute = 1 + 0.06 * Math.cos(angle * 16)
      const taper = 1 - (h / 4.2) * 0.14
      const rad = 0.34 * taper * flute
      x = colX + Math.cos(angle) * rad
      y = -1.85 + h
      z = rowZ + Math.sin(angle) * rad
    } else if (r < 0.82) {
      // Entablature / architrave & cornice
      const halfW = 6.2
      const halfD = 2.2
      x = (Math.random() * 2 - 1) * halfW
      y = 2.35 + Math.random() * 0.78
      z = (Math.random() < 0.7 ? 1 : -1) * (1.5 + Math.random() * 0.65)
      if (Math.random() < 0.3) {
        z = (Math.random() * 2 - 1) * halfD
      }
    } else {
      // Triangular classical pediment
      const u = Math.random() * 2 - 1 // -1..1
      const peakH = 1.95 * (1 - Math.abs(u))
      const onSlope = Math.random() < 0.68
      x = u * 6.45
      y = 3.12 + (onSlope ? peakH + (Math.random() - 0.5) * 0.14 : Math.random() * peakH)
      z = (Math.random() * 2 - 1) * 1.9
    }

    raw[i * 3] = x
    raw[i * 3 + 1] = y
    raw[i * 3 + 2] = z
  }

  return normalizeAndPlaceCloud(raw, count, 'width', 13, 0, offsetY, 0)
}

function buildProceduralDome(count: number): SampledCloud {
  const raw = new Float32Array(count * 3)
  const ribs = 16
  for (let i = 0; i < count; i++) {
    const r = Math.random()
    let x = 0
    let y = 0
    let z = 0

    if (r < 0.45) {
      // Ribbed dome ribs (high density along 16 architectural arches)
      const ribIdx = Math.floor(Math.random() * ribs)
      const phi = (ribIdx / ribs) * Math.PI * 2 + (Math.random() - 0.5) * 0.06
      const theta = 0.14 + Math.random() * (Math.PI * 0.5 - 0.14)
      const radius = 5.4 + 0.16 * Math.cos(theta * 2)
      x = Math.sin(theta) * Math.cos(phi) * radius
      y = Math.cos(theta) * radius * 0.88 + 0.6
      z = Math.sin(theta) * Math.sin(phi) * radius
    } else if (r < 0.74) {
      // Dome shell with subtle coffer rings
      const phi = Math.random() * Math.PI * 2
      const theta = Math.acos(0.02 + Math.random() * 0.94)
      const ringBoost = 1 + 0.03 * Math.sin(theta * 24)
      const radius = 5.32 * ringBoost
      x = Math.sin(theta) * Math.cos(phi) * radius
      y = Math.cos(theta) * radius * 0.88 + 0.6
      z = Math.sin(theta) * Math.sin(phi) * radius
    } else if (r < 0.93) {
      // Cylindrical drum & colonnade base
      const phi = Math.random() * Math.PI * 2
      const isPillar = Math.random() < 0.55
      const snappedPhi = isPillar
        ? (Math.floor(Math.random() * ribs) / ribs) * Math.PI * 2 + (Math.random() - 0.5) * 0.09
        : phi
      const rad = isPillar ? 5.45 : 5.15
      x = Math.cos(snappedPhi) * rad
      y = -2.2 + Math.random() * 2.85
      z = Math.sin(snappedPhi) * rad
    } else {
      // Oculus ring & lantern crown
      const phi = Math.random() * Math.PI * 2
      const rad = 0.85 + Math.random() * 0.42
      x = Math.cos(phi) * rad
      y = 5.15 + Math.random() * 0.65
      z = Math.sin(phi) * rad
    }

    raw[i * 3] = x
    raw[i * 3 + 1] = y
    raw[i * 3 + 2] = z
  }

  return normalizeAndPlaceCloud(raw, count, 'width', 12, 0, 0.25, 0)
}

function buildProceduralColumn(count: number, offsetX: number): SampledCloud {
  const raw = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const r = Math.random()
    let x = 0
    let y = 0
    let z = 0

    if (r < 0.14) {
      // Attic molded plinth & torus base
      const tier = Math.random()
      if (tier < 0.45) {
        const half = 1.65
        x = (Math.random() * 2 - 1) * half
        y = -5.2 + Math.random() * 0.55
        z = (Math.random() * 2 - 1) * half
      } else {
        const phi = Math.random() * Math.PI * 2
        const h = Math.random() * 0.85
        const bulge = 1.38 + 0.18 * Math.sin(h * Math.PI * 2.4)
        x = Math.cos(phi) * bulge
        y = -4.65 + h
        z = Math.sin(phi) * bulge
      }
    } else if (r < 0.72) {
      // Tall fluted Ionic shaft (24 flutes, slight entasis)
      const h = Math.random() * 7.6
      const t = h / 7.6
      const phi = Math.random() * Math.PI * 2
      const flute = 1 - 0.08 * Math.pow(Math.abs(Math.sin(phi * 12)), 0.7)
      const entasis = 1.12 - t * 0.15 + Math.sin(t * Math.PI) * 0.04
      const rad = entasis * flute
      x = Math.cos(phi) * rad
      y = -3.8 + h
      z = Math.sin(phi) * rad
    } else if (r < 0.92) {
      // Twin spiral Ionic volutes (left and right scrolls)
      const side = Math.random() < 0.5 ? -1 : 1
      const spiralT = Math.random() * Math.PI * 4.4
      const rad = 0.78 * (1 - spiralT / (Math.PI * 5.2))
      x = side * (1.25 + Math.cos(spiralT) * rad * 0.95)
      y = 4.15 + Math.sin(spiralT) * rad * 0.95
      z = (Math.random() * 2 - 1) * 0.95
    } else {
      // Abacus & echinus crown
      const halfX = 1.95
      const halfZ = 1.35
      x = (Math.random() * 2 - 1) * halfX
      y = 4.68 + Math.random() * 0.55
      z = (Math.random() * 2 - 1) * halfZ
    }

    raw[i * 3] = x
    raw[i * 3 + 1] = y
    raw[i * 3 + 2] = z
  }

  return normalizeAndPlaceCloud(raw, count, 'height', 10.5, offsetX, -0.1, 0)
}

function sampleImageToCloud(
  img: HTMLImageElement,
  count: number,
  shapeIndex: number,
  isMobile: boolean
): SampledCloud | null {
  try {
    const maxDim = 680
    const scaleDown = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const W = Math.max(32, Math.round(img.naturalWidth * scaleDown))
    const H = Math.max(32, Math.round(img.naturalHeight * scaleDown))

    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null

    ctx.drawImage(img, 0, 0, W, H)
    const { data } = ctx.getImageData(0, 0, W, H)

    const total = W * H
    const lum = new Float32Array(total)
    const mask = new Float32Array(total)
    let foregroundCount = 0

    for (let i = 0; i < total; i++) {
      const p = i * 4
      const r = data[p]
      const g = data[p + 1]
      const b = data[p + 2]
      lum[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255
      if (r - b > 20 && r > 80) {
        mask[i] = 1
        foregroundCount++
      }
    }

    if (foregroundCount < 250) return null

    const R = Math.max(2, Math.round(W / 400))
    const blurredLum = boxBlur2D(lum, W, H, R)
    const blurredMask = boxBlur2D(mask, W, H, R)

    const cdf = new Float64Array(total)
    let accum = 0

    for (let i = 0; i < total; i++) {
      if (mask[i] > 0.5) {
        const l = lum[i]
        const edge = Math.abs(l - blurredLum[i])
        const rim = Math.max(0, 1 - blurredMask[i])
        const w = 0.06 + Math.pow(l, 3) * 0.5 + Math.min(edge * 30, 4) + rim * 3.5
        accum += w
      }
      cdf[i] = accum
    }

    if (accum <= 0) return null

    const raw = new Float32Array(count * 3)
    const invW = 1 / W
    const invH = 1 / H

    for (let i = 0; i < count; i++) {
      const target = Math.random() * accum
      let lo = 0
      let hi = total - 1
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (cdf[mid] < target) lo = mid + 1
        else hi = mid
      }

      const px = (lo % W) + (Math.random() - 0.5)
      const py = Math.floor(lo / W) + (Math.random() - 0.5)

      // Map image pixel to 3D space with sculptural luminance depth relief
      const nx = px * invW - 0.5
      const ny = 0.5 - py * invH
      const depthRelief = (blurredLum[lo] - 0.42) * 0.34
      const radialCurve = Math.max(0, 1 - (nx * nx + ny * ny) * 2.4) * 0.14
      const nz = depthRelief + radialCurve + (Math.random() - 0.5) * 0.025

      raw[i * 3] = nx * (W / H)
      raw[i * 3 + 1] = ny
      raw[i * 3 + 2] = nz
    }

    if (shapeIndex === 0) {
      // Pavilion — width 13, floating subtly above hero title
      return normalizeAndPlaceCloud(raw, count, 'width', 13, 0, isMobile ? 1.35 : 1.15, 0)
    }
    if (shapeIndex === 1) {
      // Ribbed Dome — width 12, centered
      return normalizeAndPlaceCloud(raw, count, 'width', 12, 0, 0.2, 0)
    }
    // Ionic Column — height 10.5, standing on right
    return normalizeAndPlaceCloud(raw, count, 'height', 10.5, isMobile ? 0.9 : 3.25, -0.1, 0)
  } catch {
    return null
  }
}

function shuffleFirstShape(cloud: SampledCloud, count: number) {
  const { positions, normals } = cloud
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const i3 = i * 3
    const j3 = j * 3

    const px = positions[i3]
    const py = positions[i3 + 1]
    const pz = positions[i3 + 2]
    positions[i3] = positions[j3]
    positions[i3 + 1] = positions[j3 + 1]
    positions[i3 + 2] = positions[j3 + 2]
    positions[j3] = px
    positions[j3 + 1] = py
    positions[j3 + 2] = pz

    const nx = normals[i3]
    const ny = normals[i3 + 1]
    const nz = normals[i3 + 2]
    normals[i3] = normals[j3]
    normals[i3 + 1] = normals[j3 + 1]
    normals[i3 + 2] = normals[j3 + 2]
    normals[j3] = nx
    normals[j3 + 1] = ny
    normals[j3 + 2] = nz
  }
}

function createGlowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(217, 184, 146, 0.34)')
    grad.addColorStop(0.35, 'rgba(196, 122, 82, 0.14)')
    grad.addColorStop(1, 'rgba(18, 15, 11, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

// ============================================================================
// GLSL Shaders (LITHO Morph Point Cloud + Ambient Dust + Dark Grain Pass)
// ============================================================================

const POINT_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTarget1;
  attribute vec3 aTarget2;
  attribute vec3 aNormal;
  attribute vec3 aRandom;

  uniform float uTime;
  uniform float uProgress;
  uniform float uIntro;
  uniform vec3 uMouse;
  uniform float uMouseActive;
  uniform float uPixelRatio;
  uniform float uSize;

  varying vec3 vWorldPos;
  varying float vViewZ;
  varying float vBurst;
  varying float vMouseInf;
  varying float vSeed;

  void main() {
    float t = clamp(uProgress * 1.999, 0.0, 1.999);
    float seg = floor(t);
    float f = fract(t);
    float eased = smoothstep(0.0, 1.0, f);

    vec3 pos = seg < 0.5
      ? mix(position, aTarget1, eased)
      : mix(aTarget1, aTarget2, eased);

    // Burst wave peaks mid-transition between architectures
    float vawe = sin(f * 3.14159265);
    float burst = pow(vawe, 3.0);
    float burstScale = 0.55 + aRandom.x * 0.9;

    vec3 explodeDir = normalize(aNormal + (aRandom - 0.5) * 0.9);
    pos += explodeDir * (burst * 6.0 * burstScale);
    pos += vec3(
      sin(aRandom.x * 21.0 + uTime * 0.8),
      cos(aRandom.y * 21.0 + uTime * 0.7),
      sin(aRandom.z * 21.0 + uTime * 0.9)
    ) * (burst * 5.0 * 0.24);

    // Intro condensation from space into Pavilion
    float introSpread = pow(1.0 - clamp(uIntro, 0.0, 1.0), 2.2);
    pos += explodeDir * introSpread * (8.5 + aRandom.y * 6.5);

    // Subtle idle shimmer
    float phase = uTime * (0.55 + aRandom.z * 0.55) + aRandom.x * 6.2831853;
    pos.x += sin(phase) * 0.032;
    pos.y += cos(phase * 0.92 + aRandom.y * 6.2831853) * 0.032;
    pos.z += sin(phase * 0.78) * 0.024;

    // Cursor repulsion & luminous bloom
    vec2 toCursor = pos.xy - uMouse.xy;
    float dist = length(toCursor);
    float influence = (1.0 - smoothstep(0.0, 2.75, dist)) * uMouseActive;
    vec2 pushDir = dist > 0.0001 ? (toCursor / dist) : vec2(0.0, 1.0);
    pos.xy += pushDir * influence * (0.72 + aRandom.x * 0.55);
    pos.z += influence * 0.65;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float distAtten = 27.0 / max(-mvPosition.z, 1.5);
    float baseSize = mix(1.05, 2.15, aRandom.y);

    gl_PointSize = clamp(
      (baseSize + influence * 2.2 + burst * 0.9) * distAtten * uPixelRatio * uSize,
      1.0,
      15.0
    );
    gl_Position = projectionMatrix * mvPosition;

    vWorldPos = pos;
    vViewZ = mvPosition.z;
    vBurst = burst;
    vMouseInf = influence;
    vSeed = aRandom.z;
  }
`

const POINT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uIntro;

  varying vec3 vWorldPos;
  varying float vViewZ;
  varying float vBurst;
  varying float vMouseInf;
  varying float vSeed;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float circle = smoothstep(0.5, 0.14, d);
    if (circle < 0.01) discard;

    float n = noise3D(vWorldPos * 0.34 + vec3(0.0, uTime * 0.08, uTime * 0.06));
    vec3 colorTerracotta = vec3(0.7686, 0.4784, 0.3216); // #c47a52
    vec3 colorSand = vec3(0.8510, 0.7216, 0.5725);       // #d9b892
    vec3 colorCream = vec3(0.9569, 0.9255, 0.8863);      // #f4ece2

    vec3 col = mix(colorTerracotta, colorSand, smoothstep(0.22, 0.78, n));
    col = mix(col, colorCream, vMouseInf * 0.55 + vSeed * 0.08);

    float depthFade = smoothstep(-32.0, -5.0, vViewZ);
    float burstFade = 1.0 - vBurst * 0.36;
    float introFade = smoothstep(0.0, 0.85, uIntro);
    float alpha = circle * depthFade * burstFade * introFade * 0.92;

    gl_FragColor = vec4(col, alpha);
  }
`

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.25 + aPhase) * 0.4;
    p.x += cos(uTime * 0.18 + aPhase * 1.3) * 0.35;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp((aScale * 18.0 / max(-mvPosition.z, 2.0)) * uPixelRatio, 1.0, 6.0);
    gl_Position = projectionMatrix * mvPosition;
    vAlpha = 0.2 + 0.22 * sin(uTime * 0.9 + aPhase);
  }
`

const DUST_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float mask = smoothstep(0.5, 0.08, d);
    if (mask < 0.01) discard;
    vec3 col = vec3(0.8510, 0.7216, 0.5725);
    gl_FragColor = vec4(col, mask * vAlpha);
  }
`

const GRAIN_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uBg: { value: new THREE.Color('#120f0b') },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec3 uBg;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453123);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      float darkMask = 1.0 - smoothstep(0.03, 0.26, luma);

      vec2 grainCoord = floor(vUv * uResolution * 0.65);
      float g = rand(grainCoord + fract(uTime * 0.17));
      float sparkle = step(0.985, rand(grainCoord * 0.5 + floor(uTime * 6.0) * 0.13));

      vec3 warmTint = vec3(0.851, 0.722, 0.573);
      col = mix(uBg, col, smoothstep(0.0, 0.04, length(col - uBg) + luma));
      col += (g - 0.5) * 0.042 * darkMask;
      col += sparkle * warmTint * 0.085 * darkMask;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
}

// ============================================================================
// Main Component
// ============================================================================

export default function LithoAcademyHome() {
  const { user } = useRole()
  const [menuOpen, setMenuOpen] = useState(false)
  const [liveCourses, setLiveCourses] = useState<CourseApiItem[]>([])

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasHostRef = useRef<HTMLDivElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const loaderRef = useRef<HTMLDivElement>(null)
  const loaderBrandRef = useRef<HTMLDivElement>(null)
  const counterRef = useRef<HTMLDivElement>(null)
  const loaderBarRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const smoothWrapperRef = useRef<HTMLDivElement>(null)
  const smoothContentRef = useRef<HTMLDivElement>(null)
  const titleWrapRef = useRef<HTMLDivElement>(null)
  const heroTitleRef = useRef<HTMLHeadingElement>(null)
  const subtitleRef = useRef<HTMLParagraphElement>(null)
  const heroActionsRef = useRef<HTMLDivElement>(null)
  const craftMarqueeRef = useRef<HTMLDivElement>(null)
  const guildRow0Ref = useRef<HTMLDivElement>(null)
  const guildRow1Ref = useRef<HTMLDivElement>(null)
  const guildRow2Ref = useRef<HTMLDivElement>(null)
  const smootherInstanceRef = useRef<ScrollSmoother | null>(null)

  const portalHref = user ? '/dashboard' : '/login'
  const portalLabel = user ? 'Cổng học viên' : 'Đăng nhập'

  // Softly fetch real courses from /api/courses to enrich Guild marquee tracks
  useEffect(() => {
    let active = true
    const loadCourses = async () => {
      try {
        const res = await fetch('/api/courses', { cache: 'no-store' })
        if (!res.ok) return
        const payload = await res.json()
        const items: CourseApiItem[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : []
        if (active && items.length > 0) {
          setLiveCourses(items.filter((c) => !c.status || c.status === 'active').slice(0, 8))
        }
      } catch {
        // Fallback quietly to default academic entries
      }
    }
    loadCourses()
    return () => {
      active = false
    }
  }, [])

  const guildRows = useMemo(() => {
    const courseEntries: GuildEntry[] = liveCourses
      .filter((c) => Boolean(c.title?.trim()))
      .map((c) => ({
        title: c.title!.trim(),
        meta: c.instructor?.trim() ? `GV. ${c.instructor.trim()}` : 'Khóa học',
        href: '/academy',
      }))

    const merged: GuildEntry[] = []
    const seen = new Set<string>()
    for (const entry of [...courseEntries, ...DEFAULT_GUILD_ENTRIES]) {
      const key = entry.title.toLocaleLowerCase('vi')
      if (!seen.has(key)) {
        seen.add(key)
        merged.push(entry)
      }
    }

    const row0: GuildEntry[] = []
    const row1: GuildEntry[] = []
    const row2: GuildEntry[] = []
    merged.forEach((item, idx) => {
      if (idx % 3 === 0) row0.push(item)
      else if (idx % 3 === 1) row1.push(item)
      else row2.push(item)
    })

    // Ensure every row has at least 4 distinct items for wide viewports
    const padRow = (row: GuildEntry[], fallbackOffset: number) => {
      const out = [...row]
      let cursor = fallbackOffset
      while (out.length < 5) {
        out.push(DEFAULT_GUILD_ENTRIES[cursor % DEFAULT_GUILD_ENTRIES.length])
        cursor++
      }
      return out
    }

    return [padRow(row0, 0), padRow(row1, 4), padRow(row2, 8)] as const
  }, [liveCourses])

  const scrollToSection = useCallback((selector: string) => {
    setMenuOpen(false)
    const target = document.querySelector(selector) as HTMLElement | null
    if (!target) return
    if (smootherInstanceRef.current) {
      smootherInstanceRef.current.scrollTo(target, true, 'top top')
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // GSAP Dropdown animation
  useEffect(() => {
    const el = dropdownRef.current
    if (!el) return
    const items = el.querySelectorAll('.litho-dropdown-item')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    gsap.killTweensOf(el)
    gsap.killTweensOf(items)

    if (menuOpen) {
      if (reducedMotion) {
        gsap.set(el, { height: 'auto', opacity: 1 })
        gsap.set(items, { y: 0, opacity: 1 })
      } else {
        gsap.to(el, {
          height: 'auto',
          opacity: 1,
          duration: 0.45,
          ease: 'power3.out',
        })
        gsap.fromTo(
          items,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.36, stagger: 0.045, ease: 'power2.out', delay: 0.06 }
        )
      }
    } else {
      gsap.to(el, {
        height: 0,
        opacity: 0,
        duration: reducedMotion ? 0 : 0.32,
        ease: 'power2.inOut',
      })
    }
  }, [menuOpen])

  // Escape closes dropdown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Main WebGL + GSAP + Cursor + FitTitle lifecycle
  useEffect(() => {
    const root = rootRef.current
    const host = canvasHostRef.current
    if (!root || !host) return

    let isDisposed = false
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const isMobile = window.innerWidth <= 768
    const POINT_COUNT = isMobile ? 25000 : 60000

    // Save body/html styles to cleanly restore on route change
    const prevHtmlScrollBehavior = document.documentElement.style.scrollBehavior
    const prevBodyBg = document.body.style.backgroundColor
    const prevBodyCursor = document.body.style.cursor
    const prevBodyOverflow = document.body.style.overflow

    document.documentElement.style.scrollBehavior = 'auto'
    document.body.style.backgroundColor = '#120f0b'
    if (isFinePointer && !reducedMotion) {
      document.body.style.cursor = 'none'
    }

    // ------------------------------------------------------------------------
    // 1. Fit single-line hero title dynamically to viewport width (max 26% vh)
    // ------------------------------------------------------------------------
    const fitTitle = () => {
      const titleEl = heroTitleRef.current
      const wrapEl = titleWrapRef.current
      if (!titleEl || !wrapEl) return
      const availWidth = wrapEl.clientWidth
      if (availWidth <= 0) return

      const maxByHeight = Math.max(36, Math.floor(window.innerHeight * 0.26))
      titleEl.style.fontSize = '100px'
      const measured = titleEl.scrollWidth
      if (measured > 0) {
        const fitted = Math.floor((availWidth / measured) * 100 * 0.992)
        const clamped = Math.max(26, Math.min(fitted, maxByHeight))
        titleEl.style.fontSize = `${clamped}px`
      }
    }

    fitTitle()

    // ------------------------------------------------------------------------
    // 2. Three.js Scene, Camera, Renderer, Post-processing Grain
    // ------------------------------------------------------------------------
    let renderer: THREE.WebGLRenderer | null = null
    let composer: EffectComposer | null = null
    let pointGeometry: THREE.BufferGeometry | null = null
    let pointMaterial: THREE.ShaderMaterial | null = null
    let dustGeometry: THREE.BufferGeometry | null = null
    let dustMaterial: THREE.ShaderMaterial | null = null
    let dustPoints: THREE.Points | null = null
    let glowSprite: THREE.Sprite | null = null
    let glowTexture: THREE.CanvasTexture | null = null
    let glowMaterial: THREE.SpriteMaterial | null = null
    let grainPass: ShaderPass | null = null
    let rafId = 0

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#120f0b')

    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      200
    )
    camera.position.set(0, 0, reducedMotion ? 12 : 60)

    const scrollState = { progress: 0 }
    const mouseNdc = { x: 0, y: 0, tx: 0, ty: 0, active: 0 }
    const raycaster = new THREE.Raycaster()
    const rayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
    const rayHit = new THREE.Vector3()
    const smoothWorldMouse = new THREE.Vector3(0, 0, 0)

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      })
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      renderer.setPixelRatio(dpr)
      renderer.setSize(window.innerWidth, window.innerHeight)
      renderer.setClearColor(0x120f0b, 1)
      host.innerHTML = ''
      host.appendChild(renderer.domElement)

      composer = new EffectComposer(renderer)
      const renderPass = new RenderPass(scene, camera)
      composer.addPass(renderPass)

      grainPass = new ShaderPass(GRAIN_SHADER)
      grainPass.uniforms.uResolution.value.set(
        window.innerWidth * dpr,
        window.innerHeight * dpr
      )
      composer.addPass(grainPass)

      // 700 ambient background dust motes
      const DUST_COUNT = 700
      const dustPositions = new Float32Array(DUST_COUNT * 3)
      const dustScales = new Float32Array(DUST_COUNT)
      const dustPhases = new Float32Array(DUST_COUNT)

      for (let i = 0; i < DUST_COUNT; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * 34
        dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 24
        dustPositions[i * 3 + 2] = -14 + Math.random() * 20
        dustScales[i] = 0.7 + Math.random() * 1.8
        dustPhases[i] = Math.random() * Math.PI * 2
      }

      dustGeometry = new THREE.BufferGeometry()
      dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
      dustGeometry.setAttribute('aScale', new THREE.BufferAttribute(dustScales, 1))
      dustGeometry.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1))

      dustMaterial = new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX_SHADER,
        fragmentShader: DUST_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: dpr },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })

      dustPoints = new THREE.Points(dustGeometry, dustMaterial)
      scene.add(dustPoints)

      // Desktop cursor warm light glow sprite
      if (isFinePointer && !reducedMotion) {
        glowTexture = createGlowTexture()
        glowMaterial = new THREE.SpriteMaterial({
          map: glowTexture,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0,
        })
        glowSprite = new THREE.Sprite(glowMaterial)
        glowSprite.scale.set(5.2, 5.2, 1)
        scene.add(glowSprite)
      }
    } catch {
      // If WebGL is unavailable, page content still renders cleanly
    }

    const mountPointCloud = (clouds: [SampledCloud, SampledCloud, SampledCloud]) => {
      if (isDisposed || !renderer) return
      const [shape0, shape1, shape2] = clouds
      shuffleFirstShape(shape0, POINT_COUNT)

      const randoms = new Float32Array(POINT_COUNT * 3)
      for (let i = 0; i < POINT_COUNT * 3; i++) {
        randoms[i] = Math.random()
      }

      pointGeometry = new THREE.BufferGeometry()
      pointGeometry.setAttribute('position', new THREE.BufferAttribute(shape0.positions, 3))
      pointGeometry.setAttribute('aTarget1', new THREE.BufferAttribute(shape1.positions, 3))
      pointGeometry.setAttribute('aTarget2', new THREE.BufferAttribute(shape2.positions, 3))
      pointGeometry.setAttribute('aNormal', new THREE.BufferAttribute(shape0.normals, 3))
      pointGeometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3))

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      pointMaterial = new THREE.ShaderMaterial({
        vertexShader: POINT_VERTEX_SHADER,
        fragmentShader: POINT_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uIntro: { value: reducedMotion ? 1 : 0 },
          uMouse: { value: new THREE.Vector3(0, 0, 0) },
          uMouseActive: { value: 0 },
          uPixelRatio: { value: dpr },
          uSize: { value: isMobile ? 0.92 : 1.0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })

      const points = new THREE.Points(pointGeometry, pointMaterial)
      points.frustumCulled = false
      scene.add(points)
    }

    // ------------------------------------------------------------------------
    // 3. Custom 16px Difference Cursor (desktop only)
    // ------------------------------------------------------------------------
    const cursorPos = { x: -100, y: -100, tx: -100, ty: -100, visible: false }
    let currentCursorSize = 16

    const applyCursorSize = (size: number) => {
      const el = cursorRef.current
      if (!el || currentCursorSize === size) return
      currentCursorSize = size
      el.style.width = `${size}px`
      el.style.height = `${size}px`
    }

    const onMouseMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1
      const ny = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1
      mouseNdc.tx = nx
      mouseNdc.ty = ny
      mouseNdc.active = 1

      if (isFinePointer && !reducedMotion && cursorRef.current) {
        cursorPos.tx = e.clientX
        cursorPos.ty = e.clientY
        if (!cursorPos.visible) {
          cursorPos.x = e.clientX
          cursorPos.y = e.clientY
          cursorPos.visible = true
          cursorRef.current.style.opacity = '1'
        }

        const targetEl = e.target as HTMLElement | null
        const cursorHost = targetEl?.closest?.('[data-cursor]') as HTMLElement | null
        const requested = cursorHost ? Number(cursorHost.getAttribute('data-cursor')) : 16
        applyCursorSize(Number.isFinite(requested) && requested > 0 ? requested : 16)
      }
    }

    const onMouseLeave = () => {
      mouseNdc.active = 0
      if (cursorRef.current) {
        cursorRef.current.style.opacity = '0'
        cursorPos.visible = false
      }
      applyCursorSize(16)
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    document.addEventListener('mouseleave', onMouseLeave)

    // ------------------------------------------------------------------------
    // 4. GSAP ScrollSmoother, ScrollTrigger & Hover-Slowdown Marquees
    // ------------------------------------------------------------------------
    const createdTriggers: ScrollTrigger[] = []
    const createdTweens: gsap.core.Animation[] = []
    const marqueeCleanups: Array<() => void> = []
    const splitInstances: SplitText[] = []

    if (!reducedMotion && smoothWrapperRef.current && smoothContentRef.current) {
      try {
        smootherInstanceRef.current = ScrollSmoother.create({
          wrapper: smoothWrapperRef.current,
          content: smoothContentRef.current,
          smooth: isMobile ? 0.6 : 1.15,
          effects: false,
          smoothTouch: 0.1,
        })
      } catch {
        smootherInstanceRef.current = null
      }
    }

    if (smoothContentRef.current) {
      const st = ScrollTrigger.create({
        trigger: smoothContentRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          scrollState.progress = self.progress
        },
      })
      createdTriggers.push(st)
    }

    const setupMarquee = (
      trackEl: HTMLDivElement | null,
      durationSec: number,
      direction: 'left' | 'right'
    ) => {
      if (!trackEl || reducedMotion) return
      const tween =
        direction === 'left'
          ? gsap.fromTo(
              trackEl,
              { xPercent: 0 },
              { xPercent: -50, duration: durationSec, ease: 'none', repeat: -1 }
            )
          : gsap.fromTo(
              trackEl,
              { xPercent: -50 },
              { xPercent: 0, duration: durationSec, ease: 'none', repeat: -1 }
            )

      createdTweens.push(tween)

      const container = trackEl.parentElement
      if (!container) return
      const onEnter = () => {
        gsap.to(tween, { timeScale: 0.15, duration: 0.45, ease: 'power2.out', overwrite: 'auto' })
      }
      const onLeave = () => {
        gsap.to(tween, { timeScale: 1, duration: 0.55, ease: 'power2.out', overwrite: 'auto' })
      }
      container.addEventListener('mouseenter', onEnter)
      container.addEventListener('mouseleave', onLeave)
      marqueeCleanups.push(() => {
        container.removeEventListener('mouseenter', onEnter)
        container.removeEventListener('mouseleave', onLeave)
      })
    }

    setupMarquee(craftMarqueeRef.current, 28, 'left')
    setupMarquee(guildRow0Ref.current, 34, 'left')
    setupMarquee(guildRow1Ref.current, 38, 'right')
    setupMarquee(guildRow2Ref.current, 32, 'left')

    // ------------------------------------------------------------------------
    // 5. Render Loop
    // ------------------------------------------------------------------------
    const clock = new THREE.Clock()

    const renderFrame = () => {
      if (isDisposed) return
      rafId = window.requestAnimationFrame(renderFrame)

      const elapsed = clock.getElapsedTime()

      // Smooth cursor interpolation
      if (isFinePointer && !reducedMotion && cursorRef.current && cursorPos.visible) {
        cursorPos.x += (cursorPos.tx - cursorPos.x) * 0.18
        cursorPos.y += (cursorPos.ty - cursorPos.y) * 0.18
        cursorRef.current.style.transform = `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0) translate(-50%, -50%)`
      }

      // Smooth mouse NDC & camera parallax
      mouseNdc.x += (mouseNdc.tx - mouseNdc.x) * 0.08
      mouseNdc.y += (mouseNdc.ty - mouseNdc.y) * 0.08

      if (!reducedMotion) {
        const targetCamX = mouseNdc.x * 1.15
        const targetCamY = mouseNdc.y * 0.72
        camera.position.x += (targetCamX - camera.position.x) * 0.055
        camera.position.y += (targetCamY - camera.position.y) * 0.055
        camera.lookAt(0, 0.15, 0)
      }

      // Project cursor into world plane z=0 for particle interaction & glow sprite
      raycaster.setFromCamera(new THREE.Vector2(mouseNdc.x, mouseNdc.y), camera)
      if (raycaster.ray.intersectPlane(rayPlane, rayHit)) {
        smoothWorldMouse.lerp(rayHit, 0.14)
      }

      if (glowSprite && glowMaterial) {
        glowSprite.position.set(smoothWorldMouse.x, smoothWorldMouse.y, 0.5)
        const targetGlowOpacity = mouseNdc.active > 0.5 ? 0.72 : 0
        glowMaterial.opacity += (targetGlowOpacity - glowMaterial.opacity) * 0.08
      }

      if (pointMaterial) {
        pointMaterial.uniforms.uTime.value = reducedMotion ? 0 : elapsed
        pointMaterial.uniforms.uProgress.value = scrollState.progress
        pointMaterial.uniforms.uMouse.value.copy(smoothWorldMouse)
        const targetAct = isFinePointer && !reducedMotion ? mouseNdc.active : 0
        pointMaterial.uniforms.uMouseActive.value +=
          (targetAct - pointMaterial.uniforms.uMouseActive.value) * 0.09
      }

      if (dustMaterial && dustPoints) {
        dustMaterial.uniforms.uTime.value = reducedMotion ? 0 : elapsed
        dustPoints.rotation.y = scrollState.progress * Math.PI * 2
      }

      if (grainPass) {
        grainPass.uniforms.uTime.value = reducedMotion ? 0 : elapsed
      }

      if (composer) {
        composer.render()
      } else if (renderer) {
        renderer.render(scene, camera)
      }
    }

    if (renderer) {
      renderFrame()
    }

    // ------------------------------------------------------------------------
    // 6. Loader Counter + Async Image Sampling + GSAP Intro Timeline (5s failsafe)
    // ------------------------------------------------------------------------
    const progressObj = { value: 0 }
    let introPlayed = false

    const setLoaderProgress = (targetVal: number, dur = 0.45) => {
      const tween = gsap.to(progressObj, {
        value: Math.max(progressObj.value, targetVal),
        duration: dur,
        ease: 'power2.out',
        onUpdate: () => {
          const pct = Math.round(progressObj.value)
          if (counterRef.current) counterRef.current.textContent = `${pct}%`
          if (loaderBarRef.current) loaderBarRef.current.style.width = `${pct}%`
        },
      })
      createdTweens.push(tween)
    }

    const playIntro = () => {
      if (isDisposed || introPlayed) return
      introPlayed = true

      fitTitle()
      ScrollTrigger.refresh()

      if (reducedMotion) {
        if (loaderRef.current) loaderRef.current.style.display = 'none'
        if (headerRef.current) {
          gsap.set(headerRef.current, { y: 0, opacity: 1 })
        }
        if (pointMaterial) pointMaterial.uniforms.uIntro.value = 1
        camera.position.z = 12
        return
      }

      setLoaderProgress(100, 0.25)

      const tl = gsap.timeline()
      createdTweens.push(tl)

      // Prepare SplitText for hero headline & subtitle
      let titleTargets: Element[] = []
      let subtitleTargets: Element[] = []

      if (heroTitleRef.current) {
        try {
          const splitTitle = new SplitText(heroTitleRef.current, { type: 'words' })
          splitInstances.push(splitTitle)
          titleTargets = splitTitle.words
          gsap.set(titleTargets, { yPercent: 115, opacity: 0 })
        } catch {
          titleTargets = [heroTitleRef.current]
          gsap.set(titleTargets, { y: 40, opacity: 0 })
        }
      }

      if (subtitleRef.current) {
        try {
          const splitSub = new SplitText(subtitleRef.current, { type: 'chars,words' })
          splitInstances.push(splitSub)
          subtitleTargets = splitSub.chars
          gsap.set(subtitleTargets, { opacity: 0, y: 10 })
        } catch {
          subtitleTargets = [subtitleRef.current]
          gsap.set(subtitleTargets, { opacity: 0, y: 14 })
        }
      }

      if (heroActionsRef.current) {
        gsap.set(heroActionsRef.current, { opacity: 0, y: 18 })
      }

      // Loader text drops down & fades away
      const loaderTextEls = [loaderBrandRef.current, counterRef.current, loaderBarRef.current].filter(
        Boolean
      )
      tl.to(loaderTextEls, {
        y: 36,
        opacity: 0,
        duration: 0.48,
        stagger: 0.06,
        ease: 'power3.in',
        delay: 0.15,
      })
        .to(
          loaderRef.current,
          {
            opacity: 0,
            duration: 0.55,
            ease: 'power2.out',
            onComplete: () => {
              if (loaderRef.current) {
                loaderRef.current.style.pointerEvents = 'none'
                loaderRef.current.style.display = 'none'
              }
            },
          },
          '-=0.12'
        )
        // Camera zooms z: 60 -> 12 and particles condense uIntro: 0 -> 1
        .to(
          camera.position,
          {
            z: 12,
            duration: 1.55,
            ease: 'power3.out',
          },
          '-=0.45'
        )

      if (pointMaterial) {
        tl.to(
          pointMaterial.uniforms.uIntro,
          {
            value: 1,
            duration: 1.45,
            ease: 'power3.out',
          },
          '<'
        )
      }

      // Hero title rises word-by-word
      if (titleTargets.length > 0) {
        tl.to(
          titleTargets,
          {
            yPercent: 0,
            y: 0,
            opacity: 1,
            duration: 0.85,
            stagger: 0.1,
            ease: 'power3.out',
          },
          '-=1.05'
        )
      }

      // Subtitle reveals character-by-character
      if (subtitleTargets.length > 0) {
        tl.to(
          subtitleTargets,
          {
            opacity: 1,
            y: 0,
            duration: 0.42,
            stagger: 0.008,
            ease: 'power2.out',
          },
          '-=0.55'
        )
      }

      // Actions + Header slide down
      if (heroActionsRef.current) {
        tl.to(
          heroActionsRef.current,
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            ease: 'power2.out',
          },
          '-=0.4'
        )
      }

      if (headerRef.current) {
        tl.to(
          headerRef.current,
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            ease: 'power3.out',
          },
          '-=0.55'
        )
      }
    }

    // Hard 5-second failsafe so page always reveals even if remote CDN/network is slow
    const failsafeTimer = window.setTimeout(() => {
      if (isDisposed || introPlayed) return
      if (!pointGeometry) {
        mountPointCloud([
          buildProceduralPavilion(POINT_COUNT, isMobile ? 1.35 : 1.15),
          buildProceduralDome(POINT_COUNT),
          buildProceduralColumn(POINT_COUNT, isMobile ? 0.9 : 3.25),
        ])
      }
      playIntro()
    }, 5000)

    const bootAssets = async () => {
      setLoaderProgress(16, 0.35)

      let loadedCount = 0
      const imagePromises = SHAPE_URLS.map(async (url) => {
        const img = await loadImageWithTimeout(url, 3200)
        loadedCount++
        if (!isDisposed) {
          setLoaderProgress(18 + loadedCount * 22, 0.3)
        }
        return img
      })

      const fontsPromise =
        typeof document !== 'undefined' && document.fonts?.ready
          ? Promise.race([
              document.fonts.ready,
              new Promise<void>((res) => window.setTimeout(res, 2200)),
            ])
          : Promise.resolve()

      const [images] = await Promise.all([Promise.all(imagePromises), fontsPromise])
      if (isDisposed) return

      fitTitle()
      setLoaderProgress(92, 0.25)

      if (!pointGeometry) {
        const shape0 =
          (images[0] && sampleImageToCloud(images[0], POINT_COUNT, 0, isMobile)) ||
          buildProceduralPavilion(POINT_COUNT, isMobile ? 1.35 : 1.15)
        const shape1 =
          (images[1] && sampleImageToCloud(images[1], POINT_COUNT, 1, isMobile)) ||
          buildProceduralDome(POINT_COUNT)
        const shape2 =
          (images[2] && sampleImageToCloud(images[2], POINT_COUNT, 2, isMobile)) ||
          buildProceduralColumn(POINT_COUNT, isMobile ? 0.9 : 3.25)

        mountPointCloud([shape0, shape1, shape2])
      }

      clearTimeout(failsafeTimer)
      playIntro()
    }

    bootAssets()

    // ------------------------------------------------------------------------
    // 7. Resize Handler
    // ------------------------------------------------------------------------
    const onResize = () => {
      if (isDisposed) return
      fitTitle()
      const w = window.innerWidth
      const h = Math.max(window.innerHeight, 1)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)

      camera.aspect = w / h
      camera.updateProjectionMatrix()

      if (renderer) {
        renderer.setPixelRatio(dpr)
        renderer.setSize(w, h)
      }
      if (composer) {
        composer.setSize(w, h)
      }
      if (grainPass) {
        grainPass.uniforms.uResolution.value.set(w * dpr, h * dpr)
      }
      if (pointMaterial) {
        pointMaterial.uniforms.uPixelRatio.value = dpr
      }
      if (dustMaterial) {
        dustMaterial.uniforms.uPixelRatio.value = dpr
      }
      ScrollTrigger.refresh()
    }

    window.addEventListener('resize', onResize, { passive: true })

    // ------------------------------------------------------------------------
    // 8. Complete Cleanup on Route Unmount
    // ------------------------------------------------------------------------
    return () => {
      isDisposed = true
      clearTimeout(failsafeTimer)
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseleave', onMouseLeave)

      marqueeCleanups.forEach((fn) => fn())
      createdTweens.forEach((tw) => tw.kill())
      createdTriggers.forEach((st) => st.kill())
      splitInstances.forEach((sp) => {
        try {
          sp.revert()
        } catch {}
      })

      if (smootherInstanceRef.current) {
        try {
          smootherInstanceRef.current.kill()
        } catch {}
        smootherInstanceRef.current = null
      }

      // Kill any leftover ScrollTriggers cleanly
      ScrollTrigger.getAll().forEach((st) => st.kill())

      pointGeometry?.dispose()
      pointMaterial?.dispose()
      dustGeometry?.dispose()
      dustMaterial?.dispose()
      glowTexture?.dispose()
      glowMaterial?.dispose()
      composer?.dispose()
      if (renderer) {
        renderer.dispose()
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement)
        }
      }

      document.documentElement.style.scrollBehavior = prevHtmlScrollBehavior
      document.body.style.backgroundColor = prevBodyBg
      document.body.style.cursor = prevBodyCursor
      document.body.style.overflow = prevBodyOverflow
    }
  }, [])

  return (
    <div ref={rootRef} className="litho-root">
      {/* Fixed 3D WebGL Canvas */}
      <div ref={canvasHostRef} className="litho-canvas-host" aria-hidden="true" />
      <div className="litho-vignette" aria-hidden="true" />

      {/* Custom 16px Difference Cursor */}
      <div ref={cursorRef} id="cursor" aria-hidden="true" />

      {/* Cinematic Percentage Loader */}
      <div ref={loaderRef} id="loader" aria-live="polite">
        <div ref={loaderBrandRef} className="litho-loader-brand">
          <span>TQ ACADEMY</span>
          <span className="litho-loader-dot" aria-hidden="true" />
        </div>
        <div ref={counterRef} id="counter">
          0%
        </div>
        <div className="litho-loader-bar-wrap" aria-hidden="true">
          <div ref={loaderBarRef} className="litho-loader-bar-fill" />
        </div>
      </div>

      {/* Fixed Header #main-header */}
      <header ref={headerRef} id="main-header">
        <div className="litho-header-inner">
          <button
            type="button"
            onClick={() => scrollToSection('#home')}
            className="litho-brand"
            data-cursor="400"
            aria-label="TQ ACADEMY — Về đầu trang"
          >
            <span>TQ ACADEMY</span>
            <span className="litho-brand-dot" aria-hidden="true" />
          </button>

          <div className="litho-nav-right">
            <nav className="litho-nav-links" aria-label="Điều hướng chính">
              <Link href="/academy" className="litho-nav-link" data-cursor="100">
                Khóa học
              </Link>
              <Link href="/documents" className="litho-nav-link" data-cursor="100">
                Tài liệu
              </Link>
              <Link
                href={portalHref}
                className="litho-nav-link litho-nav-portal"
                data-cursor="100"
              >
                {portalLabel}
              </Link>
            </nav>

            <button
              type="button"
              className="litho-burger"
              aria-label={menuOpen ? 'Đóng danh mục điều hướng' : 'Mở danh mục điều hướng'}
              aria-expanded={menuOpen}
              aria-controls="litho-menu-dropdown"
              data-cursor="100"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span className="litho-burger-line" />
              <span className="litho-burger-line" />
              <span className="litho-burger-line" />
            </button>
          </div>
        </div>
      </header>

      {/* GSAP Dropdown Menu */}
      <div
        ref={dropdownRef}
        id="litho-menu-dropdown"
        className={`litho-dropdown ${menuOpen ? 'is-open' : ''}`}
        aria-hidden={!menuOpen}
      >
        <div className="litho-dropdown-inner">
          <button
            type="button"
            onClick={() => scrollToSection('#home')}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>Trang chủ</span>
            <span className="litho-dropdown-num">01</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('#craft')}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>Chương trình</span>
            <span className="litho-dropdown-num">02</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('#guild')}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>Giảng viên</span>
            <span className="litho-dropdown-num">03</span>
          </button>
          <Link
            href="/academy"
            onClick={() => setMenuOpen(false)}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>Khóa học</span>
            <span className="litho-dropdown-num">04</span>
          </Link>
          <Link
            href="/documents"
            onClick={() => setMenuOpen(false)}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>Tài liệu</span>
            <span className="litho-dropdown-num">05</span>
          </Link>
          <Link
            href={portalHref}
            onClick={() => setMenuOpen(false)}
            className="litho-dropdown-item"
            data-cursor="100"
          >
            <span>{portalLabel}</span>
            <span className="litho-dropdown-num">06</span>
          </Link>
        </div>
      </div>

      {/* Smooth Scroll Content */}
      <div ref={smoothWrapperRef} id="smooth-wrapper">
        <div ref={smoothContentRef} id="smooth-content">
          {/* SECTION 1: #home — Hero with 3D Pavilion above */}
          <section id="home" aria-label="Giới thiệu TQ ACADEMY">
            <div className="litho-hero-inner">
              <div className="litho-hero-eyebrow">Trung tâm Đào tạo TQ ACADEMY</div>

              <div ref={titleWrapRef} className="litho-title-wrap">
                <h1 ref={heroTitleRef} id="hero-title">
                  HỌC THẬT <span className="text-outline">LÀM</span> CHUẨN
                </h1>
              </div>

              <div className="litho-hero-bottom">
                <p ref={subtitleRef} className="subtitle">
                  Trung tâm đào tạo <strong>thực chiến theo lớp</strong> — có lịch học cố định cùng
                  giảng viên, <strong>video ghi hình mỗi buổi</strong>, kho tài liệu bài bản và{' '}
                  <strong>thông báo qua Gmail</strong>.
                </p>

                <div ref={heroActionsRef} className="litho-hero-actions">
                  <Link href={portalHref} className="litho-btn-primary" data-cursor="100">
                    <span>Vào cổng học viên</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link href="/academy" className="litho-btn-secondary" data-cursor="100">
                    Xem khóa học &amp; tài liệu
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: #craft — Chương trình & Hệ thống Học tập (Ribbed Dome centered) */}
          <section id="craft" aria-label="Chương trình đào tạo và hệ thống học tập">
            <div className="litho-marquee-band" aria-hidden="true">
              <div ref={craftMarqueeRef} className="litho-marquee-track">
                {[0, 1].map((dup) => (
                  <div key={dup} className="litho-marquee-group">
                    {[0, 1, 2, 3].map((idx) => (
                      <div key={`${dup}-${idx}`} className="litho-craft-marquee-item">
                        <span className="text-outline">Chương trình học</span>
                        <span className="litho-marquee-sep" />
                        <span>Chương trình học</span>
                        <span className="litho-marquee-sep" />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="litho-craft-container">
              <div className="litho-craft-grid">
                {CRAFT_COLUMNS.map((col) => (
                  <div key={col.title} className="litho-craft-col">
                    <span className="litho-col-index">{col.index}</span>
                    <h2 className="litho-col-title">{col.title}</h2>
                    <ul className="litho-col-list">
                      {col.items.map((item) => (
                        <li key={item.label}>
                          <Link
                            href={item.href}
                            className="litho-wipe-link"
                            data-cursor="100"
                          >
                            <span className="litho-wipe-label">{item.label}</span>
                            <span className="litho-wipe-arrow" aria-hidden="true">
                              →
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* SECTION 3: #guild — Đội ngũ & Cổng Học viện (Ionic Column on right) */}
          <section id="guild" aria-label="Đội ngũ giảng viên và cổng học viện">
            <div className="litho-guild-hero">
              <div className="litho-guild-kicker">Đội ngũ giảng viên &amp; Cổng học viện</div>
              <h2 className="litho-guild-heading">
                HỌC VIỆN
                <br />
                <span className="text-outline">THỰC CHIẾN</span>
                <br />
                TQ ACADEMY
              </h2>
              <p className="litho-guild-desc">
                Mỗi lớp học được tổ chức rõ lịch, có giảng viên trực tiếp đứng lớp, sửa bài thực tế
                trên từng dự án và lưu trữ trọn bộ ghi hình cùng giáo trình ngay trên hệ thống.
              </p>
            </div>

            {/* 3 Alternating-Direction Marquee Tracks */}
            <div className="litho-guild-rows">
              {[
                { ref: guildRow0Ref, items: guildRows[0], key: 'row-0' },
                { ref: guildRow1Ref, items: guildRows[1], key: 'row-1' },
                { ref: guildRow2Ref, items: guildRows[2], key: 'row-2' },
              ].map((row) => (
                <div key={row.key} className="litho-guild-row">
                  <div ref={row.ref} className="litho-marquee-track">
                    {[0, 1].map((dup) => (
                      <div key={dup} className="litho-marquee-group">
                        {row.items.map((entry, idx) => (
                          <Link
                            key={`${row.key}-${dup}-${idx}-${entry.title}`}
                            href={entry.href}
                            className="litho-guild-card"
                            data-cursor="60"
                          >
                            <span className="litho-guild-card-title">{entry.title}</span>
                            <span className="litho-guild-card-meta">— {entry.meta}</span>
                            <span className="litho-guild-badge" aria-hidden="true">
                              →
                            </span>
                          </Link>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Minimalist Architectural Footer #end */}
            <footer id="end">
              <div className="litho-footer-inner">
                <div className="litho-footer-brand">TQ ACADEMY · Trung tâm Đào tạo</div>
                <nav className="litho-footer-links" aria-label="Liên kết chân trang">
                  <Link href="/academy" className="litho-footer-link" data-cursor="100">
                    Khóa học
                  </Link>
                  <Link href="/documents" className="litho-footer-link" data-cursor="100">
                    Tài liệu
                  </Link>
                  <Link href={portalHref} className="litho-footer-link" data-cursor="100">
                    {portalLabel}
                  </Link>
                </nav>
              </div>
            </footer>
          </section>
        </div>
      </div>
    </div>
  )
}
