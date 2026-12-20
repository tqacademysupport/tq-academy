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

// Chạy từ backend/: npm run test:p03  (TQ_SCHEDULE_TEST_SOURCE=<đường dẫn dev.db nguồn, chỉ đọc>)
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion', '20261219120000_class_teacher_delivery_mode', '20261219163000_lessons_class_docs_grading', '20261219170000_cart_course_orders_payos', '20261219173000_notifications_read_outbox', '20261219180000_reviews_discussions', '20261219183000_course_categories']
  .map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));
const directory = await mkdtemp(join(tmpdir(), 'tq-p03-'));
const database = join(directory, 'p03.db');
const jwtSecret = 'local-p03-fixture-secret-without-external-access';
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
      data: { name: `p03 ${serial}`, role, email: `p03-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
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

  const [admin, instructor, student, other, third] = await Promise.all(
    [actor('ADMIN'), actor('INSTRUCTOR'), actor(), actor(), actor()]);
  const course = (price: number, extra: object = {}) => db.course.create({
    data: {
      title: `p03 course ${++serial}`, instructor: 'p03', instructorId: instructor.id, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: price, salePrice: price, status: 'active', thumbnail: '', curriculum: '[]', ...extra,
    },
  });
  const link = 'https://meet.google.com/p03-bi-mat';
  const klass = (courseId: string, maxStudents: number) => db.schedule.create({
    data: { courseId, name: `Lớp ${++serial}`, days: 'Thứ 2', time: '19:00 - 20:30', meetLink: link, maxStudents, isPublished: true,
      scheduleConfig: JSON.stringify({ meetLink: link }) },
  });
  const enrollmentOf = (courseId: string, userId: string) => db.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
  const noLink = (payload: unknown) => assert.ok(!JSON.stringify(payload).includes('meet.google'), 'lộ link họp');
  const status = async (method: string, path: string, user: User, body: unknown = {}) => (await fetch(origin + path, {
    method, body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret) },
  })).status;

  const paid = await course(500_000, { originalPrice: 900_000, deliveryMode: 'BLENDED' });
  const free = await course(0);
  const room = await klass(paid.id, 5);

  // ---------- khóa tự ghi danh ----------
  const BLOCKED = { code: 'ORDER_REQUIRED', error: 'Khóa học cần được đặt mua hoặc do quản trị viên cấp quyền.' };
  for (const target of [paid, free]) {
    for (const user of [student, instructor, admin]) {
      assert.deepEqual(await call('POST', `/api/courses/${target.id}/enroll`, user, {}, 403), BLOCKED);
      assert.deepEqual(await call('POST', '/api/enrollments/request', user, { courseId: target.id }, 403), BLOCKED);
    }
  }
  assert.equal(await db.enrollment.count({ where: { courseId: { in: [paid.id, free.id] } } }), 0);
  pass('tự ghi danh trả 403 ORDER_REQUIRED, cả khóa có phí và 0đ');

  // ---------- đặt mua ----------
  for (const user of [instructor, admin]) await call('POST', '/api/course-orders', user, { courseId: paid.id }, 403);
  await call('POST', '/api/course-orders', student, {}, 400);
  await call('POST', '/api/course-orders', student, { courseId: 'khong-co' }, 404);
  await call('POST', '/api/course-orders', student, { courseId: (await course(1, { status: 'inactive' })).id }, 404);
  await call('POST', '/api/course-orders', student, { courseId: free.id, scheduleId: room.id }, 400);
  await call('POST', '/api/course-orders', student, { courseId: paid.id, note: 'x'.repeat(1001) }, 400);
  const first = await call('POST', '/api/course-orders', student,
    { courseId: paid.id, scheduleId: room.id, note: ' tối ', unitPrice: 1, totalNum: 1, total: '1', discount: 499_999, status: 'completed' }, 201);
  assert.match(first.order.id, /^ORD-C-/);
  assert.deepEqual([first.order.unitPrice, first.order.totalNum, first.order.total, first.order.status, first.order.note, first.order.deliveryMode, first.order.scheduleName],
    [500_000, 500_000, '500.000 ₫', 'pending', 'tối', 'BLENDED', room.name]);
  noLink(first);
  assert.equal(await enrollmentOf(paid.id, student.id), null);
  const again = await call('POST', '/api/course-orders', student, { courseId: paid.id }, 409);
  assert.deepEqual([again.code, again.order.id], ['ORDER_PENDING', first.order.id]);
  noLink(again);
  for (let round = 0; round < 5; round += 1) {
    const buyer = await actor();
    const target = await course(1000);
    const results = await Promise.all([1, 2, 3].map(() => status('POST', '/api/course-orders', buyer, { courseId: target.id })));
    assert.deepEqual(results.sort(), [201, 409, 409], `đặt đồng thời ${round}`);
    assert.equal(await db.order.count({ where: { userId: buyer.id } }), 1);
  }
  pass('đặt mua: chỉ học viên, giá từ server, không trùng đơn pending kể cả đồng thời');

  // ---------- xem / hủy ----------
  const mine = await call('GET', '/api/course-orders/mine', student);
  assert.deepEqual(mine.map((o: any) => o.id), [first.order.id]);
  noLink(mine);
  assert.deepEqual(await call('GET', '/api/course-orders/mine', other), []);
  await call('POST', `/api/course-orders/${first.order.id}/cancel`, other, {}, 404);
  for (const user of [student, instructor]) {
    await call('GET', '/api/admin/course-orders', user, undefined, 403);
    await call('POST', `/api/admin/course-orders/${first.order.id}/approve`, user, {}, 403);
    await call('POST', `/api/admin/course-orders/${first.order.id}/reject`, user, {}, 403);
  }
  const freeOrder = (await call('POST', '/api/course-orders', student, { courseId: free.id }, 201)).order;
  assert.equal((await call('POST', `/api/course-orders/${freeOrder.id}/cancel`, student, {})).order.status, 'cancelled');
  await call('POST', `/api/course-orders/${freeOrder.id}/cancel`, student, {}, 409);
  await call('POST', `/api/admin/course-orders/${freeOrder.id}/approve`, admin, {}, 409);
  await call('POST', `/api/admin/course-orders/${freeOrder.id}/reject`, admin, {}, 409);
  assert.equal(await enrollmentOf(free.id, student.id), null);
  pass('chủ đơn hủy được đơn pending, người khác không xem/hủy được, quyền admin được giữ');

  // ---------- danh sách admin ----------
  const listed = await call('GET', '/api/admin/course-orders?status=pending', admin);
  const entry = listed.find((o: any) => o.id === first.order.id);
  assert.deepEqual(entry.user, { id: student.id, name: student.name, email: student.email });
  assert.deepEqual([entry.course.id, entry.schedule.id, entry.note], [paid.id, room.id, 'tối']);
  assert.ok(listed.every((o: any) => o.status === 'pending'));
  noLink(listed);
  await call('GET', '/api/admin/course-orders?status=sai', admin, undefined, 400);
  assert.equal((await call('GET', '/api/admin/course-orders?page=1&pageSize=2', admin)).items?.length, 2);
  pass('GET /api/admin/course-orders: lọc trạng thái, đủ thông tin, không lộ link');

  // ---------- duyệt ----------
  await call('GET', '/api/notifications', student);
  const mailCount = mails.length;
  const approvals = await Promise.all([1, 2, 3].map(() => status('POST', `/api/admin/course-orders/${first.order.id}/approve`, admin)));
  assert.deepEqual(approvals.sort(), [200, 409, 409]);
  await call('POST', `/api/admin/course-orders/${first.order.id}/approve`, admin, {}, 409);
  await call('POST', `/api/course-orders/${first.order.id}/cancel`, student, {}, 409);
  const granted = (await enrollmentOf(paid.id, student.id))!;
  assert.deepEqual([granted.registeredScheduleId, granted.registeredScheduleIds, granted.totalAmount], [room.id, JSON.stringify([room.id]), 500_000]);
  assert.ok(granted.history.includes(first.order.id));
  assert.equal(await db.enrollment.count({ where: { courseId: paid.id } }), 1);
  assert.equal((await db.course.findUniqueOrThrow({ where: { id: paid.id } })).students, '1');
  assert.equal(mails.length, mailCount + 1);
  assert.ok(JSON.stringify(await call('GET', '/api/notifications', student)).includes('đã được duyệt'));
  const done = (await call('GET', '/api/course-orders/mine', student)).find((o: any) => o.id === first.order.id);
  assert.ok(done.status === 'completed' && done.approvedAt && !('approvedBy' in done));
  assert.equal((await call('GET', '/api/admin/course-orders?status=completed', admin)).find((o: any) => o.id === first.order.id).approvedBy, admin.id);
  assert.equal((await call('POST', '/api/course-orders', student, { courseId: paid.id }, 409)).code, 'ALREADY_ENROLLED');
  pass('duyệt: tạo ghi danh, xếp lớp, thông báo; duyệt lặp/đồng thời 409');

  // ---------- lớp đầy, đã được cấp tay, đổi vai trò ----------
  const tiny = await klass(free.id, 1);
  const waiting = (await call('POST', '/api/course-orders', other, { courseId: free.id, scheduleId: tiny.id }, 201)).order;
  assert.equal((await call('POST', '/api/academic/assign-student', instructor, { userId: third.id, courseId: free.id, scheduleIds: [tiny.id], notifyEmail: false }, 403)).code, 'ADMIN_APPROVAL_REQUIRED');
  assert.equal(await enrollmentOf(free.id, third.id), null);
  const bulk = await call('POST', `/api/admin/schedules/${tiny.id}/assign-students`, instructor, { userIds: [third.id], notifyEmail: false });
  assert.equal(bulk.assignedCount, 0);
  assert.equal(bulk.skipped[0].code, 'NOT_ENROLLED');
  assert.equal(await enrollmentOf(free.id, third.id), null);
  await call('POST', '/api/academic/assign-student', admin, { userId: third.id, courseId: free.id, scheduleIds: [tiny.id], notifyEmail: false });
  const transfer = await klass(free.id, 5);
  await call('POST', '/api/academic/assign-student', instructor, { userId: third.id, courseId: free.id, scheduleIds: [transfer.id], notifyEmail: false });
  assert.equal((await enrollmentOf(free.id, third.id))?.registeredScheduleId, transfer.id);
  await call('POST', '/api/academic/assign-student', instructor, { userId: third.id, courseId: free.id, scheduleIds: [tiny.id], notifyEmail: false });
  assert.equal((await call('POST', `/api/admin/course-orders/${waiting.id}/approve`, admin, {}, 409)).code, 'CLASS_FULL');
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: waiting.id } })).status, 'pending');
  assert.equal(await enrollmentOf(free.id, other.id), null);
  assert.equal((await call('POST', '/api/course-orders', student, { courseId: free.id, scheduleId: tiny.id }, 409)).code, 'CLASS_FULL');
  await db.user.update({ where: { id: other.id }, data: { role: 'INSTRUCTOR' } });
  await call('POST', `/api/admin/course-orders/${waiting.id}/approve`, admin, {}, 403);
  await db.user.update({ where: { id: other.id }, data: { role: 'HOC_VIEN' } });
  await call('POST', '/api/admin/enrollments', admin, { email: other.email, courseId: free.id });
  assert.equal((await call('POST', `/api/admin/course-orders/${waiting.id}/approve`, admin, {}, 409)).code, 'ALREADY_ENROLLED');
  pass('lớp đầy 409 và giữ pending; admin cấp trực tiếp vẫn chạy, không cấp trùng');

  // ---------- từ chối ----------
  await call('POST', `/api/admin/course-orders/${waiting.id}/reject`, admin, { reason: 'x'.repeat(501) }, 400);
  const rejected = (await call('POST', `/api/admin/course-orders/${waiting.id}/reject`, admin, { reason: 'Chưa nhận học phí' })).order;
  assert.deepEqual([rejected.status, rejected.rejectReason], ['cancelled', 'Chưa nhận học phí']);
  assert.ok(rejected.rejectedAt);
  await call('POST', `/api/admin/course-orders/${waiting.id}/reject`, admin, {}, 409);
  await call('POST', '/api/admin/course-orders/khong-co/reject', admin, {}, 404);
  assert.ok(JSON.stringify(await call('GET', '/api/notifications', other)).includes('Chưa nhận học phí'));
  const refused = (await call('POST', '/api/course-orders', third, { courseId: paid.id }, 201)).order;
  await call('POST', `/api/admin/course-orders/${refused.id}/reject`, admin);
  assert.equal(await enrollmentOf(paid.id, third.id), null);
  pass('từ chối: cancelled, lưu lý do, thông báo, không ghi danh');

  // ---------- xóa tài khoản có đơn ----------
  await call('DELETE', `/api/admin/users/${student.id}`, admin, undefined, 409);
  await call('DELETE', `/api/admin/users/${third.id}`, admin);
  assert.equal(await db.order.count({ where: { userId: third.id } }), 0);
  pass('xóa tài khoản: giữ đơn đã duyệt, đơn chờ/hủy xóa theo tài khoản');

  // ---------- tạo khóa thiếu trường ----------
  const body = { title: 'p03', instructor: 'p03', type: 'single', tag: 'x', originalPrice: 0, salePrice: '0' };
  const minimal = (await call('POST', '/api/admin/courses', admin, body)).course;
  assert.deepEqual([minimal.status, minimal.tagColor, minimal.thumbnail], ['active', '', '']);
  for (const key of Object.keys(body)) await call('POST', '/api/admin/courses', admin, { ...body, [key]: undefined }, 400);
  for (const bad of [{ title: '  ' }, { salePrice: -1 }, { originalPrice: 'abc' }, { salePrice: '' }, { salePrice: null }, { thumbnail: 5 }, { schedules: [{}] }]) {
    await call('POST', '/api/admin/courses', admin, { ...body, ...bad }, 400);
  }
  pass('POST /api/admin/courses thiếu/sai trường trả 400');

  // ---------- F03: SELF_PACED không nhận lớp & lớp chưa công bố bị chặn ----------
  const selfPaced = await course(200_000, { deliveryMode: 'SELF_PACED' });
  const spRoom = await klass(selfPaced.id, 10);
  const f03Buyer = await actor();
  const spErr = await call('POST', '/api/course-orders', f03Buyer, { courseId: selfPaced.id, scheduleId: spRoom.id }, 400);
  assert.equal(spErr.code, 'CLASS_NOT_ALLOWED_FOR_SELF_PACED');
  const draftRoom = await db.schedule.create({
    data: { courseId: paid.id, name: 'Lớp nháp chưa công bố', days: 'Thứ 4', time: '19:00 - 20:30', meetLink: link, maxStudents: 10, isPublished: false },
  });
  const draftErr = await call('POST', '/api/course-orders', f03Buyer, { courseId: paid.id, scheduleId: draftRoom.id }, 400);
  assert.equal(draftErr.code, 'CLASS_UNAVAILABLE');
  pass('F03: khóa SELF_PACED từ chối scheduleId (400) và lớp chưa công bố bị chặn (400)');

  // ---------- F02: duyệt đơn kiểm lại status và isPublished của lớp ----------
  const closingRoom = await klass(paid.id, 10);
  const f02Order = (await call('POST', '/api/course-orders', f03Buyer, { courseId: paid.id, scheduleId: closingRoom.id }, 201)).order;
  await db.schedule.update({ where: { id: closingRoom.id }, data: { status: 'CANCELLED' } });
  assert.equal((await call('POST', `/api/admin/course-orders/${f02Order.id}/approve`, admin, {}, 409)).code, 'CLASS_UNAVAILABLE');
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: f02Order.id } })).status, 'pending');
  assert.equal(await enrollmentOf(paid.id, f03Buyer.id), null);
  await db.schedule.update({ where: { id: closingRoom.id }, data: { status: 'OPEN', isPublished: false } });
  assert.equal((await call('POST', `/api/admin/course-orders/${f02Order.id}/approve`, admin, {}, 409)).code, 'CLASS_UNAVAILABLE');
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: f02Order.id } })).status, 'pending');
  await db.schedule.update({ where: { id: closingRoom.id }, data: { isPublished: true } });
  await call('POST', `/api/admin/course-orders/${f02Order.id}/approve`, admin, {}, 200);
  assert.equal((await enrollmentOf(paid.id, f03Buyer.id))?.registeredScheduleId, closingRoom.id);
  pass('F02: duyệt đơn chặn lớp đã hủy/ẩn (409 CLASS_UNAVAILABLE) và giữ pending');

  // ---------- F01: chặn nộp lại bài đã chấm & không xóa điểm/nhận xét ----------
  const assignment = await db.classAssignment.create({
    data: {
      courseId: paid.id, scheduleId: room.id, title: 'Bài tập F01', description: 'Mô tả',
      dueAt: new Date(Date.now() + 86_400_000), isPublished: true, allowLate: true, createdById: instructor.id,
    },
  });
  await call('POST', `/api/academic/assignments/${assignment.id}/submit`, student, { contentText: 'Bài nộp lần 1' }, 200);
  assert.equal((await call('GET', `/api/academic/assignments/${assignment.id}`, student)).canSubmit, true);
  await db.assignmentSubmission.update({
    where: { assignmentId_userId: { assignmentId: assignment.id, userId: student.id } },
    data: { status: 'GRADED', grade: '9.5/10', feedback: 'Làm rất tốt' },
  });
  assert.equal((await call('GET', `/api/academic/assignments/${assignment.id}`, student)).canSubmit, false);
  const resubmit = await call('POST', `/api/academic/assignments/${assignment.id}/submit`, student, { contentText: 'Ghi đè sau chấm' }, 409);
  assert.equal(resubmit.code, 'ALREADY_GRADED');
  const kept = await db.assignmentSubmission.findUniqueOrThrow({
    where: { assignmentId_userId: { assignmentId: assignment.id, userId: student.id } },
  });
  assert.deepEqual([kept.status, kept.grade, kept.feedback, kept.contentText], ['GRADED', '9.5/10', 'Làm rất tốt', 'Bài nộp lần 1']);
  pass('F01: bài đã chấm trả canSubmit=false, nộp lại 409 ALREADY_GRADED và giữ nguyên điểm/nhận xét');

  // ---------- F07: GET recordings & absence-requests đọc vai trò từ DB, không tin JWT cũ ----------
  await db.sessionRecording.create({
    data: {
      courseId: paid.id, courseTitle: paid.title, scheduleId: room.id, instructorId: instructor.id,
      title: 'Recording mật', sessionDate: '2026-12-19', videoUrl: 'https://example.test/rec',
    },
  });
  await db.absenceRequest.create({
    data: {
      userId: student.id, studentName: student.name, studentEmail: student.email,
      courseId: paid.id, courseTitle: paid.title, scheduleId: room.id,
      sessionDate: '2026-12-20', reason: 'Bận việc riêng',
    },
  });
  const demoted = await actor('HOC_VIEN');
  const staleAdminTokenUser = { id: demoted.id, role: 'ADMIN' };
  const blockedRec = await call('GET', '/api/recordings', staleAdminTokenUser, undefined, 403);
  assert.equal(blockedRec.code, 'LMS_ACCESS_REQUIRED');
  const blockedAbs = await call('GET', '/api/absence-requests', staleAdminTokenUser, undefined, 403);
  assert.equal(blockedAbs.code, 'LMS_ACCESS_REQUIRED');
  const otherCourse = await course(0);
  await db.enrollment.create({ data: { courseId: otherCourse.id, userId: demoted.id, completedCurriculumIndexes: '[]' } });
  assert.deepEqual(await call('GET', '/api/recordings', staleAdminTokenUser), []);
  assert.deepEqual(await call('GET', '/api/absence-requests', staleAdminTokenUser), []);
  pass('F07: token mang role ADMIN cũ nhưng DB là HOC_VIEN bị chặn khi chưa có khóa và không đọc được recordings/absence-requests người khác');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
