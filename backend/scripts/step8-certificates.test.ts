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

// Chạy từ backend/: npm run test:step8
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
  '20261219193000_course_certificates',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-step8-'));
const database = join(directory, 'step8.db');
const jwtSecret = 'local-step8-fixture-secret-without-external-access';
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
    'if not has("CourseCertificate"): target.executescript(pathlib.Path(sys.argv[13]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '', SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });

  const url = 'file:' + database.replace(/\\/g, '/');
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
  const db = new PrismaClient({ datasourceUrl: url });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;

  const mod = await import('../src/server.js');
  httpServer = mod.httpServer;
  io = mod.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const token = (u: { id: string; role: string }) => jwt.sign({ id: u.id, role: u.role }, jwtSecret, { expiresIn: '1h' });
  const call = async (path: string, method = 'GET', auth?: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = text;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  };

  const admin = await db.user.create({
    data: { name: 'Admin Cert Test', email: `admin-cert-${Date.now()}@example.test`, password: 'hash', role: 'ADMIN', isEmailVerified: true },
  });
  const student = await db.user.create({
    data: { name: 'Nguyễn Văn Chứng Chỉ', email: `student-cert-${Date.now()}@example.test`, password: 'hash', role: 'HOC_VIEN', isEmailVerified: true },
  });

  const course = await db.course.create({
    data: {
      title: 'Khóa học Chứng chỉ Thực chiến',
      instructor: 'Giảng viên TQ',
      type: 'single',
      tag: 'CERT',
      tagColor: '#146B34',
      thumbnail: '',
      curriculum: '[]',
      deliveryMode: 'SELF_PACED',
      originalPrice: 500000,
      salePrice: 300000,
      status: 'active',
    },
  });

  const lesson1 = await db.lesson.create({
    data: { courseId: course.id, title: 'Bài 1', orderNo: 1, status: 'PUBLISHED' },
  });
  const lesson2 = await db.lesson.create({
    data: { courseId: course.id, title: 'Bài 2', orderNo: 2, status: 'PUBLISHED' },
  });

  // 1. Unenrolled student has no LMS access and is blocked from LMS study endpoints
  const meBefore = await call('/api/auth/me', 'GET', token(student));
  assert.equal(meBefore.status, 200);
  assert.equal(meBefore.json.hasLmsAccess, false);
  assert.equal(meBefore.json.enrollmentCount, 0);

  const adminMe = await call('/api/auth/me', 'GET', token(admin));
  assert.equal(adminMe.status, 200);
  assert.equal(adminMe.json.hasLmsAccess, true);

  for (const blockedPath of ['/api/academic/my-timetable', '/api/my/grades', '/api/my/exams', '/api/my/certificates', '/api/recordings', '/api/absence-requests']) {
    const blocked = await call(blockedPath, 'GET', token(student));
    assert.equal(blocked.status, 403, `Expected 403 on ${blockedPath}`);
    assert.equal(blocked.json.code, 'LMS_ACCESS_REQUIRED', `Expected LMS_ACCESS_REQUIRED on ${blockedPath}`);
  }

  const unenrolled = await call('/api/my/certificates/issue', 'POST', token(student), { courseId: course.id });
  assert.equal(unenrolled.status, 403);

  // 2. Enrolled student gains LMS access; with 50% progress is rejected with INCOMPLETE_COURSE
  const enrollment = await db.enrollment.create({
    data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]' },
  });
  const meAfter = await call('/api/auth/me', 'GET', token(student));
  assert.equal(meAfter.status, 200);
  assert.equal(meAfter.json.hasLmsAccess, true);
  assert.equal(meAfter.json.enrollmentCount, 1);
  const gradesAfter = await call('/api/my/grades', 'GET', token(student));
  assert.equal(gradesAfter.status, 200);
  await db.lessonProgress.create({
    data: { enrollmentId: enrollment.id, lessonId: lesson1.id, status: 'COMPLETED', progress: 100 },
  });

  const incomplete = await call('/api/my/certificates/issue', 'POST', token(student), { courseId: course.id });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.json.code, 'INCOMPLETE_COURSE');
  assert.equal(incomplete.json.completion.percent, 50);

  // 3. Complete 100% lessons -> issue certificate + idempotent replay
  await db.lessonProgress.create({
    data: { enrollmentId: enrollment.id, lessonId: lesson2.id, status: 'COMPLETED', progress: 100 },
  });
  const issued = await call('/api/my/certificates/issue', 'POST', token(student), { courseId: course.id });
  assert.equal(issued.status, 201);
  assert.equal(issued.json.success, true);
  const cert = issued.json.certificate;
  assert.ok(cert.code.startsWith('TQ-'));
  assert.ok(cert.verifyUrl.includes(`/verify/${cert.code}`));

  const replay = await call('/api/my/certificates/issue', 'POST', token(student), { courseId: course.id });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.alreadyIssued, true);
  assert.equal(replay.json.certificate.code, cert.code);

  // 4. Public verification endpoint returns valid=true and does not leak userId/email
  const pubValid = await call(`/api/public/certificates/${encodeURIComponent(cert.code)}`, 'GET');
  assert.equal(pubValid.status, 200);
  assert.equal(pubValid.json.valid, true);
  assert.equal(pubValid.json.certificate.studentName, student.name);
  assert.equal('userId' in pubValid.json.certificate, false);
  assert.equal('email' in pubValid.json.certificate, false);

  const pubMissing = await call('/api/public/certificates/TQ-NOT-EXIST', 'GET');
  assert.equal(pubMissing.status, 404);
  assert.equal(pubMissing.json.valid, false);

  // 5. Admin revokes certificate -> public verify returns valid=false & student cannot re-issue
  const studentAdminDenied = await call(`/api/admin/certificates/${cert.id}`, 'PATCH', token(student), { status: 'REVOKED' });
  assert.equal(studentAdminDenied.status, 403);

  const revoked = await call(`/api/admin/certificates/${cert.id}`, 'PATCH', token(admin), { status: 'REVOKED' });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.json.certificate.status, 'REVOKED');

  const pubRevoked = await call(`/api/public/certificates/${encodeURIComponent(cert.code)}`, 'GET');
  assert.equal(pubRevoked.status, 200);
  assert.equal(pubRevoked.json.valid, false);
  assert.equal(pubRevoked.json.certificate.status, 'REVOKED');

  const reissueBlocked = await call('/api/my/certificates/issue', 'POST', token(student), { courseId: course.id });
  assert.equal(reissueBlocked.status, 403);
  assert.equal(reissueBlocked.json.code, 'CERTIFICATE_REVOKED');

  // 6. GET /api/my/certificates lists issued cert and course statuses
  const myCerts = await call('/api/my/certificates', 'GET', token(student));
  assert.equal(myCerts.status, 200);
  assert.ok(myCerts.json.items.some((c: any) => c.code === cert.code));

  console.log('PASS: step8-certificates (eligibility 100%, issue idempotency, public verify, admin revoke & RBAC)');
} finally {
  if (io) await new Promise<void>((r) => io!.close(() => r()));
  else if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
