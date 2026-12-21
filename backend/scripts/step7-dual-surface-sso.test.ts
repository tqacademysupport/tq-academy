import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

// Chạy từ backend/: npm run test:step7
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
  '20261219163000_lessons_class_docs_grading',
  '20261219170000_cart_course_orders_payos',
  '20261219173000_notifications_read_outbox',
  '20261219180000_reviews_discussions',
  '20261219183000_course_categories',
  '20261219190000_auth_handoff_codes',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-step7-'));
const database = join(directory, 'step7.db');
const jwtSecret = 'local-step7-fixture-secret-without-external-access';
let prisma: PrismaClient | undefined;
let httpServer: typeof import('../src/server.js').httpServer | undefined;
let io: typeof import('../src/server.js').io | undefined;

try {
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'if not any(c[1] == "accessStatus" for c in target.execute("PRAGMA table_info(Enrollment)")): target.executescript("ALTER TABLE Enrollment ADD COLUMN accessStatus TEXT NOT NULL DEFAULT \'ACTIVE\'; ALTER TABLE Enrollment ADD COLUMN revokedAt DATETIME; ALTER TABLE Enrollment ADD COLUMN revokedReason TEXT NOT NULL DEFAULT \'\'; CREATE INDEX IF NOT EXISTS Enrollment_userId_accessStatus_idx ON Enrollment(userId, accessStatus); CREATE INDEX IF NOT EXISTS Enrollment_courseId_accessStatus_idx ON Enrollment(courseId, accessStatus);")',
    'has = lambda name: target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone()',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'if not has("Chapter"): target.executescript(pathlib.Path(sys.argv[7]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseOrder"): target.executescript(pathlib.Path(sys.argv[8]).read_text(encoding="utf-8-sig"))',
    'if not has("NotificationOutbox"): target.executescript(pathlib.Path(sys.argv[9]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseReview"): target.executescript(pathlib.Path(sys.argv[10]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseCategory"): target.executescript(pathlib.Path(sys.argv[11]).read_text(encoding="utf-8-sig"))',
    'if not has("AuthHandoffCode"): target.executescript(pathlib.Path(sys.argv[12]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    STOREFRONT_URL: '', PUBLIC_SITE_URL: '', AUTH_PUBLIC_SITE_URL: '', LMS_URL: '', LMS_PUBLIC_SITE_URL: '',
    RESEND_API_KEY: '', SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });

  const url = 'file:' + database.replace(/\\/g, '/');
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
  const db = new PrismaClient({ datasourceUrl: url });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;

  const { getPublicSiteOrigin, getLmsSiteOrigin } = await import('../src/utils/emailTemplate.js');
  assert.equal(getPublicSiteOrigin(), 'https://www.tqacademy.click', 'Default storefront origin is www.tqacademy.click');
  assert.equal(getLmsSiteOrigin(), 'https://lms.tqacademy.click', 'Default LMS origin is lms.tqacademy.click');

  process.env.PUBLIC_SITE_URL = 'http://localhost:3000';
  assert.equal(getPublicSiteOrigin(), 'http://localhost:3000');
  assert.equal(getLmsSiteOrigin(), 'http://localhost:3000', 'Localhost dev keeps same origin unless LMS_URL set');
  process.env.LMS_URL = 'https://lms.tqacademy.click/';
  assert.equal(getLmsSiteOrigin(), 'https://lms.tqacademy.click');
  process.env.PUBLIC_SITE_URL = '';
  process.env.LMS_URL = '';
  console.log('PASS 1: Dual-surface origin helpers (www.tqacademy.click + lms.tqacademy.click)');

  const mod = await import('../src/server.js');
  httpServer = mod.httpServer;
  io = mod.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  // 2. CORS allows both storefront and LMS subdomain
  for (const allowedOrigin of ['https://www.tqacademy.click', 'https://tqacademy.click', 'https://lms.tqacademy.click']) {
    const res = await fetch(`${base}/api/health`, { headers: { Origin: allowedOrigin } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), allowedOrigin, `CORS allows ${allowedOrigin}`);
  }
  const blocked = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(blocked.headers.get('access-control-allow-origin'), null, 'CORS blocks unknown origin');
  console.log('PASS 2: CORS accepts www.tqacademy.click, tqacademy.click, and lms.tqacademy.click');

  // 3. Single-use SSO handoff flow
  const student =
    (await db.user.findFirst({ where: { role: 'HOC_VIEN' } })) ||
    (await db.user.findFirst()) ||
    (await db.user.create({
      data: {
        name: 'SSO Test Student',
        email: `sso-student-${Date.now()}@example.test`,
        password: 'hashed_password_placeholder',
        role: 'HOC_VIEN',
        isEmailVerified: true,
      },
    }));
  const studentToken = jwt.sign({ id: student.id, role: student.role }, jwtSecret, { expiresIn: '1h' });

  const unauth = await fetch(`${base}/api/auth/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetPath: '/dashboard/my-courses' }),
  });
  assert.equal(unauth.status, 401, 'Handoff requires authenticated session');

  const createRes = await fetch(`${base}/api/auth/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ targetPath: '/dashboard/my-courses?tab=active' }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json() as any;
  assert.equal(created.success, true);
  assert.ok(typeof created.code === 'string' && created.code.length >= 32, 'Opaque handoff code generated');
  assert.equal(created.targetPath, '/dashboard/my-courses?tab=active');

  // Exchange once -> succeeds and issues valid session JWT
  const exchangeRes = await fetch(`${base}/api/auth/handoff/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: created.code }),
  });
  assert.equal(exchangeRes.status, 200);
  const exchanged = await exchangeRes.json() as any;
  assert.equal(exchanged.success, true);
  assert.equal(exchanged.user.id, student.id);
  assert.equal(exchanged.targetPath, '/dashboard/my-courses?tab=active');
  assert.ok(typeof exchanged.token === 'string' && exchanged.token.length > 20);

  // New token works against /api/auth/me
  const meRes = await fetch(`${base}/api/auth/me`, {
    headers: { Authorization: `Bearer ${exchanged.token}` },
  });
  assert.equal(meRes.status, 200);
  const me = await meRes.json() as any;
  assert.equal(me.id, student.id);

  // Replay exact same code -> rejected (401)
  const replayRes = await fetch(`${base}/api/auth/handoff/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: created.code }),
  });
  assert.equal(replayRes.status, 401, 'Replayed handoff code must be rejected');

  // Unsafe targetPath sanitized back to /dashboard + expired code rejected
  const unsafeRes = await fetch(`${base}/api/auth/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ targetPath: '//evil.test/phish' }),
  });
  assert.equal(unsafeRes.status, 201);
  const unsafeCreated = await unsafeRes.json() as any;
  assert.equal(unsafeCreated.targetPath, '/dashboard', 'Protocol-relative targetPath must be sanitized');

  await db.authHandoffCode.updateMany({
    where: { userId: student.id, consumedAt: null },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const expiredRes = await fetch(`${base}/api/auth/handoff/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: unsafeCreated.code }),
  });
  assert.equal(expiredRes.status, 401, 'Expired handoff code must be rejected');
  console.log('PASS 3: Single-use SSO handoff, replay protection, path sanitization & expiry');
} finally {
  if (io) io.close();
  if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true });
}
