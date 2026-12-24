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
import { signPayosData } from '../src/payments/payos.js';

// Chạy từ backend/: npm run test:v2-wave1  (dev.db chỉ được đọc, mọi ghi vào bản sao tạm)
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
  '20261220153000_schedule_conflict_requests',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-v2w1-'));
const database = join(directory, 'v2w1.db');
const jwtSecret = 'local-v2-wave1-fixture-secret-without-external-access';
const checksumKey = 'v2-wave1-fixture-payos-checksum-key-1234567890';
const cronSecret = 'v2-wave1-cron-secret';
const originalFetch = globalThis.fetch;
const mails: { to: string; subject: string }[] = [];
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
    'read = lambda path: pathlib.Path(path).read_text(encoding="utf-8-sig")',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(read(script))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(read(sys.argv[6]))',
    'for marker, script in zip(("Chapter", "CourseOrder", "NotificationOutbox", "CourseReview", "CourseCategory", "ScheduleConflictRequest"), sys.argv[7:13]):',
    '    if not has(marker): target.executescript(read(script))',
    // Partial unique index chỉ có trong SQL migration (db push không sinh ra).
    'target.executescript([l for l in read(sys.argv[12]).splitlines() if l.startswith("CREATE UNIQUE INDEX")][0])',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '', CRON_SECRET: cronSecret,
    PAYOS_CLIENT_ID: 'fixture-client-id', PAYOS_API_KEY: 'fixture-api-key', PAYOS_CHECKSUM_KEY: checksumKey,
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });
  // Chặn mọi lời gọi ra ngoài.
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    if (url === 'https://api-merchant.payos.vn/v2/payment-requests') {
      const body = JSON.parse(String(init?.body || '{}'));
      return Response.json({ code: '00', desc: 'success', data: { checkoutUrl: 'https://pay.example.test/' + body.orderCode, paymentLinkId: 'link-' + body.orderCode } });
    }
    assert.equal(url, 'https://api.resend.com/emails');
    const mail = JSON.parse(String(init?.body));
    mails.push({ to: String(mail.to), subject: String(mail.subject) });
    return Response.json({ id: 'fixture-email-' + mails.length });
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
  type User = { id: string; role: string; email: string; name: string };
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `v2 ${serial}`, role, email: `v2-${serial}-${Date.now()}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const request = async (method: string, path: string, user: User | null, body?: unknown) => {
    const response = await fetch(origin + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(user ? { authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret) } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as any };
  };
  const call = async (method: string, path: string, user: User | null, body?: unknown, expect = 200): Promise<any> => {
    const result = await request(method, path, user, body);
    assert.equal(result.status, expect, `${method} ${path} ${JSON.stringify(result.body)}`);
    return result.body;
  };

  const vnDate = (offset: number) => new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
  const tomorrow = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(vnDate(1)).getUTCDay()];

  const [admin, instructor, outsider, student, classmate, newcomer] = await Promise.all(
    [actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor()]);
  const course = (deliveryMode: string, price = 500_000) => db.course.create({
    data: {
      title: `v2 ${deliveryMode} ${++serial}`, instructor: 'GV Khóa', instructorId: instructor.id, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: price, salePrice: price, status: 'active', thumbnail: '', curriculum: '[]', deliveryMode,
    },
  });
  const link = 'https://meet.google.com/v2-bi-mat';
  const klass = (courseId: string, code: string, time: string, extra: object = {}) => db.schedule.create({
    data: {
      courseId, code, name: 'Lớp ' + code, days: tomorrow, time, room: 'Phòng ' + code, instructorName: 'GV ' + code,
      meetLink: link + '-' + code, maxStudents: 5, isPublished: true, startDate: vnDate(-7), endDate: vnDate(60),
      scheduleConfig: JSON.stringify({ meetLink: link + '-' + code }), ...extra,
    },
  });
  const blended = await course('BLENDED');
  const selfPaced = await course('SELF_PACED', 200_000);
  const k15 = await klass(blended.id, 'K15', '19:00 - 20:30', { isPublished: false });
  const k16 = await klass(blended.id, 'K16', '08:00 - 09:30');
  const enrollmentOf = (courseId: string, userId: string) => db.enrollment.findUniqueOrThrow({ where: { courseId_userId: { courseId, userId } } });
  const classOf = async (userId: string) => JSON.parse((await enrollmentOf(blended.id, userId)).registeredScheduleIds);
  const stats = () => call('GET', '/api/admin/stats', admin);
  const webhook = (order: { orderCode: number }, amount: number) => {
    const data = { orderCode: order.orderCode, amount, reference: `FT-${order.orderCode}`, code: '00' };
    return call('POST', '/api/webhooks/payos', null, { data, signature: signPayosData(data, checksumKey) });
  };
  const before = await stats();

  // ---------- X01 ----------
  await call('POST', '/api/cart/items', student, { courseId: blended.id, scheduleId: k16.id }, 201);
  await call('POST', '/api/cart/items', student, { courseId: selfPaced.id, scheduleId: k16.id }, 201);
  const cart = await call('GET', '/api/cart', student);
  assert.ok(cart.items.every((item: any) => item.scheduleId === null && item.openSchedules.length === 0));
  const order = (await call('POST', '/api/checkout', student, {
    items: [{ courseId: blended.id, scheduleId: k16.id }, { courseId: selfPaced.id, scheduleId: k16.id }],
  }, 201)).order;
  assert.ok(order.items.every((item: any) => item.scheduleId === null && item.scheduleName === null));
  assert.equal(await db.enrollment.count({ where: { userId: student.id } }), 0);
  await webhook(order, 700_000);
  await webhook(order, 700_000);
  assert.equal(await db.enrollment.count({ where: { userId: student.id } }), 2);
  assert.equal(await db.payment.count({ where: { orderId: order.id, status: 'SUCCEEDED' } }), 1);
  assert.deepEqual(await classOf(student.id), []);
  assert.equal((await enrollmentOf(blended.id, student.id)).registeredScheduleId, null);
  const detail = await call('GET', `/api/checkout/orders/${order.id}`, student);
  assert.deepEqual((detail.order ?? detail).items.map((item: any) => item.deliveryMode).sort(), ['BLENDED', 'SELF_PACED']);
  const waiting = await call('GET', '/api/admin/schedules/unassigned-students', admin);
  const rows = waiting.students.filter((row: any) => row.userId === student.id);
  assert.deepEqual(rows.map((row: any) => [row.courseId, row.deliveryMode, row.waitingDays]), [[blended.id, 'BLENDED', 0]]);
  await call('PUT', '/api/enrollments/schedule', student, { courseId: blended.id, scheduleId: k16.id }, 403);
  await call('POST', `/api/admin/schedules/${k16.id}/assign-students`, student, { userIds: [student.id] }, 403);
  await call('POST', '/api/admin/schedules/transfer-student', student, { enrollmentId: 'x', toScheduleId: k16.id }, 403);

  // Đã thu tiền nhưng không cấp được quyền → NEEDS_REVIEW, đối soát lại cấp đúng 1 lần, không nhân đôi doanh thu.
  const buyer = await actor();
  const held = (await call('POST', '/api/checkout', buyer, { items: [{ courseId: selfPaced.id }] }, 201)).order;
  await db.user.update({ where: { id: buyer.id }, data: { role: 'INSTRUCTOR' } });
  assert.equal((await webhook(held, 200_000)).status, 'NEEDS_REVIEW');
  assert.equal(await db.enrollment.count({ where: { userId: buyer.id } }), 0);
  assert.equal((await stats()).needsReviewOrdersCount, before.needsReviewOrdersCount + 1);
  await db.user.update({ where: { id: buyer.id }, data: { role: 'HOC_VIEN' } });
  await call('POST', `/api/admin/checkout/orders/${held.id}/reconcile`, admin, { manualConfirm: true });
  assert.equal(await db.enrollment.count({ where: { userId: buyer.id } }), 1);
  assert.equal(await db.payment.count({ where: { orderId: held.id, status: 'SUCCEEDED' } }), 1);
  assert.equal((await stats()).revenueVnd, before.revenueVnd + 900_000);
  pass('X01 không tự chọn/gán ca, đơn PENDING chưa có quyền, webhook lặp đúng 1 Enrollment, SELF_PACED không vào chờ, đối soát NEEDS_REVIEW');

  // ---------- X02 ----------
  const view = async (user: User) => {
    const week = await call('GET', `/api/academic/my-timetable?date=${vnDate(1)}`, user);
    return { week, placement: week.placements.find((item: any) => item.courseId === blended.id) };
  };
  assert.equal((await view(student)).placement.placementState, 'WAITING_CLASS');
  const assign = (schedule: { id: string }, user: User) =>
    call('POST', `/api/admin/schedules/${schedule.id}/assign-students`, admin, { userIds: [user.id] });
  for (const user of [classmate, newcomer]) {
    await db.enrollment.create({ data: { courseId: blended.id, userId: user.id, completedCurriculumIndexes: '[]' } });
  }
  let mailStart = mails.length;
  assert.equal((await assign(k15, student)).assignedCount, 1);
  assert.equal(mails.length, mailStart); // lớp nháp: chưa gửi lịch
  const draft = await view(student);
  assert.deepEqual([draft.placement.placementState, draft.placement.currentSchedule], ['WAITING_PUBLISH', null]);
  assert.equal(draft.week.sessions.filter((session: any) => session.courseId === blended.id).length, 0);
  assert.ok(!JSON.stringify(draft.week).includes('v2-bi-mat') && !JSON.stringify(draft.week).includes('19:00'));
  const draftList = await call('GET', '/api/academic/my-schedule', student);
  const draftItem = draftList.find((item: any) => item.courseId === blended.id);
  assert.deepEqual([draftItem.placement.placementState, draftItem.assignedSchedules.length], ['WAITING_PUBLISH', 0]);
  assert.equal(draft.week.placements.find((item: any) => item.courseId === selfPaced.id).placementState, 'SELF_PACED');

  await call('POST', '/api/admin/schedules/publish', admin, { scheduleIds: [k15.id] });
  const published = await view(student);
  assert.equal(published.placement.placementState, 'PUBLISHED');
  assert.deepEqual(
    [published.placement.currentSchedule.id, published.placement.currentSchedule.time, published.placement.currentSchedule.instructorName],
    [k15.id, '19:00 - 20:30', 'GV K15']);
  const sessions = published.week.sessions.filter((session: any) => session.courseId === blended.id);
  assert.ok(sessions.length > 0 && sessions.every((session: any) => session.scheduleId === k15.id && session.meetLink));

  mailStart = mails.length;
  const notices = (user: User) => db.notification.count({ where: { type: 'SCHEDULE_ASSIGNED', recipients: { some: { userId: user.id } } } });
  assert.equal((await assign(k15, classmate)).assignedCount, 1);
  assert.deepEqual(mails.slice(mailStart).map((mail) => mail.to), [classmate.email]);
  assert.deepEqual([await notices(student), await notices(classmate)], [0, 1]);
  pass('X02 lớp nháp WAITING_PUBLISH không lộ lịch; công bố PUBLISHED đúng lớp/giờ/GV; thêm người chỉ báo người mới');

  // ---------- X03 ----------
  await call('POST', '/api/my/schedule-conflicts', student, { courseId: blended.id, reason: '  ' }, 400);
  await call('POST', '/api/my/schedule-conflicts', student, { courseId: blended.id, reason: 'x'.repeat(1501) }, 400);
  await call('POST', '/api/my/schedule-conflicts', newcomer, { courseId: blended.id, reason: 'chưa có lớp' }, 400);
  await call('POST', '/api/my/schedule-conflicts', newcomer, { enrollmentId: (await enrollmentOf(blended.id, student.id)).id, reason: 'của người khác' }, 404);
  const openCountBefore = (await stats()).openScheduleConflictsCount;
  const firstReport = await call('POST', '/api/my/schedule-conflicts', student,
    { courseId: blended.id, reason: 'Trùng ca làm', targetScheduleId: k16.id }, 201);
  assert.equal(firstReport.updatedExisting, false);
  const second = await call('POST', '/api/my/schedule-conflicts', student,
    { enrollmentId: (await enrollmentOf(blended.id, student.id)).id, reason: 'Thêm: bận cả tối' });
  assert.deepEqual([second.updatedExisting, second.request.id], [true, firstReport.request.id]);
  assert.match(second.request.followUpNote, /bận cả tối/);
  assert.equal(await db.scheduleConflictRequest.count({ where: { userId: student.id } }), 1);
  assert.deepEqual(await classOf(student.id), [k15.id]);
  assert.equal((await call('GET', '/api/my/schedule-conflicts', student)).items.length, 1);
  assert.equal((await call('GET', '/api/my/schedule-conflicts', classmate)).items.length, 0);
  assert.equal((await stats()).openScheduleConflictsCount, openCountBefore + 1);
  await call('PUT', '/api/enrollments/schedule', student, { courseId: blended.id, scheduleId: k16.id }, 403);
  await call('GET', '/api/admin/schedule-conflicts', student, undefined, 403);
  // Hai lần gửi đồng thời vẫn chỉ 1 yêu cầu OPEN.
  const both = await Promise.all([1, 2].map((n) => request('POST', '/api/my/schedule-conflicts', classmate, { courseId: blended.id, reason: 'đồng thời ' + n })));
  assert.deepEqual(both.map((result) => result.status).sort(), [200, 201], JSON.stringify(both));
  assert.equal(await db.scheduleConflictRequest.count({ where: { userId: classmate.id, status: 'OPEN' } }), 1);
  pass('X03 báo 2 lần (kể cả đồng thời) vẫn 1 yêu cầu OPEN, giữ nguyên K15, học viên tự đổi lớp bị 403');

  // ---------- X04 ----------
  const listed = await call('GET', '/api/admin/schedule-conflicts?status=OPEN', admin);
  const mine = listed.items.find((item: any) => item.userId === student.id);
  assert.deepEqual([mine.currentSchedule.id, mine.openTargetSchedules.map((s: any) => s.id)], [k15.id, [k16.id]]);
  assert.equal(listed.summary.open, listed.openCount);
  assert.equal((await call('GET', '/api/admin/schedule-conflicts', outsider)).items.length, 0);
  assert.equal((await call('GET', '/api/admin/schedule-conflicts', instructor)).items.length, 2);

  const theirs = listed.items.find((item: any) => item.userId === classmate.id);
  const resolve1 = (id: string, user: User, body: object, expect = 200) =>
    call('POST', `/api/admin/schedule-conflicts/${id}/resolve`, user, body, expect);
  await resolve1(theirs.id, outsider, { decision: 'KEEP', staffNote: 'x' }, 403);
  await resolve1(theirs.id, admin, { decision: 'KEEP', staffNote: ' ' }, 400);
  const kept = await resolve1(theirs.id, instructor, { decision: 'KEEP', staffNote: 'Giữ lớp, có ghi hình' });
  assert.deepEqual([kept.request.status, kept.emailSummary.sent], ['RESOLVED_KEEP', 1]);
  assert.deepEqual(await classOf(classmate.id), [k15.id]);
  await resolve1(theirs.id, admin, { decision: 'KEEP', staffNote: 'lại' }, 409);

  // Bài nộp, điểm, tiến độ, buổi hoàn thành trước khi chuyển.
  const enrollment = await enrollmentOf(blended.id, student.id);
  const assignment = await db.classAssignment.create({
    data: { courseId: blended.id, scheduleId: k15.id, title: 'BT', description: 'BT', dueAt: new Date(Date.now() + 86_400_000), isPublished: true, createdById: instructor.id },
  });
  await db.assignmentSubmission.create({
    data: { assignmentId: assignment.id, userId: student.id, scheduleId: k15.id, contentText: 'bài làm', status: 'GRADED', grade: '9/10' },
  });
  const lesson = await db.lesson.create({ data: { courseId: blended.id, title: 'Bài 1', orderNo: 1 } });
  await db.lessonProgress.create({ data: { enrollmentId: enrollment.id, lessonId: lesson.id, status: 'COMPLETED', progress: 100 } });
  await db.sessionCompletion.create({
    data: { enrollmentId: enrollment.id, courseId: blended.id, scheduleId: k15.id, userId: student.id, sessionDate: vnDate(-7), verifiedById: instructor.id },
  });
  const snapshot = async () => ({
    submissions: await db.assignmentSubmission.findMany({ where: { userId: student.id } }),
    progress: await db.lessonProgress.findMany({ where: { enrollmentId: enrollment.id } }),
    completions: await db.sessionCompletion.findMany({ where: { enrollmentId: enrollment.id } }),
  });
  const kept0 = await snapshot();
  const orderCount = await db.courseOrder.count();
  const seats = async (scheduleId: string) => (await db.enrollment.findMany({ where: { courseId: blended.id } }))
    .filter((row) => JSON.parse(row.registeredScheduleIds).includes(scheduleId)).length;
  assert.deepEqual([await seats(k15.id), await seats(k16.id)], [2, 0]);

  const moved = await resolve1(mine.id, admin, { decision: 'TRANSFER', staffNote: 'Chuyển sang ca sáng', toScheduleId: k16.id });
  assert.deepEqual([moved.success, moved.request.status, moved.request.targetSchedule.id, moved.emailSummary.sent],
    [true, 'RESOLVED_TRANSFERRED', k16.id, 1]);
  assert.deepEqual([moved.transferLog.fromScheduleId, moved.transferLog.toScheduleId, moved.transferLog.effectiveDate], [k15.id, k16.id, vnDate(0)]);
  assert.deepEqual(await classOf(student.id), [k16.id]);
  assert.deepEqual([await seats(k15.id), await seats(k16.id)], [1, 1]);
  assert.deepEqual(await snapshot(), kept0);
  assert.equal(await db.courseOrder.count(), orderCount);
  assert.equal((await view(student)).placement.currentSchedule.id, k16.id);

  mailStart = mails.length;
  const cron = await fetch(origin + '/api/cron/remind-schedules', { headers: { authorization: 'Bearer ' + cronSecret } });
  assert.equal(cron.status, 200);
  const reminders = mails.slice(mailStart).filter((mail) => mail.to === student.email && mail.subject.includes(blended.title));
  assert.equal(reminders.length, 1);
  assert.ok(reminders[0].subject.includes('K16') && !reminders[0].subject.includes('K15'));
  assert.ok(mails.slice(mailStart).some((mail) => mail.to === classmate.email && mail.subject.includes('K15')));
  pass('X04 KEEP giữ K15; TRANSFER K15→K16 đổi cả 2 sĩ số, có effectiveDate, giữ bài/điểm/tiến độ, dừng nhắc K15');

  // ---------- X05 ----------
  const last = await klass(blended.id, 'K17', '14:00 - 15:30', { maxStudents: 1 });
  const rivals = [await actor(), await actor()];
  const requests: string[] = [];
  for (const user of rivals) {
    await db.enrollment.create({ data: { courseId: blended.id, userId: user.id, completedCurriculumIndexes: '[]' } });
    await assign(k15, user);
    requests.push((await call('POST', '/api/my/schedule-conflicts', user, { courseId: blended.id, reason: 'xin đổi' }, 201)).request.id);
  }
  const secondAdmin = await actor('ADMIN');
  const race = await Promise.all(requests.map((id, index) => request('POST', `/api/admin/schedule-conflicts/${id}/resolve`,
    index ? secondAdmin : admin, { decision: 'TRANSFER', staffNote: 'chỗ cuối', toScheduleId: last.id })));
  assert.deepEqual(race.map((result) => result.status).sort(), [200, 409], JSON.stringify(race));
  const loser = race.findIndex((result) => result.status === 409);
  assert.equal(race[loser].body.code, 'CLASS_FULL');
  assert.deepEqual(await classOf(rivals[loser].id), [k15.id]);
  assert.equal((await db.scheduleConflictRequest.findUniqueOrThrow({ where: { id: requests[loser] } })).status, 'OPEN');
  assert.equal(await seats(last.id), 1);
  assert.equal(await db.classTransferLog.count({ where: { toScheduleId: last.id } }), 1);
  pass('X05 hai học vụ giành chỗ cuối: đúng 1 thành công, người kia 409 CLASS_FULL giữ lớp cũ và yêu cầu OPEN');

  // ---------- KPI ----------
  const after = await stats();
  assert.equal(after.waitingClassCount, before.waitingClassCount + 1); // chỉ còn newcomer
  await db.schedule.update({ where: { id: k16.id }, data: { meetLink: '' } });
  await call('POST', '/api/admin/enrollments', admin, { email: (await actor()).email, courseId: selfPaced.id }); // xóa cache KPI
  assert.equal((await stats()).upcomingMissingLinkCount, after.upcomingMissingLinkCount + 1);
  assert.ok(Number.isInteger(after.revenueVnd) && after.revenueVnd >= 0);
  pass('KPI: 5 trường thật theo dữ liệu');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
