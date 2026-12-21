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
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion', '20261219120000_class_teacher_delivery_mode', '20261219163000_lessons_class_docs_grading', '20261219170000_cart_course_orders_payos', '20261219173000_notifications_read_outbox', '20261219180000_reviews_discussions', '20261219183000_course_categories']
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

  // ---------- 02b: xóa lớp còn điểm danh / bài nộp, không còn học viên đăng ký ----------
  for (const kind of ['attendance', 'submission']) {
    const target = await klass(courseA.id);
    if (kind === 'attendance') {
      await db.sessionAttendance.create({ data: { scheduleId: target.id, sessionDate: '2026-12-21', userId: student.id } });
    } else {
      const work = await db.classAssignment.create({ data: { courseId: courseA.id, scheduleId: target.id, title: '02b', dueAt: new Date('2026-12-28') } });
      await db.assignmentSubmission.create({ data: { assignmentId: work.id, userId: student.id, scheduleId: target.id } });
    }
    const blocked = await call('DELETE', `/api/admin/schedules/${target.id}`, teacherA, undefined, 409);
    assert.deepEqual([blocked.requiresForce, blocked.enrolledCount, blocked.attendanceCount, blocked.submissionCount],
      [true, 0, kind === 'attendance' ? 1 : 0, kind === 'submission' ? 1 : 0]);
    assert.equal(await db.schedule.count({ where: { id: target.id } }), 1);
    await call('DELETE', `/api/admin/schedules/${target.id}?force=true`, teacherA);
    assert.equal(await db.schedule.count({ where: { id: target.id } }), 0);
  }
  await call('DELETE', `/api/admin/schedules/${(await klass(courseA.id)).id}`, teacherA);
  pass('02b xóa lớp: còn điểm danh hoặc bài nộp thì 409, force mới xóa; lớp trống xóa ngay');

  // ---------- 02b: kiểm trùng lịch khi sửa lớp qua trang khóa học ----------
  const teacherC = await actor('INSTRUCTOR');
  const [courseC, courseD] = [await course(teacherC.id), await course(teacherC.id)];
  const slot = (courseId: string, days: string, time: string) => db.schedule.create({
    data: { courseId, name: `02b ${++serial}`, days, time, meetLink: '', semester: 'HK-02B' },
  });
  const busy = await slot(courseD.id, 'Thứ 3', '19:00 - 20:30');
  const free = await slot(courseC.id, 'Thứ 4', '19:00 - 20:30');
  const other = await slot(courseC.id, 'Thứ 5', '19:00 - 20:30');
  // Hai lớp đã trùng sẵn từ trước: không đổi thì không được chặn.
  const legacy = await slot(courseC.id, 'Thứ 3', '19:00 - 20:30');
  const edit = (schedules: unknown[], expect = 200, title = courseC.title) =>
    call('PUT', `/api/admin/courses/${courseC.id}`, teacherC, { ...payload, title, schedules }, expect);
  await edit([{ id: legacy.id, name: 'chỉ đổi tên', days: 'Thứ 3', time: '19:00 - 20:30' }, { id: free.id }]);
  const clash = await edit([{ id: free.id, days: 'Thứ 3' }], 409, 'không được lưu');
  assert([busy.id, legacy.id].includes(clash.conflict.scheduleId));
  await edit([{ name: 'lớp mới trùng', days: 'Thứ 3', time: '20:00 - 21:00', semester: 'HK-02B' }], 409);
  assert.equal((await db.schedule.findUniqueOrThrow({ where: { id: free.id } })).days, 'Thứ 4');
  assert.notEqual((await db.course.findUniqueOrThrow({ where: { id: courseC.id } })).title, 'không được lưu');
  assert.equal(await db.schedule.count({ where: { courseId: courseC.id } }), 3);
  // Đổi chỗ giờ giữa hai lớp trong cùng một lần lưu vẫn được.
  await edit([{ id: free.id, days: 'Thứ 5' }, { id: other.id, days: 'Thứ 4' }]);
  await db.classSession.create({ data: { scheduleId: free.id, sessionDate: '2026-12-24', startTime: '19:00', endTime: '20:30' } });
  await edit([{ id: free.id, days: 'Thứ 6' }], 409);
  pass('02b sửa lịch qua khóa học: chặn trùng giảng viên, hoàn tác toàn bộ; lớp không đổi không bị chặn');

  // ---------- 02b: tài liệu học viên gắn khóa ----------
  const make = async (courseId: string | null, accessLevel: string) =>
    (await db.studyDocument.create({ data: { title: `02b ${++serial}`, courseId, accessLevel, fileUrl: 'https://docs.example.test/02b' } })).id;
  const [locked, general, open] = [await make(courseA.id, 'STUDENT'), await make(null, 'STUDENT'), await make(courseA.id, 'PUBLIC')];
  const lesson = await db.lesson.create({ data: { courseId: courseA.id, title: '02b', orderNo: 99 } });
  const viaLesson = (await db.studyDocument.create({ data: { title: '02b lesson', lessonId: lesson.id, accessLevel: 'STUDENT', fileUrl: 'https://docs.example.test/02b' } })).id;
  const urls = async (user: User) => {
    const rows = await call('GET', '/api/documents', user);
    return [locked, viaLesson, general, open].map((id) => {
      const row = rows.find((item: any) => item.id === id);
      assert.equal(row.lesson, undefined);
      assert.equal(row.locked, !row.fileUrl);
      return !row.locked;
    });
  };
  for (const user of [admin, teacherA, student]) {
    assert.deepEqual(await urls(user), [true, true, true, true]);
    for (const id of [locked, viaLesson]) await call('POST', `/api/documents/${id}/download`, user, {});
  }
  for (const user of [otherStudent, teacherB]) {
    assert.deepEqual(await urls(user), [false, false, true, true]);
    for (const id of [locked, viaLesson]) assert.equal((await call('POST', `/api/documents/${id}/download`, user, {}, 403)).fileUrl, undefined);
    for (const id of [general, open]) await call('POST', `/api/documents/${id}/download`, user, {});
  }
  const anonymous = (path: string, method = 'GET') => fetch(origin + path, { method });
  for (const id of [locked, viaLesson, general]) assert.equal((await anonymous(`/api/documents/${id}/download`, 'POST')).status, 401);
  assert.equal((await anonymous(`/api/documents/${open}/download`, 'POST')).status, 200);
  const publicRows: any[] = await (await anonymous('/api/documents')).json() as any[];
  assert.deepEqual([locked, viaLesson, general, open].map((id) => Boolean(publicRows.find((row) => row.id === id).fileUrl)),
    [false, false, false, true]);
  pass('02b tài liệu: chỉ admin, giảng viên phụ trách, người đã ghi danh xem/tải tài liệu khóa');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
