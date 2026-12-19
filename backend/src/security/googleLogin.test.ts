import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { createGoogleLogin, type GoogleProfile } from './googleLogin'

const SECRET = 'test-secret-test-secret-test-secret'

const setup = (seed: any[] = [], options: { clientId?: string; adminRoleIds?: string[] } = {}) => {
  const users: any[] = seed.map(u => ({ role: 'GUEST', balance: 0, isEmailVerified: true, isTwoFactorEnabled: false, ...u }))
  const logs: any[] = []
  const created: any[] = []
  const prisma: any = {
    $queryRaw: async (_sql: unknown, email: string) => users.filter(u => u.email.toLowerCase() === email),
    user: {
      findUnique: async ({ where }: any) => users.find(u => Object.entries(where).every(([k, v]) => u[k] === v)) ?? null,
      create: async ({ data }: any) => {
        const user = { id: `new-${users.length}`, balance: 0, isTwoFactorEnabled: false, ...data }
        users.push(user)
        return user
      },
      update: async ({ where, data }: any) => Object.assign(users.find(u => u.id === where.id), data),
    },
    userRole: { findFirst: async ({ where }: any) => options.adminRoleIds?.includes(where.userId) ? {} : null },
    loginLog: { create: async ({ data }: any) => { logs.push(data) } },
  }
  let profile: GoogleProfile = { email: 'a@gmail.com', email_verified: true, name: 'An' }
  const login = createGoogleLogin({
    prisma,
    jwtSecret: SECRET,
    getClientId: () => options.clientId ?? 'client-id',
    verify: async credential => {
      if (credential !== 'good') throw new Error('Invalid token signature')
      return profile
    },
    onUserCreated: async user => { created.push(user) },
  })
  const call = (extra: Record<string, unknown> = {}) => login({ credential: 'good', ip: '1.1.1.1', device: 'UA', ...extra })
  return { users, logs, created, call, setProfile: (p: GoogleProfile) => { profile = p } }
}

const claims = (body: any) => jwt.verify(body.token ?? body.tempToken, SECRET) as any

// Missing config, missing or bad token, unverified Google email
assert.equal((await setup([], { clientId: '' }).call()).status, 503)
assert.equal((await setup().call({ credential: undefined })).status, 400)
{
  const t = setup()
  assert.equal((await t.call({ credential: 'bad' })).status, 401)
  t.setProfile({ email: 'a@gmail.com', email_verified: false })
  assert.equal((await t.call()).status, 401)
  assert.equal(t.users.length + t.logs.length, 0)
}

// New email
{
  const t = setup([{ id: 'ref', email: 'r@x.com', referralCode: 'CODE' }])
  t.setProfile({ email: 'New@Gmail.com', email_verified: true, name: 'Mới' })
  const res = await t.call({ ref: 'CODE' })
  assert.equal(res.status, 200)
  const user = t.users[1]
  assert.equal(user.email, 'new@gmail.com')
  assert.equal(user.role, 'GUEST')
  assert.equal(user.isEmailVerified, true)
  assert.equal(user.referredById, 'ref')
  assert.match(user.password, /^\$2/)
  assert.equal(claims(res.body).id, user.id)
  assert.equal(t.created.length, 1)
  assert.equal(t.logs.length, 1)
}

// Existing verified email: same account, role and password untouched
{
  const t = setup([{ id: 'u1', email: 'A@gmail.com', role: 'INSTRUCTOR', password: 'old-hash' }])
  const res = await t.call()
  assert.equal(res.status, 200)
  assert.equal(claims(res.body).id, 'u1')
  assert.equal(claims(res.body).role, 'INSTRUCTOR')
  assert.equal(t.users.length, 1)
  assert.equal(t.users[0].password, 'old-hash')
  assert.equal(t.created.length, 0)
}

// Existing unverified email: the pre-registered password stops working
{
  const old = await bcrypt.hash('attacker-password', 4)
  const t = setup([{ id: 'u1', email: 'a@gmail.com', isEmailVerified: false, password: old, emailVerificationCode: '123456', passwordResetToken: 'x' }])
  assert.equal((await t.call()).status, 200)
  assert.equal(await bcrypt.compare('attacker-password', t.users[0].password), false)
  assert.equal(t.users[0].isEmailVerified, true)
  assert.equal(t.users[0].emailVerificationCode, null)
  assert.equal(t.users[0].passwordResetToken, null)
}

// Admin by role column, by RBAC role, or by a case-variant duplicate
for (const t of [
  setup([{ id: 'u1', email: 'a@gmail.com', role: 'ADMIN', isEmailVerified: false, password: 'keep' }]),
  setup([{ id: 'u1', email: 'a@gmail.com', password: 'keep' }], { adminRoleIds: ['u1'] }),
  setup([{ id: 'u0', email: 'a@gmail.com', password: 'keep' }, { id: 'u1', email: 'A@gmail.com', role: 'ADMIN' }]),
]) {
  const res = await t.call()
  assert.equal(res.status, 403)
  assert.equal(res.body.token, undefined)
  assert.equal(t.users[0].password, 'keep')
  assert.equal(t.logs.length, 0)
}

// 2FA still applies
{
  const res = await setup([{ id: 'u1', email: 'a@gmail.com', isTwoFactorEnabled: true }]).call()
  assert.equal(res.body.require2FA, true)
  assert.equal(res.body.token, undefined)
  assert.equal(claims(res.body).pending2FA, true)
}

console.log('googleLogin tests passed')
