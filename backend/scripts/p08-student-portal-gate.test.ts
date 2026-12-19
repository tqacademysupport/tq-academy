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

const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-p08-gate-'));
const database = join(directory, 'gate.db');
const jwtSecret = 'local-p08-gate-fixture-secret';
let prisma: PrismaClient | undefined;
let httpServer: typeof import('../src/server.js').httpServer | undefined;
let io: typeof import('../src/server.js').io | undefined;

try {
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'has = lambda name: target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone()',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '', SMTP_HOST: '', TELEGRAM_BOT_TOKEN: '', GROQ_API_KEY: '',
  });
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  httpServer = server.httpServer;
  io = server.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const student = await prisma.user.create({
    data: { email: 'student.p08@test.local', name: 'HV Chua Mua', password: 'x', role: 'HOC_VIEN' },
  });
  const admin = await prisma.user.create({
    data: { email: 'admin.p08@test.local', name: 'Admin P08', password: 'x', role: 'ADMIN' },
  });
  const course = await prisma.course.findFirstOrThrow({ select: { id: true } });

  const sToken = jwt.sign({ id: student.id, role: student.role }, jwtSecret, { expiresIn: '1h' });
  const aToken = jwt.sign({ id: admin.id, role: admin.role }, jwtSecret, { expiresIn: '1h' });

  const get = async (path: string, token: string) => {
    const res = await fetch(baseUrl + path, { headers: { Authorization: `Bearer ${token}` } });
    return { status: res.status, data: await res.json().catch(() => null) as any };
  };

  // 1. Học viên chưa mua khóa nào -> /api/auth/me báo hasPurchasedCourse: false, cổng học viên trả 403
  const me0 = await get('/api/auth/me', sToken);
  assert.equal(me0.status, 200);
  assert.equal(me0.data.enrolledCourseCount, 0);
  assert.equal(me0.data.hasPurchasedCourse, false);

  for (const path of ['/api/academic/my-assignments', '/api/academic/my-timetable', '/api/academic/my-schedule']) {
    const blocked = await get(path, sToken);
    assert.equal(blocked.status, 403, `${path} phải trả 403 khi chưa mua khóa`);
    assert.equal(blocked.data?.code, 'COURSE_PURCHASE_REQUIRED');
  }
  process.stdout.write('PASS chặn học viên chưa mua khóa học truy cập cổng học viên (403)\n');

  // 2. Admin không cần Enrollment vẫn vào bình thường
  const adminOk = await get('/api/academic/my-schedule', aToken);
  assert.equal(adminOk.status, 200);
  process.stdout.write('PASS Admin không bị chặn bởi cổng học viên\n');

  // 3. Sau khi học viên có Enrollment -> hasPurchasedCourse: true và vào được cổng học viên (200)
  await prisma.enrollment.create({ data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]' } });
  const me1 = await get('/api/auth/me', sToken);
  assert.equal(me1.data.enrolledCourseCount, 1);
  assert.equal(me1.data.hasPurchasedCourse, true);

  const allowed = await get('/api/academic/my-timetable', sToken);
  assert.equal(allowed.status, 200, '/api/academic/my-timetable phải trả 200 sau khi đã mua khóa');
  process.stdout.write('PASS học viên đã mua/được cấp quyền khóa học vào được cổng học viên (200)\n');
} finally {
  if (io) await io.close().catch(() => {});
  if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect().catch(() => {});
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
