import assert from 'node:assert/strict'
import { isPendingEmailTokenClaims, isSessionTokenClaims } from './authClaims'

assert.equal(isSessionTokenClaims({ id: 'user-1', role: 'STUDENT' }), true)
assert.equal(isSessionTokenClaims({ id: 'admin-1', role: 'ADMIN', iat: 1, exp: 2 }), true)
assert.equal(isSessionTokenClaims({ id: 'user-1', pendingEmail: true }), false)
assert.equal(isSessionTokenClaims({ id: 'user-1', pending2FA: true }), false)
assert.equal(isSessionTokenClaims({ id: 'user-1', role: 'STUDENT', pending2FA: true }), false)
assert.equal(isSessionTokenClaims({ id: '', role: 'STUDENT' }), false)
assert.equal(isSessionTokenClaims({ id: 'user-1' }), false)
assert.equal(isSessionTokenClaims(null), false)

assert.equal(isPendingEmailTokenClaims({ id: 'user-1', pendingEmail: true }), true)
assert.equal(isPendingEmailTokenClaims({ id: 'user-1', pending2FA: true }), false)
assert.equal(isPendingEmailTokenClaims({ id: 'user-1', role: 'STUDENT' }), false)

console.log('authClaims tests passed')

