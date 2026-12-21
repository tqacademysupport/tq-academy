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

// Chạy từ backend/: npm run test:v2-wave23  (dev.db chỉ được đọc, mọi ghi vào bản sao tạm)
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

const directory = await mkdtemp(join(tmpdir(), 'tq-v2w23-'));
const database = join(directory, 'v2w23.db');
const jwtSecret = 'local-v2-wave1-fixture-secret-without-external-access';
const checksumKey = 'v2-wave1-fixture-payos-checksum-key-1234567890';
const cronSecret = 'v2-wave1-cron-secret';
const originalFetch = globalThis.fetch;
const mails: { to: string; subject: string; html: string }[] = [];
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
    mails.push({ to: String(mail.to), subject: String(mail.subject), html: String(mail.html) });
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
  const weekday = (date: string) => ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(date).getUTCDay()];
  const shown = (date: string) => date.split('-').reverse().join('/');
  const at = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

  const [admin, teacher, otherTeacher, student, moved, stranger] = await Promise.all(
    [actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor()]);
  const course = (title: string, instructor = 'GV Khóa', extra: object = {}) => db.course.create({
    data: {
      title, instructor, instructorId: teacher.id, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: 500_000, salePrice: 500_000, status: 'active', thumbnail: '', curriculum: '[]', deliveryMode: 'BLENDED', ...extra,
    },
  });
  const main = await course('v23 lớp học');
  const day1 = vnDate(1), day2 = vnDate(8), day3 = vnDate(15), makeupDay = vnDate(16);
  const klass = (code: string, time: string, extra: object = {}) => db.schedule.create({
    data: {
      courseId: main.id, code, name: 'Lớp ' + code, days: weekday(day1), time, room: 'Phòng ' + code, teacherId: teacher.id,
      meetLink: 'https://meet.google.com/' + code, maxStudents: 10, isPublished: true, startDate: vnDate(-7), endDate: vnDate(60), ...extra,
    },
  });
  const a = await klass('A1', '08:00 - 09:30');
  const b = await klass('B1', '14:00 - 15:30', { teacherId: otherTeacher.id });
  const enroll = (userId: string, scheduleId: string) => db.enrollment.create({
    data: { courseId: main.id, userId, completedCurriculumIndexes: '[]', registeredScheduleId: scheduleId, registeredScheduleIds: JSON.stringify([scheduleId]) },
  });
  await enroll(student.id, a.id);
  await enroll(moved.id, b.id); // đã chuyển khỏi lớp A

  // ---------- H01: đổi / hủy / bù ----------
  const override = (body: object, user: User = admin) => call('POST', `/api/admin/schedules/${a.id}/overrides`, user, body, 201);
  const notices = (userId: string) => db.notification.findMany({
    where: { type: 'SCHEDULE_CHANGED', recipients: { some: { userId } } },
  });
  const expectChange = async (mailStart: number, previous: string, next: string, reason: string) => {
    for (const user of [student, teacher]) {
      const note = (await notices(user.id)).find((item) => item.content.includes(reason));
      assert.ok(note, `thiếu thông báo ${reason} cho ${user.email}`);
      for (const text of ['Thời gian cũ: ' + previous, 'Thời gian mới: ' + next, 'Lý do: ' + reason]) assert.ok(note.content.includes(text), note.content);
      const mail = mails.slice(mailStart).find((item) => item.to === user.email);
      assert.ok(mail && mail.html.includes(previous) && mail.html.includes(next) && mail.html.includes(reason));
    }
    assert.ok(!mails.slice(mailStart).some((item) => item.to === moved.email));
  };
  const slot = (date: string, time: string) => `${weekday(date).replace('Chủ Nhật', 'Chủ nhật')}, ${shown(date)} · ${time}`;

  let mailStart = mails.length;
  await override({ type: 'RESCHEDULED', originalDate: day1, sessionDate: day1, time: '10:00 - 11:30', note: 'GV bận sáng' });
  await expectChange(mailStart, slot(day1, '08:00 - 09:30'), slot(day1, '10:00 - 11:30'), 'GV bận sáng');
  mailStart = mails.length;
  await override({ type: 'CANCELLED', originalDate: day2, sessionDate: day2, note: 'Nghỉ lễ' });
  await expectChange(mailStart, slot(day2, '08:00 - 09:30'), 'không có (buổi học bị hủy)', 'Nghỉ lễ');
  mailStart = mails.length;
  await override({ type: 'MAKEUP', originalDate: day2, sessionDate: makeupDay, time: '19:00 - 20:30', note: 'Bù lễ' });
  await expectChange(mailStart, slot(day2, '08:00 - 09:30'), slot(makeupDay, '19:00 - 20:30'), 'Bù lễ');
  assert.equal((await notices(moved.id)).length, 0);
  const week = async (date: string) => (await call('GET', `/api/academic/my-timetable?startDate=${date}&endDate=${date}`, student)).sessions;
  assert.deepEqual((await week(day3)).map((s: any) => [s.time, s.status === 'CANCELLED', s.overrideId]), [['08:00 - 09:30', false, null]]);
  assert.equal(await db.scheduleSessionOverride.count({ where: { scheduleId: a.id } }), 3);
  pass('H01 đổi/hủy/bù báo đúng giờ cũ, giờ mới, lý do cho học viên lớp và giảng viên; buổi khác giữ nguyên');

  // ---------- H01: nhắc 30 phút (UTC+7) ----------
  const remind = server.runUpcomingSessionReminders30m;
  const reminderMails = (from: number) => mails.slice(from).filter((item) => item.subject.includes('Sắp đến giờ học')).map((item) => item.to);
  mailStart = mails.length;
  assert.equal((await remind(at(day1, '07:30'))).enqueued, 0); // giờ cũ
  assert.equal((await remind(at(day2, '07:30'))).enqueued, 0); // buổi hủy
  assert.equal((await remind(at(day1, '09:20'))).enqueued, 0); // ngoài cửa sổ 35 phút
  assert.equal((await remind(at(day1, '10:00'))).enqueued, 0); // đã bắt đầu
  const [first, again] = [await remind(at(day1, '09:30')), await remind(at(day1, '09:35'))];
  assert.deepEqual([first.enqueued, first.dispatched.sent, again.enqueued, again.skippedDuplicate], [1, 1, 0, 1]);
  assert.deepEqual(reminderMails(mailStart), [student.email]);
  await override({ type: 'RESCHEDULED', originalDate: day1, sessionDate: day1, time: '11:00 - 12:30', note: 'Dời lần hai' });
  assert.equal((await remind(at(day1, '09:40'))).enqueued, 0);
  assert.equal((await remind(at(day1, '10:30'))).enqueued, 1);
  assert.equal((await remind(at(makeupDay, '18:30'))).enqueued, 1);
  await db.schedule.update({ where: { id: a.id }, data: { isPublished: false } });
  assert.equal((await remind(at(day3, '07:30'))).enqueued, 0);
  await db.schedule.update({ where: { id: a.id }, data: { isPublished: true, time: '00:10 - 01:00' } });
  assert.equal((await remind(at(vnDate(14), '23:45'))).enqueued, 1); // vắt qua nửa đêm
  await db.schedule.update({ where: { id: a.id }, data: { time: '08:00 - 09:30' } });
  assert.equal((await fetch(origin + '/api/cron/remind-sessions-30m')).status, 401);
  for (const path of ['/api/cron/remind-sessions-30m', '/api/cron/remind-schedules?mode=30m', '/api/cron/remind-schedules?include30m=true']) {
    const response = await fetch(origin + path, { headers: { authorization: 'Bearer ' + cronSecret } });
    const body = await response.json() as any;
    assert.equal(response.status, 200);
    assert.ok('enqueued' in (body.reminders30m ?? body), path);
  }
  pass('H01 nhắc 30 phút UTC+7: bỏ buổi hủy/giờ cũ/lớp nháp, đúng 1 lần, không nhắc người đã chuyển lớp, 3 đường cron');

  // ---------- H02 ----------
  const doc = (title: string, scheduleId: string | null, accessLevel: string) => db.studyDocument.create({
    data: { title, courseId: main.id, scheduleId, accessLevel, fileUrl: 'https://files.example.test/' + title },
  });
  const classDoc = await doc('lop-a', a.id, 'PUBLIC');
  await doc('chung', null, 'STUDENT');
  const otherDoc = await doc('lop-b', b.id, 'STUDENT');
  const lesson = await db.lesson.create({ data: { courseId: main.id, title: 'Bài 1', orderNo: 1, status: 'PUBLISHED' } });
  await db.studyDocument.update({ where: { id: otherDoc.id }, data: { lessonId: lesson.id } });
  const recording = (title: string, scheduleId: string | null) => db.sessionRecording.create({
    data: { courseId: main.id, courseTitle: main.title, scheduleId, title, sessionDate: day1, videoUrl: 'https://video.example.test/' + title },
  });
  await recording('rec-a', a.id);
  await recording('rec-b', b.id);
  await recording('rec-chung', null);
  const dueAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 3 * 86_400_000);
  const assignment = (scheduleId: string) => db.classAssignment.create({
    data: { courseId: main.id, scheduleId, title: 'BT ' + scheduleId.slice(0, 4), dueAt, isPublished: true },
  });
  const asgA = await assignment(a.id);
  const asgB = await assignment(b.id);

  const detail = await call('GET', `/api/admin/schedules/${a.id}/session-detail?date=${day1}`, teacher);
  assert.equal(detail.recordings.length, 1);
  assert.deepEqual(detail.documents.map((d: any) => [d.title, d.scope]).sort(), [['chung', 'COURSE'], ['lop-a', 'CLASS']]);
  assert.deepEqual(detail.assignments.map((x: any) => [x.id, x.submissionCount, x.gradedCount]), [[asgA.id, 0, 0]]);

  await call('POST', `/api/documents/${classDoc.id}/download`, student);
  await call('POST', `/api/documents/${classDoc.id}/download`, stranger, undefined, 403);
  await call('POST', `/api/documents/${classDoc.id}/download`, moved, undefined, 403);
  await call('POST', `/api/documents/${classDoc.id}/download`, null, undefined, 401);
  await call('POST', `/api/documents/${otherDoc.id}/download`, student, undefined, 403);
  await call('GET', `/api/academic/assignments/${asgB.id}`, student, undefined, 403);
  await call('GET', `/api/academic/assignments/${asgA.id}`, stranger, undefined, 403);
  await call('GET', `/api/admin/schedules/${a.id}/session-detail?date=${day1}`, otherTeacher, undefined, 403);
  assert.deepEqual((await call('GET', '/api/recordings', student)).map((r: any) => r.title).sort(), ['rec-a', 'rec-chung']);
  assert.deepEqual((await call('GET', `/api/recordings?courseId=${main.id}`, moved)).map((r: any) => r.title).sort(), ['rec-b', 'rec-chung']);
  assert.deepEqual((await call('GET', `/api/learn/lessons/${lesson.id}`, student)).lesson.studyDocuments, []);
  // Đã chuyển B -> A: giữ video lớp B đăng trước khi chuyển, không thấy video đăng sau đó.
  await db.classTransferLog.create({
    data: { enrollmentId: (await db.enrollment.findFirstOrThrow({ where: { courseId: main.id, userId: moved.id } })).id, userId: moved.id, courseId: main.id, fromScheduleId: b.id, toScheduleId: a.id, transferredBy: admin.id },
  });
  await db.enrollment.update({
    where: { courseId_userId: { courseId: main.id, userId: moved.id } },
    data: { registeredScheduleId: a.id, registeredScheduleIds: JSON.stringify([a.id]) },
  });
  await db.sessionRecording.create({ data: {
    courseId: main.id, courseTitle: main.title, scheduleId: b.id, title: 'rec-b-moi', sessionDate: day1,
    videoUrl: 'https://video.example.test/moi', createdAt: new Date(Date.now() + 60_000),
  } });
  assert.deepEqual((await call('GET', '/api/recordings', moved)).map((r: any) => r.title).sort(), ['rec-a', 'rec-b', 'rec-chung']);

  const mine = await call('GET', '/api/academic/my-assignments', student);
  assert.equal(mine.activeAssignments[0].dueAt, dueAt.toISOString());
  const local = new Date(dueAt.getTime() + 7 * 3_600_000).toISOString();
  assert.deepEqual([mine.activeAssignments[0].dueDate, mine.activeAssignments[0].dueTime], [local.slice(0, 10), local.slice(11, 16)]);
  const timetable = await call('GET', `/api/academic/my-timetable?startDate=${local.slice(0, 10)}&endDate=${local.slice(0, 10)}`, student);
  assert.equal(timetable.assignmentDeadlines[0].dueAt, dueAt.toISOString());

  const summaryBefore = await call('GET', '/api/instructor/dashboard-summary', teacher);
  const submitted = (await call('POST', `/api/academic/assignments/${asgA.id}/submit`, student, { contentText: 'bài làm' })).submission;
  await db.discussion.create({ data: { courseId: main.id, scheduleId: a.id, authorId: student.id, title: 'Hỏi', content: 'Nội dung' } });
  const summary = await call('GET', '/api/instructor/dashboard-summary', teacher);
  assert.deepEqual([summary.pendingGradingCount, summary.unresolvedQuestionsCount],
    [summaryBefore.pendingGradingCount + 1, summaryBefore.unresolvedQuestionsCount + 1]);
  assert.equal(typeof summary.todayClassesCount, 'number');
  const outsiderSummary = await call('GET', '/api/instructor/dashboard-summary', await actor('INSTRUCTOR'));
  assert.deepEqual(outsiderSummary, { todayClassesCount: 0, pendingGradingCount: 0, unresolvedQuestionsCount: 0 });
  await call('GET', '/api/instructor/dashboard-summary', student, undefined, 403);

  const grade = (body: object, expect = 200) => call('PUT', `/api/admin/submissions/${submitted.id}/grade`, teacher, body, expect);
  const graded = () => db.notification.count({ where: { type: 'ASSIGNMENT_GRADED', recipients: { some: { userId: student.id } } } });
  const outbox = () => db.notificationOutbox.count({ where: { eventType: 'ASSIGNMENT_GRADED', recipientId: student.id } });
  await grade({ score: 7, publish: 'no' }, 400);
  const draft = (await grade({ score: 7, feedback: 'nháp bí mật', publish: false })).submission;
  assert.deepEqual([draft.status, draft.score, draft.gradedAt], ['SUBMITTED', 7, null]);
  assert.deepEqual([await graded(), await outbox()], [0, 0]);
  const studentViews = async () => [
    await call('GET', '/api/my/grades', student),
    await call('GET', '/api/academic/my-assignments', student),
    await call('GET', `/api/academic/assignments/${asgA.id}`, student),
  ];
  let [grades, list, one] = await studentViews();
  assert.ok(!JSON.stringify([grades, list, one]).includes('nháp bí mật'));
  assert.equal(grades.summary.gradedCount, 0);
  for (const item of [grades.items[0], list.activeAssignments[0].submission, one.submission, one.assignment.mySubmission]) {
    assert.deepEqual([item.status, item.score, item.maxScore, item.grade, item.feedback, item.gradedAt], ['SUBMITTED', null, null, '', '', null]);
  }
  assert.equal(one.canSubmit, true);
  const resubmitted = (await call('POST', `/api/academic/assignments/${asgA.id}/submit`, student, { contentText: 'bài sửa' })).submission;
  assert.deepEqual([resubmitted.score, resubmitted.feedback], [null, '']);
  const gradebook = await call('GET', `/api/admin/schedules/${a.id}/gradebook`, teacher);
  assert.deepEqual([gradebook.students[0].items[0].score, gradebook.students[0].averageScore10], [7, null]);

  await grade({ score: 8, feedback: 'Làm tốt', publish: true });
  assert.deepEqual([await graded(), await outbox()], [1, 1]);
  [grades, list, one] = await studentViews();
  for (const item of [grades.items[0], list.activeAssignments[0].submission, one.submission]) {
    assert.deepEqual([item.status, item.score, item.feedback], ['GRADED', 8, 'Làm tốt']);
    assert.ok(item.gradedAt);
  }
  await grade({ score: 1, publish: false }, 409);
  const after = await call('GET', `/api/admin/schedules/${a.id}/session-detail?date=${day1}`, teacher);
  assert.deepEqual([after.assignments[0].submissionCount, after.assignments[0].gradedCount], [1, 1]);
  pass('H02 session-detail đủ video/tài liệu/bài tập, người ngoài lớp 403, chấm nháp ẩn điểm, công bố hiện điểm + thông báo');

  // ---------- T01–T02 ----------
  const existingTikTok = await call('GET', '/api/courses?q=tiktok', null);
  const preExistingTikTokCount = Array.isArray(existingTikTok) ? existingTikTok.length : 0;
  const tik = await course('Khóa TikTok Đỉnh Cao');
  const spaced = await course('Bán hàng Tik  Tok');
  const named = await course('Dựng phim', 'Nguyễn Đức Thắng');
  const scopedIds = new Set([tik.id, spaced.id, named.id]);
  const ids = async (q: string, user: User | null = null) => {
    const body = await call('GET', '/api/courses?q=' + encodeURIComponent(q), user);
    return body.map((item: any) => item.id).filter((id: string) => scopedIds.has(id)).sort();
  };
  const both = [tik.id, spaced.id].sort();
  for (const q of ['TikTok', 'Tik Tok', 'tik tok', 'TIKTOK']) assert.deepEqual(await ids(q), both, q);
  for (const q of ['Nguyễn Đức Thắng', 'nguyen duc thang', 'NguyenDucThang', 'Nguyễn Đức Thắng'.normalize('NFD')]) {
    assert.deepEqual(await ids(q), [named.id], q);
  }
  assert.deepEqual(await ids('dinh cao', student), [tik.id]);
  assert.deepEqual(await ids('khong-co-khoa-nay'), []);
  const paged = await call('GET', '/api/courses?q=tiktok&page=1&pageSize=1', null);
  assert.deepEqual([paged.items.length, paged.total ?? paged.pagination?.total], [1, preExistingTikTokCount + 2]);
  pass('T01-T02 TikTok = Tik Tok, có dấu = không dấu, phân trang đúng tổng');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
