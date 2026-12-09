'use client'

const DEFAULT_TTL_MS = 30_000

interface CacheEntry<T = unknown> {
  value: T
  expiresAt: number
}

const responseCache = new Map<string, CacheEntry>()
const inFlightRequests = new Map<string, Promise<unknown>>()

export interface CachedFetchOptions {
  ttlMs?: number
  timeoutMs?: number
  force?: boolean
}

export async function fetchCachedJson<T>(
  url: string,
  options: CachedFetchOptions = {}
): Promise<T | null> {
  const { ttlMs = DEFAULT_TTL_MS, timeoutMs = 12_000, force = false } = options
  const now = Date.now()

  if (!force) {
    const cached = responseCache.get(url)
    if (cached && now < cached.expiresAt) {
      return cached.value as T | null
    }
    const existing = inFlightRequests.get(url)
    if (existing) {
      return (await existing) as T | null
    }
  }

  const requestPromise = (async (): Promise<T | null> => {
    const controller = new AbortController()
    const timer =
      typeof window !== 'undefined' && timeoutMs > 0
        ? window.setTimeout(() => controller.abort(), timeoutMs)
        : undefined
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (res.ok) {
        const data = (await res.json()) as T
        responseCache.set(url, { value: data, expiresAt: Date.now() + ttlMs })
        return data
      }
      if (res.status === 404) {
        responseCache.set(url, { value: null, expiresAt: Date.now() + ttlMs })
        return null
      }
      return null
    } catch {
      return null
    } finally {
      if (timer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timer)
      }
      inFlightRequests.delete(url)
    }
  })()

  inFlightRequests.set(url, requestPromise)
  return requestPromise
}

export function setClientCache<T>(url: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  responseCache.set(url, { value, expiresAt: Date.now() + ttlMs })
}

export function invalidateClientCache(urlOrPrefix?: string): void {
  if (!urlOrPrefix) {
    responseCache.clear()
    return
  }
  for (const key of Array.from(responseCache.keys())) {
    if (key === urlOrPrefix || key.startsWith(urlOrPrefix)) {
      responseCache.delete(key)
    }
  }
}

export function fetchPublicSettings(
  options?: CachedFetchOptions
): Promise<Record<string, any> | null> {
  return fetchCachedJson<Record<string, any>>('/api/settings', options)
}

export interface PublicPagePayload {
  slug?: string
  title?: string
  content?: string
}

export function fetchPublicPage(
  slug: string,
  options?: CachedFetchOptions
): Promise<PublicPagePayload | null> {
  return fetchCachedJson<PublicPagePayload>(
    `/api/pages/${encodeURIComponent(slug)}`,
    options
  )
}
