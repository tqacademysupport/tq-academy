// Tiện ích gọi API LMS 3.0: cookie SSO (credentials: include) + Bearer nếu có trong localStorage.
export class LmsApiError extends Error {
  status: number
  code?: string
  details?: unknown
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) }
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('tq_token')
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

export async function lmsFetch<T = any>(
  url: string,
  init: Omit<RequestInit, 'body'> & { json?: unknown } = {},
): Promise<T> {
  const { json, headers, ...rest } = init
  const res = await fetch(url, {
    cache: 'no-store',
    ...rest,
    credentials: 'include',
    headers: authHeaders({
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((headers as Record<string, string>) || {}),
    }),
    body: json !== undefined ? JSON.stringify(json) : undefined,
  })
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new LmsApiError(
      payload?.error || payload?.message || `Yêu cầu thất bại (${res.status}).`,
      res.status,
      payload?.code,
      payload,
    )
  }
  return payload as T
}

export function formatDateTimeVi(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

export function asList<T = any>(payload: any): T[] {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return []
  for (const key of ['items', 'history', 'attempts', 'rubrics', 'questions', 'categories', 'exams', 'schedules']) {
    if (Array.isArray(payload[key])) return payload[key]
  }
  return []
}
