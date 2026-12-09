import type { JwtPayload } from 'jsonwebtoken'

export type AuthTokenClaims = JwtPayload & {
  id?: unknown
  role?: unknown
  pendingEmail?: unknown
  pending2FA?: unknown
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

/**
 * Only fully authenticated tokens may pass normal API authentication.
 * Temporary email/2FA tokens deliberately contain a user id, but they are
 * challenge tokens rather than sessions and must never authorize API access.
 */
export const isSessionTokenClaims = (value: unknown): value is AuthTokenClaims & { id: string; role: string } => {
  if (!value || typeof value !== 'object') return false

  const claims = value as AuthTokenClaims
  return (
    isNonEmptyString(claims.id) &&
    isNonEmptyString(claims.role) &&
    claims.pendingEmail !== true &&
    claims.pending2FA !== true
  )
}

export const isPendingEmailTokenClaims = (value: unknown): value is AuthTokenClaims & { id: string } => {
  if (!value || typeof value !== 'object') return false

  const claims = value as AuthTokenClaims
  return isNonEmptyString(claims.id) && claims.pendingEmail === true && claims.pending2FA !== true
}

