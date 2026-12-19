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

const directory = await mkdtemp(join(tmpdir(), 'tq-p04-lessons-'));
const database = join(directory, 'lessons.db');
const jwtSecret = 'local-p04-lessons-fixture-secret';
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
  const origin = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const pass = (name: string) => process.stdout.write(`PASS ${name}\n`);
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `LUser ${serial}`, role, email: `luser-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: { id: string; role: string }, body?: unknown, expect = 200): Promise<any> => {
    const res = await fetch(origin + path, {
      method,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await res.json();
    assert.equal(res.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, owner, otherTeacher, student, unenrolled] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);

  const course = await db.course.create({
    data: {
      title: 'Khóa Tự Học Video', instructor: owner.name, instructorId: owner.id,
      type: 'single', deliveryMode: 'SELF_PACED', tag: 'VIDEO', tagColor: '',
      originalPrice: 500000, salePrice: 300000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });

  await db.enrollment.create({
    data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]' },
  });

  // 1. Validation & Auth on POST
  await call('POST', `/api/admin/courses/${course.id}/lessons`, student, { title: 'Bài 1' }, 403);
  await call('POST', `/api/admin/courses/${course.id}/lessons`, otherTeacher, { title: 'Bài 1' }, 403);
  await call('POST', `/api/admin/courses/${course.id}/lessons`, owner, { title: '   ' }, 400);
  await call('POST', `/api/admin/courses/${course.id}/lessons`, owner, { title: 'Bài 1', videoUrl: 'javascript:alert(1)' }, 400);

  const l1 = (await call('POST', `/api/admin/courses/${course.id}/lessons`, owner, {
    title: 'Bài 1: Giới thiệu',
    summary: 'Tổng quan khóa học',
    videoUrl: 'https://youtu.be/demo1',
    notes: 'Ghi chú bài 1',
    durationMinutes: 15,
    status: 'PUBLISHED',
  }, 201)).lesson;
  assert.equal(l1.orderNo, 1);
  assert.equal(l1.videoUrl, 'https://youtu.be/demo1');

  const l2 = (await call('POST', `/api/admin/courses/${course.id}/lessons`, admin, {
    title: 'Bài 2: Nháp chưa công bố',
    videoUrl: 'https://youtu.be/demo2',
    status: 'DRAFT',
  }, 201)).lesson;
  assert.equal(l2.orderNo, 2);
  pass('CRUD tạo bài học video: kiểm quyền Admin/chủ khóa, chặn link độc hại, tự đánh số thứ tự');

  // 2. GET lessons visibility
  await call('GET', `/api/courses/${course.id}/lessons`, unenrolled, undefined, 403);
  await call('GET', `/api/courses/${course.id}/lessons`, otherTeacher, undefined, 403);
  const mgrList = await call('GET', `/api/courses/${course.id}/lessons`, owner);
  assert.equal(mgrList.lessons.length, 2);

  const stuList1 = await call('GET', `/api/courses/${course.id}/lessons`, student);
  assert.equal(stuList1.lessons.length, 1);
  assert.equal(stuList1.lessons[0].id, l1.id);
  assert.equal(stuList1.lessons[0].progress.status, 'NOT_STARTED');
  assert.deepEqual(stuList1.summary, { completedCount: 0, totalCount: 1, percent: 0 });
  pass('GET /api/courses/:courseId/lessons: học viên đã ghi danh chỉ thấy bài PUBLISHED, chặn người ngoài');

  // 3. Student progress
  await call('PUT', `/api/academic/lessons/${l1.id}/progress`, unenrolled, { status: 'COMPLETED' }, 403);
  await call('PUT', `/api/academic/lessons/${l2.id}/progress`, student, { status: 'COMPLETED' }, 404);
  await call('PUT', `/api/academic/lessons/${l1.id}/progress`, student, { progress: 150 }, 400);

  const prog1 = (await call('PUT', `/api/academic/lessons/${l1.id}/progress`, student, { progress: 60 })).lessonProgress;
  assert.equal(prog1.status, 'IN_PROGRESS');
  assert.equal(prog1.progress, 60);

  const prog2 = (await call('PUT', `/api/academic/lessons/${l1.id}/progress`, student, { status: 'COMPLETED' })).lessonProgress;
  assert.equal(prog2.status, 'COMPLETED');
  assert.equal(prog2.progress, 100);
  assert.ok(prog2.completedAt);

  const stuList2 = await call('GET', `/api/courses/${course.id}/lessons`, student);
  assert.deepEqual(stuList2.summary, { completedCount: 1, totalCount: 1, percent: 100 });
  pass('PUT /api/academic/lessons/:id/progress: cập nhật tiến độ & tính phần trăm hoàn thành');

  // 4. Update & Delete
  const updated = (await call('PUT', `/api/admin/lessons/${l2.id}`, owner, { status: 'PUBLISHED', title: 'Bài 2: Đã công bố' })).lesson;
  assert.equal(updated.status, 'PUBLISHED');
  const stuList3 = await call('GET', `/api/courses/${course.id}/lessons`, student);
  assert.deepEqual(stuList3.summary, { completedCount: 1, totalCount: 2, percent: 50 });

  await call('DELETE', `/api/admin/lessons/${l2.id}`, otherTeacher, undefined, 403);
  await call('DELETE', `/api/admin/lessons/${l2.id}`, owner);
  const mgrListAfter = await call('GET', `/api/courses/${course.id}/lessons`, admin);
  assert.equal(mgrListAfter.lessons.length, 1);
  pass('PUT/DELETE /api/admin/lessons/:id: sửa trạng thái công bố & xóa bài học đúng phân quyền');
} finally {
  io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true });
}
