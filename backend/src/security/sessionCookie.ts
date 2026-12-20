import type { Request, Response } from 'express'

export const SESSION_COOKIE_NAME = 'tq_session'
export const SESSION_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60
export const SESSION_COOKIE_DOMAIN = '.tqacademy.click'

type ReqLike = Pick<Request, 'headers'> & { secure?: boolean }

function firstHeader(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value
  return (raw || '').split(',')[0].trim()
}

function hostnameOf(value: string): string {
  if (!value) return ''
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return new URL(value).hostname.toLowerCase()
    return new URL(`http://${value}`).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function isTqAcademyHost(hostname: string): boolean {
  return hostname === 'tqacademy.click' || hostname.endsWith('.tqacademy.click')
}

function requestBelongsToTqAcademy(req: ReqLike): boolean {
  const candidates = [
    firstHeader(req.headers['x-forwarded-host']),
    firstHeader(req.headers['host']),
    firstHeader(req.headers['origin']),
  ]
  return candidates.some((c) => isTqAcademyHost(hostnameOf(c)))
}

function shouldUseSecure(req: ReqLike): boolean {
  if (process.env.NODE_ENV === 'production') return true
  if (req.secure) return true
  return firstHeader(req.headers['x-forwarded-proto']).toLowerCase().includes('https')
}

export function setSessionCookie(req: ReqLike, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS * 1000,
    secure: shouldUseSecure(req),
    ...(requestBelongsToTqAcademy(req) ? { domain: SESSION_COOKIE_DOMAIN } : {}),
  })
}

export function clearSessionCookie(req: ReqLike, res: Response): void {
  const base = {
    httpOnly: true,
    path: '/',
    sameSite: 'lax' as const,
    secure: shouldUseSecure(req),
  }
  res.clearCookie(SESSION_COOKIE_NAME, base)
  if (requestBelongsToTqAcademy(req)) {
    res.clearCookie(SESSION_COOKIE_NAME, { ...base, domain: SESSION_COOKIE_DOMAIN })
  }
}

export function readSessionCookie(req: Pick<Request, 'headers'>): string | null {
  const header = req.headers.cookie
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    if (part.slice(0, idx).trim() !== SESSION_COOKIE_NAME) continue
    let value = part.slice(idx + 1).trim()
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1)
    try {
      value = decodeURIComponent(value)
    } catch {
      /* giữ nguyên giá trị thô nếu không decode được */
    }
    return value || null
  }
  return null
}

/** Bearer trước, fallback cookie `tq_session`. */
export function extractSessionToken(req: Pick<Request, 'headers'>): string | null {
  const authHeader = req.headers['authorization']
  const bearer = typeof authHeader === 'string' ? authHeader.split(' ')[1] : undefined
  return bearer || readSessionCookie(req)
}
