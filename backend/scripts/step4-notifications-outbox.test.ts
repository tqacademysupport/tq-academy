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

// Chạy từ backend/: npm run test:step4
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
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-step4-'));
const database = join(directory, 'step4.db');
const jwtSecret = 'local-step4-fixture-secret-without-external-access';
const cronSecret = 'step4-fixture-cron-secret-key';
const originalFetch = globalThis.fetch;
let failMail = false;
const sentMails: any[] = [];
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
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    CRON_SECRET: cronSecret,
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    if (url === 'https://api.resend.com/emails') {
      if (failMail) return new Response(JSON.stringify({ message: 'temp 503' }), { status: 503 });
      sentMails.push(JSON.parse(String(init?.body || '{}')));
      return Response.json({ id: 'fixture-mail-' + sentMails.length });
    }
    return Response.json({ ok: true });
  };
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  httpServer = server.httpServer;
  io = server.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const origin = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const pass = (name: string) => process.stdout.write(`PASS ${name}\n`);
  type User = { id: string; role: string };
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `step4 ${role} ${serial}`, role, email: `step4-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: User | null, body?: unknown, expect = 200, extraHeaders?: Record<string, string>): Promise<any> => {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(extraHeaders || {}) };
    if (user) headers.authorization = 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret);
    const response = await fetch(origin + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  // Dọn thông báo cũ trong DB nguồn để đếm chính xác
  await db.notification.deleteMany({});
  await db.notificationOutbox.deleteMany({});

  const [admin, instructor, studentA, studentB] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor(), actor(),
  ]);

  // ---------- 1. Thông báo đã đọc / chưa đọc (broadcast & đích danh) ----------
  const broadcast = await db.notification.create({
    data: { title: 'Thông báo toàn trường', content: 'Lịch nghỉ lễ', type: 'ADMIN_INFO' },
  });
  const personal = await db.notification.create({
    data: {
      title: 'Thông báo riêng A', content: 'Nội dung riêng cho A', type: 'COURSE_ENROLLMENT',
      recipients: { create: { userId: studentA.id } },
    },
  });

  const aBefore = await call('GET', '/api/my/notifications', studentA);
  assert.equal(aBefore.unreadCount, 2);
  assert.equal(aBefore.items.length, 2);
  const bBefore = await call('GET', '/api/my/notifications', studentB);
  assert.equal(bBefore.unreadCount, 1);
  assert.equal(bBefore.items.length, 1);
  await call('POST', `/api/my/notifications/${personal.id}/read`, studentB, {}, 404);

  // studentA đánh dấu đã đọc broadcast → không ảnh hưởng studentB
  const markBroadcast = await call('POST', `/api/my/notifications/${broadcast.id}/read`, studentA);
  assert.equal(markBroadcast.unreadCount, 1);
  const bStillUnread = await call('GET', '/api/my/notifications', studentB);
  assert.equal(bStillUnread.unreadCount, 1);
  assert.equal(bStillUnread.items[0].isRead, false);

  // studentA đánh dấu đọc tất cả → unreadCount = 0 và UserNotification.readAt có giá trị
  const readAll = await call('POST', '/api/my/notifications/read-all', studentA);
  assert.equal(readAll.unreadCount, 0);
  const unRow = await db.userNotification.findUniqueOrThrow({
    where: { notificationId_userId: { notificationId: personal.id, userId: studentA.id } },
  });
  assert.ok(unRow.readAt !== null);
  pass('Thông báo đã đọc/chưa đọc: hỗ trợ cả broadcast & đích danh, tách biệt theo từng user');

  // ---------- 2. Cron nhắc deadline + chống trùng Outbox + bỏ qua học viên đã nộp ----------
  const course = await db.course.create({
    data: {
      title: 'Khóa Step 4', instructor: instructor.name, instructorId: instructor.id,
      type: 'single', deliveryMode: 'LIVE', tag: 's4', tagColor: '',
      originalPrice: 500_000, salePrice: 500_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const klass = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp S4', code: 'S4-01', days: 'Thứ 2', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/s4', teacherId: instructor.id, maxStudents: 10, isPublished: true,
    },
  });
  await call('POST', '/api/academic/assign-student', admin, { userId: studentA.id, courseId: course.id, scheduleIds: [klass.id], notifyEmail: false });
  await call('POST', '/api/academic/assign-student', admin, { userId: studentB.id, courseId: course.id, scheduleIds: [klass.id], notifyEmail: false });

  const urgentAsg = await db.classAssignment.create({
    data: {
      courseId: course.id, scheduleId: klass.id, title: 'Bài tập gấp 2h',
      description: 'Nộp sớm', dueAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      isPublished: true, allowLate: false, createdById: instructor.id,
    },
  });
  // studentB đã nộp bài
  const bSub = (await call('POST', `/api/academic/assignments/${urgentAsg.id}/submit`, studentB, { contentText: 'B đã nộp' })).submission;

  // Cron không có CRON_SECRET → 401
  await call('POST', '/api/cron/remind-deadlines', null, {}, 401);
  const mailBefore = sentMails.length;
  const run1 = await call('POST', '/api/cron/remind-deadlines', null, {}, 200, { authorization: `Bearer ${cronSecret}` });
  assert.equal(run1.enqueued, 1);
  assert.equal(run1.skippedSubmitted, 1);
  assert.equal(run1.dispatched.sent, 1);
  assert.equal(sentMails.length, mailBefore + 1);
  assert.equal(sentMails[sentMails.length - 1].to[0], studentA.email);

  // Chạy lặp lại không gửi trùng
  const run2 = await call('POST', '/api/cron/remind-deadlines', null, {}, 200, { authorization: `Bearer ${cronSecret}` });
  assert.equal(run2.enqueued, 0);
  assert.equal(run2.skippedDuplicate, 1);
  assert.equal(sentMails.length, mailBefore + 1);
  pass('Cron nhắc deadline: đúng học viên chưa nộp, gửi web+email 1 lần, chống trùng dedupeKey');

  // ---------- 3. Outbox Retry khi nhà cung cấp email lỗi tạm thời (503) ----------
  failMail = true;
  await call('PUT', `/api/admin/submissions/${bSub.id}/grade`, instructor, { score: 9, maxScore: 10, feedback: 'Xuất sắc' });
  const retryRun1 = await call('POST', '/api/admin/outbox/process', admin);
  assert.equal(retryRun1.retried, 1);
  assert.equal(retryRun1.sent, 0);
  const pendingOutbox = await db.notificationOutbox.findFirstOrThrow({ where: { eventType: 'ASSIGNMENT_GRADED' } });
  assert.equal(pendingOutbox.status, 'PENDING');
  assert.equal(pendingOutbox.attempts, 1);

  // Giả lập hết thời gian backoff & Resend hồi phục
  failMail = false;
  await db.notificationOutbox.update({
    where: { id: pendingOutbox.id },
    data: { nextRetryAt: new Date(Date.now() - 1000) },
  });
  const retryRun2 = await call('POST', '/api/admin/outbox/process', admin);
  assert.equal(retryRun2.sent, 1);
  const sentOutbox = await db.notificationOutbox.findUniqueOrThrow({ where: { id: pendingOutbox.id } });
  assert.equal(sentOutbox.status, 'SENT');
  assert.equal(sentOutbox.attempts, 2);
  pass('NotificationOutbox: lỗi tạm 503 tự lập lịch retry backoff và gửi thành công khi hồi phục');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
