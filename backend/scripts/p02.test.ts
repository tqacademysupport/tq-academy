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

// Chạy từ backend/: npm run test:p02  (TQ_SCHEDULE_TEST_SOURCE=<đường dẫn dev.db nguồn, chỉ đọc>)
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion', '20261219120000_class_teacher_delivery_mode']
  .map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));
const directory = await mkdtemp(join(tmpdir(), 'tq-p02-'));
const database = join(directory, 'p02.db');
const jwtSecret = 'local-p02-fixture-secret-without-external-access';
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
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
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
      data: { name: `p02 ${serial}`, role, email: `p02-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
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

  const [admin, owner, teacher, second, student, otherStudent] = await Promise.all(
    [actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor()]);
  const course = (instructorId: string | null) => db.course.create({
    data: {
      title: `p02 course ${++serial}`, instructor: 'p02', instructorId, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: 0, salePrice: 0, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const enroll = (courseId: string, userId: string, scheduleId: string) => db.enrollment.create({
    data: { courseId, userId, completedCurriculumIndexes: '[]', registeredScheduleId: scheduleId, registeredScheduleIds: JSON.stringify([scheduleId]) },
  });
  const newCourse = { title: 'p02 khóa', instructor: 'Chủ khóa', type: 'single', tag: 'fixture', tagColor: '',
    originalPrice: 0, salePrice: 0, status: 'active', thumbnail: '', curriculum: [] };

  // ---------- deliveryMode ----------
  const created = (await call('POST', '/api/admin/courses', admin, { ...newCourse, instructorId: owner.id })).course;
  assert.equal(created.deliveryMode, 'LIVE');
  assert.equal((await call('POST', '/api/admin/courses', admin, { ...newCourse, deliveryMode: '' })).course.deliveryMode, 'LIVE');
  assert.equal((await call('POST', '/api/admin/courses', admin, { ...newCourse, deliveryMode: 'BLENDED' })).course.deliveryMode, 'BLENDED');
  await call('POST', '/api/admin/courses', admin, { ...newCourse, deliveryMode: 'ONLINE' }, 400);
  const coursePath = `/api/admin/courses/${created.id}`;
  const update = { title: created.title, originalPrice: 0, salePrice: 0, status: 'active', instructorId: owner.id };
  await call('PUT', coursePath, admin, { ...update, deliveryMode: 'SELF_PACED' });
  await call('PUT', coursePath, admin, update);
  await call('PUT', coursePath, admin, { ...update, deliveryMode: 'x' }, 400);
  await call('PUT', coursePath, admin, { ...update, deliveryMode: '' }, 400);
  assert.equal((await call('GET', `/api/courses/${created.id}`, admin)).deliveryMode, 'SELF_PACED');
  assert.equal((await call('GET', '/api/courses', admin)).find((c: any) => c.id === created.id).deliveryMode, 'SELF_PACED');
  pass('deliveryMode: mặc định LIVE, từ chối giá trị lạ, có ở danh sách và chi tiết');

  // ---------- danh sách giảng viên ----------
  const list = (await call('GET', '/api/admin/instructors', admin)).instructors;
  assert.ok(list.some((row: any) => row.id === teacher.id));
  assert.ok(!list.some((row: any) => row.id === student.id || row.id === admin.id));
  assert.deepEqual(Object.keys(list[0]).sort(), ['email', 'id', 'name']);
  for (const user of [owner, student]) await call('GET', '/api/admin/instructors', user, undefined, 403);
  pass('GET /api/admin/instructors: chỉ admin, không có trường nhạy cảm');

  // ---------- teacherId ----------
  const classBody = (extra: object) => ({ courseId: created.id, name: 'Lớp', days: 'Thứ 2', time: '19:00 - 20:30',
    meetLink: 'https://meet.google.com/abc-defg-hij', ...extra });
  const addClass = async (user: User, extra: object, expect = 201): Promise<any> => {
    const payload = await call('POST', '/api/admin/schedules', user, classBody(extra), expect);
    return payload.schedule ?? payload;
  };
  const row = (id: string) => db.schedule.findUniqueOrThrow({ where: { id } });
  await addClass(admin, { teacherId: student.id, days: 'Thứ 3' }, 400);
  await addClass(admin, { teacherId: 'khong-co', days: 'Thứ 3' }, 400);
  await addClass(owner, { teacherId: teacher.id, days: 'Thứ 3' }, 403);
  const ownClass = await addClass(owner, { teacherId: '' });
  const taughtClass = await addClass(admin, { teacherId: teacher.id, days: 'Thứ 4' });
  assert.equal((await row(ownClass.id)).teacherId, null);
  assert.equal((await row(taughtClass.id)).instructorName, teacher.name);
  const classPath = `/api/admin/schedules/${taughtClass.id}`;
  await call('PUT', classPath, admin, { teacherId: null });
  assert.deepEqual([(await row(taughtClass.id)).teacherId, (await row(taughtClass.id)).instructorName], [null, '']);
  await call('PUT', classPath, admin, { teacherId: teacher.id });
  await call('PUT', classPath, teacher, { name: 'Lớp của tôi', instructorName: 'Tên khác', teacherId: teacher.id });
  assert.equal((await row(taughtClass.id)).instructorName, teacher.name);
  await call('PUT', classPath, teacher, { teacherId: null }, 403);
  pass('teacherId: chỉ tài khoản INSTRUCTOR, ghi kèm instructorName, chỉ admin đổi phân công');

  // ---------- trùng lịch theo giảng viên hiệu lực ----------
  const other = await course(owner.id);
  await addClass(admin, { courseId: other.id, days: 'Thứ 4' }, 201);
  await addClass(admin, { courseId: other.id, days: 'Thứ 4', teacherId: teacher.id }, 409);
  await addClass(admin, { courseId: other.id, days: 'Thứ 2' }, 409);
  await addClass(admin, { courseId: other.id, days: 'Thứ 2', teacherId: second.id }, 201);
  pass('trùng lịch tính theo teacherId ?? giảng viên khóa');

  // ---------- quyền theo lớp ----------
  await enroll(created.id, student.id, taughtClass.id);
  await enroll(created.id, otherStudent.id, ownClass.id);
  for (const [user, mine, theirs] of [[teacher, taughtClass, ownClass], [owner, ownClass, taughtClass]] as const) {
    const listed = await call('GET', '/api/admin/schedules', user);
    const ids = listed.schedules.map((s: any) => s.id);
    assert.ok(ids.includes(mine.id) && !ids.includes(theirs.id), 'danh sách lớp');
    await call('GET', `/api/admin/schedules/${mine.id}/students`, user);
    await call('GET', `/api/admin/schedules/${theirs.id}/students`, user, undefined, 403);
    await call('GET', `/api/admin/schedules/${theirs.id}/assignments`, user, undefined, 403);
    await call('PUT', `/api/admin/schedules/${theirs.id}`, user, { name: 'x' }, 403);
    await call('DELETE', `/api/admin/schedules/${theirs.id}`, user, undefined, 403);
    const detail = await call('GET', `/api/courses/${created.id}`, user);
    const seen = (id: string) => detail.schedules.find((s: any) => s.id === id)?.meetLink || '';
    assert.ok(seen(mine.id), 'thấy link lớp mình');
    assert.equal(seen(theirs.id), '', 'không thấy link lớp người khác');
    assert.ok(!JSON.stringify(detail.schedules.filter((s: any) => s.id === theirs.id)).includes('meet.google'));
    const students = JSON.stringify(await call('GET', '/api/academic/students', user));
    const enrollments = JSON.stringify(await call('GET', '/api/enrollments?all=true', user));
    for (const text of [students, enrollments]) {
      const [me, them] = user.id === teacher.id ? [student, otherStudent] : [otherStudent, student];
      assert.ok(text.includes(me.id) && !text.includes(them.id), 'học viên của lớp người khác');
      assert.ok(!text.includes(theirs.id), 'lớp của người khác');
    }
  }
  await call('GET', `/api/admin/schedules/${taughtClass.id}/assignments`, teacher);
  await call('POST', `/api/admin/schedules/${ownClass.id}/assign-students`, teacher, { userIds: [student.id] }, 403);
  await call('POST', `/api/admin/schedules/${taughtClass.id}/assign-students`, teacher, { userIds: [otherStudent.id], replaceExisting: true });
  assert.ok((await db.enrollment.findUniqueOrThrow({ where: { courseId_userId: { courseId: created.id, userId: otherStudent.id } } }))
    .registeredScheduleIds.includes(ownClass.id), 'không kéo được học viên lớp khác');
  await call('PUT', coursePath, teacher, update, 403);
  await call('PUT', coursePath, owner, { ...update, schedules: [{ id: taughtClass.id, name: 'đổi' }] }, 403);
  await call('PUT', coursePath, owner, { ...update, schedules: [{ id: taughtClass.id }] });
  pass('quyền theo lớp: giảng viên lớp và giảng viên khóa không đọc/sửa lớp của nhau');

  // ---------- chấm bài ----------
  const task = (await call('POST', `/api/admin/schedules/${taughtClass.id}/assignments`, teacher,
    { title: 'Bài 1', dueAt: '2099-01-01T10:00' }, 201)).assignment;
  const gradePath = `/api/admin/assignments/${task.id}/submissions/${student.id}`;
  const submitPath = `/api/academic/assignments/${task.id}/submit`;
  await call('PUT', gradePath, teacher, { grade: 8 }, 404);
  await call('POST', submitPath, student, { contentText: 'bài làm' });
  for (const grade of [undefined, '', 'A', -1, 10.5, '8.555', null]) await call('PUT', gradePath, teacher, { grade }, 400);
  await call('PUT', gradePath, teacher, { grade: 8, feedback: 5 }, 400);
  await call('PUT', gradePath, student, { grade: 10 }, 403);
  await call('PUT', gradePath, owner, { grade: 10 }, 403);
  const graded = (await call('PUT', gradePath, teacher, { grade: '8,5', feedback: ' Tốt ' })).submission;
  assert.deepEqual([graded.grade, graded.feedback, graded.status], ['8.5', 'Tốt', 'GRADED']);
  assert.equal((await call('PUT', gradePath, admin, { grade: 10 })).submission.feedback, 'Tốt');
  await call('PUT', gradePath, admin, { grade: 10 });
  await call('POST', submitPath, student, { contentText: 'nộp lại' }, 409);
  const mine = await call('GET', `/api/academic/assignments/${task.id}`, student);
  assert.deepEqual([mine.submission.grade, mine.submission.contentText, mine.canSubmit], ['10', 'bài làm', false]);
  const sheet = await call('GET', `/api/admin/assignments/${task.id}/submissions`, teacher);
  assert.deepEqual([sheet.summary.submitted, sheet.submissions[0].grade], [1, '10']);
  assert.equal(await db.userNotification.count({ where: { userId: student.id, notification: { type: 'ASSIGNMENT_GRADED' } } }), 2);
  pass('chấm bài: thang 10, đúng quyền lớp, khóa nộp lại sau khi chấm, báo học viên');

  // ---------- tự đăng ký, link họp, xin vắng ----------
  await call('POST', `/api/courses/${other.id}/enroll`, teacher, {}, 403);
  await call('POST', '/api/enrollments/request', teacher, { courseId: other.id }, 403);
  await db.schedule.updateMany({ where: { id: { in: [ownClass.id, taughtClass.id] } }, data: { isPublished: true } });
  const outsider = await actor();
  assert.ok(!JSON.stringify(await call('GET', `/api/courses/${created.id}`, outsider)).includes('meet.google'));
  const mySchedule = await call('GET', '/api/academic/my-schedule', student);
  const rows = JSON.stringify(mySchedule);
  assert.ok(!JSON.stringify(mySchedule[0].allCourseSchedules.find((s: any) => s.id === ownClass.id)).includes("meet.google"));
  assert.ok(rows.includes("meet.google"));
  const absence = await call('POST', '/api/absence-requests', student,
    { courseId: created.id, sessionDate: '2026-12-23', reason: 'bận' }, 201);
  assert.equal(absence.scheduleId, taughtClass.id);
  await call('PATCH', `/api/absence-requests/${absence.id}/review`, owner, { status: 'APPROVED' }, 403);
  await call('PATCH', `/api/absence-requests/${absence.id}/review`, teacher, { status: 'APPROVED' });
  pass('chỉ học viên tự đăng ký; link họp không lộ; đơn xin vắng về đúng giảng viên lớp');

  // ---------- xóa giảng viên ----------
  await call('DELETE', `/api/admin/users/${teacher.id}`, admin);
  assert.deepEqual([(await row(taughtClass.id)).teacherId, (await row(taughtClass.id)).instructorName], [null, '']);
  pass('xóa giảng viên: lớp trở về giảng viên khóa');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
