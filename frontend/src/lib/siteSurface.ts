export type SiteSurface = 'storefront' | 'lms' | 'all'
export type TargetSurface = 'storefront' | 'lms'

const DEFAULT_STOREFRONT_ORIGIN = 'https://www.tqacademy.click'
const DEFAULT_LMS_ORIGIN = 'https://lms.tqacademy.click'
const DEFAULT_STOREFRONT_HOSTS = ['tqacademy.click', 'www.tqacademy.click']
const DEFAULT_LMS_HOSTS = ['lms.tqacademy.click']

const SHARED_EXACT_OR_PREFIX_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/sso',
  '/maintenance',
]

export function normalizeHostname(host?: string | null): string {
  if (!host) return ''
  return host.trim().toLowerCase().replace(/:\d+$/, '')
}

function extractHost(urlString?: string): string {
  if (!urlString) return ''
  try {
    return normalizeHostname(new URL(urlString).hostname)
  } catch {
    return ''
  }
}

export function getStorefrontOrigin(): string {
  return (process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim() || DEFAULT_STOREFRONT_ORIGIN).replace(/\/+$/, '')
}

export function getLmsOrigin(): string {
  return (process.env.NEXT_PUBLIC_LMS_URL?.trim() || DEFAULT_LMS_ORIGIN).replace(/\/+$/, '')
}

function parseHostList(raw: string | undefined, defaults: string[], configuredOrigin: string): string[] {
  const fromEnv = (raw || '')
    .split(',')
    .map((h) => normalizeHostname(h))
    .filter(Boolean)
  const originHost = extractHost(configuredOrigin)
  return Array.from(new Set([...(fromEnv.length ? fromEnv : defaults), ...(originHost ? [originHost] : [])]))
}

export function getStorefrontHosts(): string[] {
  return parseHostList(process.env.NEXT_PUBLIC_STOREFRONT_HOSTS, DEFAULT_STOREFRONT_HOSTS, getStorefrontOrigin())
}

export function getLmsHosts(): string[] {
  return parseHostList(process.env.NEXT_PUBLIC_LMS_HOSTS, DEFAULT_LMS_HOSTS, getLmsOrigin())
}

export function isDualSurfaceEnabled(): boolean {
  return (process.env.NEXT_PUBLIC_DUAL_SURFACE || '').trim().toLowerCase() !== 'false'
}

export function resolveSiteSurface(host?: string | null): SiteSurface {
  const explicit = (process.env.NEXT_PUBLIC_SITE_MODE || '').trim().toLowerCase()
  if (explicit === 'storefront' || explicit === 'lms' || explicit === 'all') {
    return explicit
  }

  const normalized = normalizeHostname(host)
  if (!normalized) return 'all'
  if (getLmsHosts().includes(normalized)) return 'lms'
  if (isDualSurfaceEnabled() && getStorefrontHosts().includes(normalized)) {
    return 'storefront'
  }
  return 'all'
}

export function getClientSiteSurface(): SiteSurface {
  if (typeof window === 'undefined') return 'all'
  return resolveSiteSurface(window.location.hostname)
}

export function sanitizeRelativePath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 512) return fallback
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\') || /[\r\n\0]/.test(trimmed)) return fallback
  try {
    const parsed = new URL(trimmed, 'https://tqacademy.local')
    if (parsed.origin !== 'https://tqacademy.local') return fallback
  } catch {
    return fallback
  }
  return trimmed
}

export function isLmsPath(pathname: string): boolean {
  return pathname === '/dashboard' || pathname.startsWith('/dashboard/')
}

export function isSharedPath(pathname: string): boolean {
  if (pathname.startsWith('/api/') || pathname === '/api' || pathname.startsWith('/_next/')) return true
  if (/\.[a-z0-9]{1,8}$/i.test(pathname)) return true
  return SHARED_EXACT_OR_PREFIX_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export function isStorefrontPath(pathname: string): boolean {
  return !isLmsPath(pathname) && !isSharedPath(pathname)
}

export function buildSurfaceOrigin(target: TargetSurface): string {
  return target === 'lms' ? getLmsOrigin() : getStorefrontOrigin()
}

export function buildSurfaceUrl(target: TargetSurface, path: string): string {
  const fallback = target === 'lms' ? '/dashboard' : '/'
  const safePath = sanitizeRelativePath(path, fallback)
  return `${buildSurfaceOrigin(target)}${safePath}`
}

export async function startSurfaceHandoff(target: TargetSurface, path: string): Promise<void> {
  if (typeof window === 'undefined') return
  const fallback = target === 'lms' ? '/dashboard' : '/'
  const safePath = sanitizeRelativePath(path, fallback)
  const currentSurface = getClientSiteSurface()

  if (currentSurface === 'all' || currentSurface === target) {
    window.location.assign(safePath)
    return
  }

  const targetOrigin = buildSurfaceOrigin(target)
  const token = localStorage.getItem('tq_token')
  if (token) {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 6000)
    try {
      const res = await fetch('/api/auth/handoff', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ targetPath: safePath }),
        signal: controller.signal,
      })
      if (res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code) {
          const ssoUrl = `${targetOrigin}/sso?code=${encodeURIComponent(String(data.code))}&next=${encodeURIComponent(safePath)}`
          window.location.assign(ssoUrl)
          return
        }
      } else if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('tq_token')
      }
    } catch {
      // Fall back to direct cross-surface navigation if handoff fails.
    } finally {
      window.clearTimeout(timer)
    }
  }

  window.location.assign(`${targetOrigin}${safePath}`)
}
