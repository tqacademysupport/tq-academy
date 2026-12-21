import assert from 'node:assert/strict'
import { once } from 'node:events'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from './sessionCookie.js'

// Chạy từ backend/: npx tsx src/security/sessionCookie.test.ts
function fakeRes() {
  const set: string[] = []
  const res: any = {
    cookie(name: string, value: string, o: any) {
      set.push(`${name}=${encodeURIComponent(value)}; Path=${o.path}; HttpOnly=${o.httpOnly}; SameSite=${o.sameSite}; Max-Age=${Math.floor(o.maxAge / 1000)}; Secure=${!!o.secure}; Domain=${o.domain || ''}`)
      return res
    },
    clearCookie(name: string, o: any) {
      set.push(`CLEAR ${name} Domain=${o.domain || ''} Secure=${!!o.secure}`)
      return res
    },
  }
  return { res, set }
}
const reqOf = (headers: Record<string, string>, secure = false): any => ({ headers, secure })
const env = process.env as Record<string, string | undefined>
const prevEnv = env.NODE_ENV
env.NODE_ENV = 'test'

// 1. Unit: Domain chỉ cho tqacademy.click
for (const host of ['www.tqacademy.click', 'lms.tqacademy.click', 'tqacademy.click']) {
  const { res, set } = fakeRes()
  setSessionCookie(reqOf({ host }), res, 'tok')
  assert.match(set[0], /^tq_session=tok; Path=\/; HttpOnly=true; SameSite=lax; Max-Age=604800/)
  assert.match(set[0], /Domain=\.tqacademy\.click$/, host)
}
{
  const { res, set } = fakeRes()
  setSessionCookie(reqOf({ host: 'localhost:4000', 'x-forwarded-host': 'api.tqacademy.click' }), res, 'tok')
  assert.match(set[0], /Domain=\.tqacademy\.click$/, 'x-forwarded-host')
}
{
  const { res, set } = fakeRes()
  setSessionCookie(reqOf({ host: 'api.vercel.app', origin: 'https://lms.tqacademy.click' }), res, 'tok')
  assert.match(set[0], /Domain=\.tqacademy\.click$/, 'origin')
}
for (const host of ['localhost:3000', 'tq-preview-abc.vercel.app']) {
  const { res, set } = fakeRes()
  setSessionCookie(reqOf({ host }), res, 'tok')
  assert.match(set[0], /Domain=$/, `${host} không có Domain`)
  assert.match(set[0], /Secure=false/)
}
{
  const { res, set } = fakeRes()
  setSessionCookie(reqOf({ host: 'x.vercel.app', 'x-forwarded-proto': 'https' }), res, 'tok')
  assert.match(set[0], /Secure=true/)
  const b = fakeRes()
  setSessionCookie(reqOf({ host: 'localhost' }, true), b.res, 'tok')
  assert.match(b.set[0], /Secure=true/)
  env.NODE_ENV = 'production'
  const c = fakeRes()
  setSessionCookie(reqOf({ host: 'localhost' }), c.res, 'tok')
  assert.match(c.set[0], /Secure=true/)
  env.NODE_ENV = 'test'
}
{
  const a = fakeRes()
  clearSessionCookie(reqOf({ host: 'www.tqacademy.click' }), a.res)
  assert.equal(a.set.length, 2)
  assert.match(a.set[0], /Domain= /)
  assert.match(a.set[1], /Domain=\.tqacademy\.click/)
  const b = fakeRes()
  clearSessionCookie(reqOf({ host: 'localhost:3000' }), b.res)
  assert.equal(b.set.length, 1)
}
assert.equal(readSessionCookie(reqOf({})), null)
assert.equal(readSessionCookie(reqOf({ cookie: 'a=1; tq_session=abc.def%2Bx; b=2' })), 'abc.def+x')
assert.equal(readSessionCookie(reqOf({ cookie: 'xtq_session=nope; other=1' })), null)
assert.equal(readSessionCookie(reqOf({ cookie: 'tq_session=%E0%A4%A' })), '%E0%A4%A', 'decode lỗi giữ nguyên')
console.log('PASS 1: unit helper (Domain, Secure, clear, read)')

// 2. HTTP thật
const backend = fileURLToPath(new URL('../../', import.meta.url))
const directory = await mkdtemp(join(tmpdir(), 'tq-cookie-'))
const database = join(directory, 'cookie.db')
let prisma: PrismaClient | undefined
let httpServer: typeof import('../server.js').httpServer | undefined
let io: typeof import('../server.js').io | undefined
try {
  await copyFile(process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db'), database)
  Object.assign(process.env, {
    VERCEL: '1', JWT_SECRET: 'local-cookie-fixture-secret-without-external-access', TURNSTILE_SECRET_KEY: '',
    STOREFRONT_URL: '', PUBLIC_SITE_URL: '', AUTH_PUBLIC_SITE_URL: '', LMS_URL: '', LMS_PUBLIC_SITE_URL: '',
    LMS_SITE_URL: '', NEXT_PUBLIC_LMS_URL: '',
    RESEND_API_KEY: '', SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  })
  const url = 'file:' + database.replace(/\\/g, '/')
  process.env.DATABASE_URL = url
  process.env.DIRECT_URL = url
  const db = new PrismaClient({ datasourceUrl: url })
  prisma = db
  for (const sql of [
    `ALTER TABLE "Enrollment" ADD COLUMN "accessStatus" TEXT NOT NULL DEFAULT 'ACTIVE'`,
    `ALTER TABLE "Enrollment" ADD COLUMN "revokedAt" DATETIME`,
    `ALTER TABLE "Enrollment" ADD COLUMN "revokedReason" TEXT NOT NULL DEFAULT ''`,
  ]) {
    try { await db.$executeRawUnsafe(sql) } catch {}
  }
  ;(globalThis as any).__tqPrisma = db

  const { getLmsSiteOrigin } = await import('../utils/emailTemplate.js')
  assert.equal(getLmsSiteOrigin(), 'https://lms.tqacademy.click')
  process.env.LMS_SITE_URL = 'http://localhost:3001/'
  assert.equal(getLmsSiteOrigin(), 'http://localhost:3001')
  process.env.LMS_SITE_URL = ''
  process.env.NEXT_PUBLIC_LMS_URL = 'https://lms.example.test'
  assert.equal(getLmsSiteOrigin(), 'https://lms.example.test')
  process.env.NEXT_PUBLIC_LMS_URL = ''
  console.log('PASS 2: getLmsSiteOrigin hỗ trợ LMS_SITE_URL / NEXT_PUBLIC_LMS_URL')

  const mod = await import('../server.js')
  httpServer = mod.httpServer
  io = mod.io
  httpServer.listen(0, '127.0.0.1')
  await once(httpServer, 'listening')
  const base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`

  const email = `cookie-${Date.now()}@example.test`
  const password = 'Cookie-Test-123'
  await db.user.create({
    data: { name: 'Cookie Test', email, password: await bcrypt.hash(password, 4), role: 'HOC_VIEN', isEmailVerified: true },
  })

  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-Host': 'api.tqacademy.click', 'X-Forwarded-Proto': 'https' } as any,
    body: JSON.stringify({ email, password }),
  })
  assert.equal(login.status, 200)
  const body = await login.json() as any
  assert.ok(body.token, 'vẫn trả token trong body (tương thích ngược)')
  const setCookie = login.headers.get('set-cookie') || ''
  assert.match(setCookie, /tq_session=/)
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Lax/i)
  assert.match(setCookie, /Max-Age=604800/i)
  assert.match(setCookie, /Secure/i)
  const cookieValue = setCookie.split(';')[0]
  assert.equal(cookieValue, `tq_session=${body.token}`)

  const noAuth = await fetch(`${base}/api/auth/me`)
  assert.equal(noAuth.status, 401)
  const viaCookie = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookieValue } })
  assert.equal(viaCookie.status, 200, 'cookie đủ để gọi /me')
  const viaBearer = await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${body.token}` } })
  assert.equal(viaBearer.status, 200, 'Bearer vẫn hoạt động')
  const bearerWins = await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${body.token}`, Cookie: 'tq_session=garbage' } })
  assert.equal(bearerWins.status, 200, 'Bearer ưu tiên hơn cookie')
  const badCookie = await fetch(`${base}/api/auth/me`, { headers: { Cookie: 'tq_session=garbage' } })
  assert.equal(badCookie.status, 403)

  const out = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieValue } })
  assert.equal(out.status, 200)
  assert.deepEqual(await out.json(), { success: true })
  const cleared = (out.headers.get('set-cookie') || '')
  assert.match(cleared, /tq_session=;/)
  assert.match(cleared, /Expires=Thu, 01 Jan 1970/i)

  const outTq = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { 'X-Forwarded-Host': 'www.tqacademy.click' } as any })
  const clearedTq = outTq.headers.getSetCookie().join(' | ')
  assert.match(clearedTq, /Domain=\.tqacademy\.click/i)
  console.log('PASS 3: login -> /me bằng cookie -> logout xóa cookie')

  for (const origin of ['https://www.tqacademy.click', 'https://tqacademy.click', 'https://lms.tqacademy.click', 'http://localhost:3000', 'https://preview-x.vercel.app']) {
    const r = await fetch(`${base}/api/auth/logout`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } })
    assert.equal(r.headers.get('access-control-allow-origin'), origin)
    assert.equal(r.headers.get('access-control-allow-credentials'), 'true', origin)
  }
  console.log('PASS 4: CORS credentials:true cho origin tin cậy')
} finally {
  env.NODE_ENV = prevEnv
  await prisma?.$disconnect()
  io?.close()
  httpServer?.close()
  await rm(directory, { recursive: true, force: true })
  console.log('DONE')
}
