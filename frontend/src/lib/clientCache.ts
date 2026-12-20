'use client'

const DEFAULT_TTL_MS = 30_000
const DEFAULT_PRIVATE_TTL_MS = 20_000
const SCOPE_PREFIX_RE = /^(?:auth:[0-9a-f]+:|guest:)/

interface CacheEntry<T = unknown> {
  value: T
  expiresAt: number
}

interface InFlightEntry {
  id: number
  promise: Promise<unknown>
}

const responseCache = new Map<string, CacheEntry>()
const inFlightRequests = new Map<string, InFlightEntry>()
let nextRequestId = 0

export interface CachedFetchOptions {
  ttlMs?: number
  timeoutMs?: number
  force?: boolean
  headers?: Record<string, string>
  cacheKey?: string
  cache?: RequestCache
}

function getHeaderCaseInsensitive(
  headers: Record<string, string> | undefined,
  targetName: string
): string | undefined {
  if (!headers) return undefined
  const lower = targetName.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower && value) {
      return value
    }
  }
  return undefined
}

function hashAuthScope(value: string): string {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function resolveCacheKey(url: string, options: CachedFetchOptions = {}): string {
  const baseKey = options.cacheKey || url
  if (SCOPE_PREFIX_RE.test(baseKey)) {
    return baseKey
  }
  const authHeader = getHeaderCaseInsensitive(options.headers, 'authorization')
  const scopePrefix = authHeader ? `auth:${hashAuthScope(authHeader)}:` : 'guest:'
  return `${scopePrefix}${baseKey}`
}

function isPrivateUrl(url: string): boolean {
  return /^\/api\/(admin|academic|notifications|enrollments|learn|instructor)/.test(url)
}

function stripScopePrefix(key: string): string {
  return key.replace(SCOPE_PREFIX_RE, '')
}

function matchesInvalidationPrefix(key: string, urlOrPrefix: string): boolean {
  if (key === urlOrPrefix || key.startsWith(urlOrPrefix)) {
    return true
  }
  const unscoped = stripScopePrefix(key)
  return unscoped === urlOrPrefix || unscoped.startsWith(urlOrPrefix)
}

export async function fetchCachedJson<T>(
  url: string,
  options: CachedFetchOptions = {}
): Promise<T | null> {
  const {
    ttlMs = DEFAULT_TTL_MS,
    timeoutMs = 12_000,
    force = false,
    headers,
    cache,
  } = options
  const key = resolveCacheKey(url, options)
  const now = Date.now()

  if (!force) {
    const cached = responseCache.get(key)
    if (cached && now < cached.expiresAt) {
      return cached.value as T | null
    }
    const existing = inFlightRequests.get(key)
    if (existing) {
      return (await existing.promise) as T | null
    }
  }

  const requestId = ++nextRequestId
  const hasAuth = Boolean(getHeaderCaseInsensitive(headers, 'authorization'))
  const requestCache = cache ?? (force || hasAuth || isPrivateUrl(url) ? 'no-store' : undefined)

  const requestPromise = (async (): Promise<T | null> => {
    const controller = new AbortController()
    const timer =
      typeof window !== 'undefined' && timeoutMs > 0
        ? window.setTimeout(() => controller.abort(), timeoutMs)
        : undefined
    try {
      const fetchInit: RequestInit = { signal: controller.signal, credentials: 'include' }
      if (headers && Object.keys(headers).length > 0) {
        fetchInit.headers = headers
      }
      if (requestCache) {
        fetchInit.cache = requestCache
      }

      const res = await fetch(url, fetchInit)
      if (res.ok) {
        const data = (await res.json()) as T
        if (inFlightRequests.get(key)?.id === requestId) {
          responseCache.set(key, { value: data, expiresAt: Date.now() + (hasAuth || !isPrivateUrl(url) ? ttlMs : 0) })
        }
        return data
      }
      if (res.status === 404) {
        if (inFlightRequests.get(key)?.id === requestId) {
          responseCache.set(key, { value: null, expiresAt: Date.now() + ttlMs })
        }
        return null
      }
      return null
    } catch {
      return null
    } finally {
      if (timer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timer)
      }
      if (inFlightRequests.get(key)?.id === requestId) {
        inFlightRequests.delete(key)
      }
    }
  })()

  inFlightRequests.set(key, { id: requestId, promise: requestPromise })
  return requestPromise
}

export function getClientCache<T>(
  url: string,
  options?: Pick<CachedFetchOptions, 'headers' | 'cacheKey'>
): T | undefined {
  const key = resolveCacheKey(url, options)
  const cached = responseCache.get(key)
  if (!cached) return undefined
  if (Date.now() >= cached.expiresAt) {
    responseCache.delete(key)
    return undefined
  }
  return cached.value as T
}

export function setClientCache<T>(
  url: string,
  value: T,
  ttlMs = DEFAULT_TTL_MS,
  options?: Pick<CachedFetchOptions, 'headers' | 'cacheKey'>
): void {
  const key = resolveCacheKey(url, options)
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

export function invalidateClientCache(urlOrPrefix?: string): void {
  if (!urlOrPrefix) {
    responseCache.clear()
    inFlightRequests.clear()
    return
  }
  for (const key of Array.from(responseCache.keys())) {
    if (matchesInvalidationPrefix(key, urlOrPrefix)) {
      responseCache.delete(key)
    }
  }
  for (const key of Array.from(inFlightRequests.keys())) {
    if (matchesInvalidationPrefix(key, urlOrPrefix)) {
      inFlightRequests.delete(key)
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

export interface FetchNotificationsOptions {
  token?: string | null
  limit?: number
  force?: boolean
  ttlMs?: number
  timeoutMs?: number
}

export async function fetchNotifications(
  options: FetchNotificationsOptions = {}
): Promise<any[] | null> {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)))
  const resolvedToken =
    options.token !== undefined
      ? options.token
      : typeof window !== 'undefined'
        ? localStorage.getItem('tq_token')
        : null
  const headers = resolvedToken
    ? { Authorization: `Bearer ${resolvedToken}` }
    : undefined

  const data = await fetchCachedJson<any>(`/api/notifications?limit=${safeLimit}`, {
    ttlMs: options.ttlMs ?? DEFAULT_PRIVATE_TTL_MS,
    timeoutMs: options.timeoutMs,
    force: options.force,
    headers,
  })

  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.items)) return data.items
  return null
}

export interface AdminStatsPayload {
  totalUsers?: number
  totalBalances?: number
  totalOrders?: number
  todayIncome?: number
  totalDeposited?: number
  [key: string]: any
}

export function fetchAdminStats(
  token: string | null,
  options: { force?: boolean; ttlMs?: number; timeoutMs?: number } = {}
): Promise<AdminStatsPayload | null> {
  return fetchCachedJson<AdminStatsPayload>('/api/admin/stats', {
    ttlMs: options.ttlMs ?? DEFAULT_PRIVATE_TTL_MS,
    timeoutMs: options.timeoutMs,
    force: options.force,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
}

export interface AcademicStudentsPayload {
  students?: any[]
  courses?: any[]
  enrollments?: any[]
  [key: string]: any
}

export function fetchAcademicStudents(
  token: string | null,
  options: { limit?: number; force?: boolean; ttlMs?: number; timeoutMs?: number } = {}
): Promise<AcademicStudentsPayload | null> {
  const url =
    options.limit !== undefined
      ? `/api/academic/students?limit=${Math.max(1, Math.min(500, Math.floor(options.limit)))}`
      : '/api/academic/students'
  return fetchCachedJson<AcademicStudentsPayload>(url, {
    ttlMs: options.ttlMs ?? DEFAULT_PRIVATE_TTL_MS,
    timeoutMs: options.timeoutMs,
    force: options.force,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
}
