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

// Chạy từ backend/: npm run test:l6l8  (TQ_SCHEDULE_TEST_SOURCE=<đường dẫn dev.db nguồn, chỉ đọc>)
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion']
  .map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));
const directory = await mkdtemp(join(tmpdir(), 'tq-l6l8-'));
const database = join(directory, 'l6l8.db');
const jwtSecret = 'local-l6l8-fixture-secret-without-external-access';
const originalFetch = globalThis.fetch;
const mails: string[] = [];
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
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });
  // Chặn mọi lời gọi ra ngoài.
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    assert.equal(String(input), 'https://api.resend.com/emails');
    mails.push(String(init?.body));
    return Response.json({ id: 'fixture-email' });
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
      data: { name: `l6l8 ${serial}`, role, email: `l6l8-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: User, body?: unknown, expect = 200): Promise<any> => {
    const response = await fetch(origin + path, {
      method,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, teacherA, teacherB, student, otherStudent] = await Promise.all(
    [actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor()]);
  const course = (instructorId: string | null) => db.course.create({
    data: {
      title: `l6l8 course ${++serial}`, instructor: 'l6l8', instructorId, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: 0, salePrice: 0, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const [courseA, courseB, orphan] = [await course(teacherA.id), await course(teacherB.id), await course(null)];
  const klass = (courseId: string) => db.schedule.create({
    data: { courseId, name: `l6l8 class ${++serial}`, time: '19:00 - 20:30', days: 'Thứ 2', meetLink: '', isPublished: true },
  });
  const [classA, classA2, classB] = [await klass(courseA.id), await klass(courseA.id), await klass(courseB.id)];
  const enroll = (courseId: string, userId: string, scheduleId: string) => db.enrollment.create({
    data: { courseId, userId, completedCurriculumIndexes: '[]', registeredScheduleId: scheduleId, registeredScheduleIds: JSON.stringify([scheduleId]) },
  });
  await enroll(courseA.id, student.id, classA.id);
  await enroll(courseB.id, otherStudent.id, classB.id);

  // ---------- L6 ----------
  await db.classSession.create({ data: { scheduleId: classA.id, sessionDate: '2026-12-21', startTime: '19:00', endTime: '20:30' } });
  await db.sessionAttendance.create({ data: { scheduleId: classA.id, sessionDate: '2026-12-21', userId: student.id } });
  const task = await db.classAssignment.create({ data: { courseId: courseA.id, scheduleId: classA.id, title: 'l6l8', dueAt: new Date('2026-12-28') } });
  await db.assignmentSubmission.create({ data: { assignmentId: task.id, userId: student.id, scheduleId: classA.id } });
  const kept = async () => [
    await db.schedule.count({ where: { id: { in: [classA.id, classA2.id] } } }),
    await db.classSession.count({ where: { scheduleId: classA.id } }),
    await db.sessionAttendance.count({ where: { scheduleId: classA.id } }),
    await db.assignmentSubmission.count({ where: { scheduleId: classA.id } }),
  ];
  const coursePath = `/api/admin/courses/${courseA.id}`;
  const payload = { title: courseA.title, originalPrice: 0, salePrice: 0, status: 'active' };
  for (const user of [teacherA, admin]) {
    for (const schedules of [undefined, [], [{ id: classA2.id, name: 'đổi tên' }]]) {
      await call('PUT', coursePath, user, { ...payload, instructorId: teacherA.id, schedules });
      assert.deepEqual(await kept(), [2, 1, 1, 1]);
    }
  }
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: classA2.id } })).name, 'đổi tên');
  await call('PUT', coursePath, teacherA, { ...payload, schedules: [{ name: 'lớp mới', time: '08:00 - 09:00' }] });
  assert.equal(await db.schedule.count({ where: { courseId: courseA.id } }), 3);
  assert.deepEqual(await kept(), [2, 1, 1, 1]);
  await call('PUT', coursePath, teacherB, { ...payload, schedules: [] }, 403);
  pass('L6 sửa khóa học không xóa lớp; buổi học, điểm danh, bài nộp còn nguyên');

  // ---------- L8: đơn xin vắng ----------
  const absence = { courseId: courseA.id, sessionDate: '2026-12-21', reason: 'bận' };
  await call('POST', '/api/absence-requests', otherStudent, absence, 403);
  await call('POST', '/api/absence-requests', student, { ...absence, scheduleId: classA2.id }, 403);
  await call('POST', '/api/absence-requests', student, { ...absence, scheduleId: classB.id }, 403);
  const request = await call('POST', '/api/absence-requests', student, { ...absence, scheduleId: classA.id }, 201);
  const review = `/api/absence-requests/${request.id}/review`;
  const before = mails.length;
  await call('PATCH', review, teacherB, { status: 'APPROVED' }, 403);
  assert.equal((await db.absenceRequest.findUniqueOrThrow({ where: { id: request.id } })).status, 'PENDING');
  assert.equal(mails.length, before);
  const seen = async (user: User) => (await call('GET', '/api/absence-requests', user)).some((r: any) => r.id === request.id);
  assert.deepEqual([await seen(teacherA), await seen(teacherB), await seen(await actor('INSTRUCTOR')), await seen(admin), await seen(student)],
    [true, false, false, true, true]);
  await call('PATCH', review, teacherA, { status: 'APPROVED' });
  pass('L8 đơn xin vắng: chỉ học viên trong lớp gửi, chỉ giảng viên phụ trách xem và duyệt');

  // ---------- L8: video ----------
  const video = { courseId: courseA.id, scheduleId: classA.id, title: 'buổi 1', sessionDate: '2026-12-21', videoUrl: 'https://video.example.test/1', notifyEmail: false };
  await call('POST', '/api/recordings', teacherB, video, 403);
  await call('POST', '/api/recordings', teacherB, { ...video, courseId: orphan.id, scheduleId: null }, 403);
  await call('POST', '/api/recordings', teacherB, { ...video, courseId: courseB.id }, 400);
  const { recording } = await call('POST', '/api/recordings', teacherA, video, 201);
  const recordingPath = `/api/recordings/${recording.id}`;
  await call('PUT', recordingPath, teacherB, { title: 'x' }, 403);
  await call('DELETE', recordingPath, teacherB, undefined, 403);
  const videos = async (user: User, query = '') => (await call('GET', '/api/recordings' + query, user)).map((r: any) => r.id);
  assert((await videos(teacherA)).includes(recording.id));
  assert(!(await videos(teacherB)).includes(recording.id));
  assert.deepEqual(await videos(teacherB, `?courseId=${courseA.id}`), []);
  await db.course.update({ where: { id: courseA.id }, data: { instructorId: teacherB.id } });
  await call('PUT', recordingPath, teacherA, { title: 'x' }, 403);
  await call('DELETE', recordingPath, teacherA, undefined, 403);
  await db.course.update({ where: { id: courseA.id }, data: { instructorId: teacherA.id } });
  await call('PUT', recordingPath, teacherA, { title: 'đã sửa' });
  await call('DELETE', recordingPath, teacherA);
  pass('L8 video: giảng viên khác bị 403, không thấy video khóa khác');

  // ---------- L8: thông báo, nhắc lịch, nhật ký ----------
  const announce = (user: User, courseId: string | undefined, expect = 201) =>
    call('POST', '/api/academic/send-announcement', user, { title: `tb ${++serial}`, content: 'nội dung', courseId }, expect);
  const count = () => db.notification.count();
  const [notices, sent] = [await count(), mails.length];
  for (const target of [undefined, '', 'ALL', courseA.id, orphan.id, 'khong-co']) await announce(teacherB, target, 403);
  assert.deepEqual([await count(), mails.length], [notices, sent]);
  await announce(admin, 'khong-co', 404);
  const sees = async (user: User, id: string) => (await call('GET', '/api/notifications?limit=100', user)).some((n: any) => n.id === id);
  await sees(otherStudent, ''); // làm nóng cache
  const { notification, emailSummary } = await announce(teacherA, courseA.id);
  assert.equal(emailSummary.total, 1);
  assert.deepEqual([await sees(student, notification.id), await sees(teacherA, notification.id), await sees(otherStudent, notification.id)],
    [true, true, false]);
  const empty = await announce(teacherA, (await course(teacherA.id)).id);
  assert.equal(await sees(otherStudent, empty.notification.id), false);
  const global = await announce(admin, 'ALL');
  assert.equal(await sees(otherStudent, global.notification.id), true);
  await call('POST', '/api/academic/remind-schedule', teacherB, { courseId: courseA.id }, 403);
  await call('POST', '/api/academic/remind-schedule', teacherA, { courseId: courseA.id });
  const logs = async (user: User) => (await call('GET', '/api/academic/email-logs', user)).logs;
  assert((await logs(teacherA)).some((log: any) => log.courseId === courseA.id));
  assert((await logs(teacherB)).every((log: any) => log.courseId === courseB.id));
  pass('L8 thông báo: giảng viên không gửi toàn hệ thống/khóa khác; thông báo khóa không công khai');

  // ---------- L8: ghi danh ----------
  await call('POST', '/api/academic/assign-student', teacherB, { userId: otherStudent.id, courseId: courseA.id, notifyEmail: false }, 403);
  await call('DELETE', `/api/admin/enrollments/${courseA.id}/${student.id}`, teacherB, undefined, 403);
  assert.equal(await db.enrollment.count({ where: { courseId: courseA.id } }), 1);
  await call('GET', '/api/academic/students', admin); // làm nóng cache của admin
  const scoped = await call('GET', '/api/academic/students', teacherA);
  assert.deepEqual(scoped.students.map((s: any) => s.id), [student.id]);
  assert(scoped.courses.every((c: any) => c.instructorId === teacherA.id));
  assert.deepEqual(scoped.enrollments.map((e: any) => e.courseId), [courseA.id]);
  const all = await call('GET', '/api/enrollments?all=true', teacherB);
  assert.deepEqual(all.map((e: any) => e.courseId), [courseB.id]);
  pass('L8 ghi danh: giảng viên chỉ thấy và thao tác học viên khóa mình');

  // ---------- L8: tài liệu gắn khóa ----------
  const document = { title: 'tl', fileUrl: 'https://docs.example.test/1' };
  await call('POST', '/api/documents', teacherB, { ...document, courseId: courseA.id }, 403);
  const own = await call('POST', '/api/documents', teacherB, { ...document, courseId: courseB.id }, 201);
  await call('PUT', `/api/documents/${own.id}`, teacherB, { courseId: courseA.id }, 403);
  await call('PUT', `/api/documents/${own.id}`, teacherB, { title: 'đổi' });
  pass('L8 tài liệu: không gắn được vào khóa của giảng viên khác');

  // ---------- Xóa lớp chủ đích vẫn chạy ----------
  await call('DELETE', `/api/admin/schedules/${classA.id}`, teacherB, undefined, 403);
  assert.equal((await call('DELETE', `/api/admin/schedules/${classA.id}`, teacherA, undefined, 409)).requiresForce, true);
  await call('DELETE', `/api/admin/schedules/${classA.id}?force=true`, teacherA);
  assert.equal(await db.schedule.count({ where: { id: classA.id } }), 0);
  pass('Xóa lớp qua DELETE /api/admin/schedules/:id vẫn như cũ');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
