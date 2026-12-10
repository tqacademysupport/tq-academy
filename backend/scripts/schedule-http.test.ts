import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

// Run from backend: npx tsx scripts/schedule-http.test.ts [--mock-mail]
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migration = join(backend, 'prisma', 'migrations', '20261210094500_schedule_dates_and_attendance', 'migration.sql');
const directory = await mkdtemp(join(tmpdir(), 'tq-schedule-http-'));
const database = join(directory, 'schedule.db');
const mockMail = process.argv.includes('--mock-mail');
const originalFetch = globalThis.fetch;
const deliveries: { to: string[]; subject: string }[] = [];
const jwtSecret = 'local-schedule-http-fixture-without-external-access';
let sendFailure = false;
let server: ReturnType<typeof import('../src/server.js').default.listen> | undefined;
let prisma: PrismaClient | undefined;

try {
  // Python's SQLite backup API takes a consistent read-only snapshot, including WAL data.
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-c', [
    'import pathlib, sqlite3, sys',
    'with sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True) as source, sqlite3.connect(sys.argv[2]) as target:',
    '    source.backup(target)',
    '    columns = {row[1] for row in target.execute("PRAGMA table_info(Schedule)")}',
    '    applied = {"startDate", "endDate"} <= columns and target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("SessionAttendance",)).fetchone()',
    '    if not applied:',
    '        target.executescript(pathlib.Path(sys.argv[3]).read_text(encoding="utf-8-sig"))',
  ].join('\n'), resolve(source), database, migration], { stdio: 'inherit' });

  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = jwtSecret;
  process.env.RESEND_API_KEY = mockMail ? 'fixture-key' : '';
  process.env.RESEND_FROM_EMAIL = mockMail ? 'fixture@example.test' : '';
  process.env.SMTP_EMAIL = '';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASSWORD = '';
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    assert.equal(String(input), 'https://api.resend.com/emails');
    assert.equal(mockMail, true);
    const { to, subject } = JSON.parse(String(init?.body));
    deliveries.push({ to, subject });
    return sendFailure ? new Response('{}', { status: 503 }) : Response.json({ id: 'fixture-email' });
  };

  prisma = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = prisma;
  const { default: app } = await import('../src/server.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;

  const prefix = 'schedule-http-fixture-';
  const semester = 'SCHEDULE-HTTP-TEST';
  const base = '/api/admin/schedules';
  const actor = async (name: string, role = 'USER') => prisma!.user.create({
    data: { name, role, email: `${prefix}${name}@example.test`, password: 'fixture', isEmailVerified: true },
  });
  const [admin, teacherA, teacherB, alice, bob, daniel, dana, legacy, raceA, raceB] = await Promise.all([
    actor('admin', 'ADMIN'), actor('teacher-a', 'INSTRUCTOR'), actor('teacher-b', 'INSTRUCTOR'),
    actor('alice'), actor('bob'), actor('daniel'), actor('dana'), actor('legacy'), actor('race-a'), actor('race-b'),
  ]);
  const call = async (
    path: string, user = admin, options: { method?: string; body?: unknown; expect?: number } = {},
  ) => {
    const response = await fetch(origin + path, {
      method: options.method || 'GET',
      headers: {
        authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret),
        'content-type': 'application/json',
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const payload = await response.json();
    assert.equal(response.status, options.expect ?? 200, `${options.method || 'GET'} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };
  const course = async (title: string, teacher: typeof teacherA) => prisma!.course.create({
    data: {
      title, instructor: teacher.name, instructorId: teacher.id, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: 0, salePrice: 0, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const [courseA, courseB, courseSameTeacher] = await Promise.all([
    course('RL01 fixture course', teacherA), course('RL02 fixture course', teacherB), course('Other teacher A course', teacherA),
  ]);
  const addEnrollment = async (courseId: string, userId: string, registeredScheduleId?: string) => prisma!.enrollment.create({
    data: { courseId, userId, completedCurriculumIndexes: '[]', registeredScheduleId },
  });
  const create = async (
    code: string, courseId: string, user: typeof admin, fields: Record<string, unknown> = {}, expect = 201,
  ) => call(base, user, {
    method: 'POST', expect, body: {
      code, name: code, courseId, semester, days: 'Thứ 2', time: '19:00 - 20:30', startDate: '2035-01-01', endDate: '2035-01-31',
      meetLink: `https://meet.example.test/${code.toLowerCase()}`, ...fields,
    },
  });

  const { schedule: rl01 } = await create('RL01', courseA.id, teacherA, { maxStudents: 1 });
  const { schedule: rl02 } = await create('RL02', courseB.id, teacherB, { maxStudents: 2, days: 'T2' });
  const conflict = await create('RL-CONFLICT', courseSameTeacher.id, teacherA, { days: 'Thu 2', instructorName: 'alternate label' }, 409);
  assert.equal(conflict.conflict.scheduleId, rl01.id);
  await create('RL-FORBIDDEN', courseB.id, teacherA, {}, 403);
  await create('RL-BAD-DATE', courseA.id, admin, { startDate: '2035-02-30' }, 400);
  const { schedule: later } = await create('RL-LATER', courseSameTeacher.id, teacherA, { startDate: '2035-02-01', endDate: '2035-02-28' });
  const updateConflict = await call(`${base}/${later.id}`, teacherA, {
    method: 'PUT', expect: 409, body: { startDate: '2035-01-29', endDate: '2035-02-28' },
  });
  assert.equal(updateConflict.conflict.scheduleId, rl01.id);
  const classes = await call(`${base}?semester=${semester}&publishStatus=DRAFT&scheduleId=${rl01.id}`, teacherA);
  assert.equal(classes.total, 1);
  assert.equal(classes.items[0].id, rl01.id);
  assert.equal(classes.items[0].startDate, '2035-01-01');
  assert.equal(classes.items[0].endDate, '2035-01-31');
  assert(classes.semesters.includes(semester));
  assert(classes.courses.every((row: { id: string }) => row.id !== courseB.id));
  console.log('PASS RL01/RL02 creation, date validation, instructor overlap on POST/PUT and scoped listing');

  const oldSchedule = await prisma.schedule.create({
    data: { courseId: courseA.id, name: 'Legacy class without shift', code: 'RL-OLD', semester, days: '', time: '', meetLink: '' },
  });
  await Promise.all([
    addEnrollment(courseA.id, alice.id), addEnrollment(courseA.id, bob.id), addEnrollment(courseA.id, daniel.id),
    addEnrollment(courseA.id, legacy.id, oldSchedule.id), addEnrollment(courseB.id, daniel.id),
  ]);
  const assign = async (scheduleId: string, userIds: string[], user = admin, expect = 200) =>
    call(`${base}/${scheduleId}/assign-students`, user, { method: 'POST', body: { userIds }, expect });
  assert.equal((await assign(rl02.id, [daniel.id], teacherB)).assignedCount, 1);
  const assignment = await assign(rl01.id, [daniel.id, alice.id, bob.id, dana.id], teacherA);
  assert.deepEqual(assignment.assigned.map((row: { userId: string }) => row.userId), [alice.id]);
  assert.deepEqual(assignment.skipped.map((row: { code: string }) => row.code), ['STUDENT_CONFLICT', 'FULL', 'NOT_ENROLLED']);
  assert.equal(assignment.schedule.enrolledCount, 1);
  assert.equal((await assign(rl01.id, [alice.id])).skipped[0].code, 'ALREADY_ASSIGNED');
  await assign(rl01.id, [bob.id], teacherB, 403);
  const waiting = await call(`${base}/unassigned-students?courseId=${courseA.id}&includeAssigned=true`, teacherA);
  assert.deepEqual(waiting.summary, { noClass: 2, noShift: 1, totalWaiting: 3, assigned: 1 });
  assert.equal(waiting.students.find((row: { userId: string }) => row.userId === legacy.id).assignmentStatus, 'NO_SHIFT');
  const search = await call(`${base}/unassigned-students?courseId=${courseA.id}&search=legacy`, teacherA);
  assert.deepEqual(search.students.map((row: { userId: string }) => row.userId), [legacy.id]);
  console.log('PASS bulk assignment outcomes, instructor RBAC and legacy NO_SHIFT');

  const { schedule: race } = await create('RL-RACE', courseA.id, teacherA, { time: '20:30 - 21:30', maxStudents: 1 });
  await Promise.all([addEnrollment(courseA.id, raceA.id), addEnrollment(courseA.id, raceB.id)]);
  const racers = await Promise.all([assign(race.id, [raceA.id]), assign(race.id, [raceB.id])]);
  assert.equal(racers.reduce((sum, response) => sum + response.assignedCount, 0), 1);
  assert.deepEqual(racers.flatMap((response) => response.skipped.map((row: { code: string }) => row.code)), ['FULL']);
  console.log('PASS concurrent requests reserve exactly one seat');

  const selectable = await call(`${base}/${rl01.id}/students`, teacherA);
  assert(selectable.availableStudents.some((student: { id: string }) => student.id === bob.id));
  assert(selectable.availableStudents.every((student: { id: string }) => student.id !== dana.id));

  const week = '2035-01-08';
  const myWeek = async (user: typeof alice) => call(`/api/academic/my-timetable?weekStart=${week}`, user);
  const draft = await myWeek(alice);
  assert.equal(draft.sessions.length, 0);
  assert.equal(draft.nextSession, null);
  assert.equal(draft.unpublishedCourses[0].status, 'UNPUBLISHED_SCHEDULE');
  assert(!JSON.stringify(draft).includes('meet.example.test'));
  const draftLegacy = await call('/api/academic/my-schedule', alice);
  assert.equal(draftLegacy[0].assignedSchedules.length, 0);
  const legacyEnrollment = await call('/api/enrollments', alice);
  assert.equal(legacyEnrollment[0].course.schedules.length, 0);
  const draftCatalog = await call('/api/courses?q=RL01+fixture+course', alice);
  assert.deepEqual(draftCatalog[0].schedules, []);
  assert.equal((await myWeek(bob)).unassignedCourses[0].status, 'WAITING_CLASS');
  const beforeStart = await call(`${base}/timetable?weekStart=2034-12-25&scheduleId=${rl01.id}`);
  assert.equal(beforeStart.sessions.length, 0);
  const afterEnd = await call(`${base}/timetable?weekStart=2035-02-05&scheduleId=${rl01.id}`);
  assert.equal(afterEnd.sessions.length, 0);
  const preview = await call(`${base}/publish-preview?scheduleIds=${rl01.id},${rl02.id}`);
  assert.deepEqual([preview.classCount, preview.draftCount, preview.publishedCount, preview.sessionCount, preview.studentCount], [2, 2, 0, 10, 2]);
  const scopedPreview = await call(`${base}/publish-preview?scheduleIds=${rl01.id},${rl02.id}`, teacherA);
  assert.equal(scopedPreview.classCount, 1);
  assert.equal(scopedPreview.issues[0].severity, 'error');
  await call(`${base}/publish`, teacherA, { method: 'POST', expect: 404, body: { scheduleIds: [rl01.id, rl02.id] } });
  const publish = async () => call(`${base}/publish`, admin, { method: 'POST', body: { scheduleIds: [rl01.id, rl02.id] } });
  const notificationFeed = () => call('/api/notifications', alice);
  assert(!(await notificationFeed()).some((notice: { type: string }) => notice.type === 'SCHEDULE_PUBLISHED'));
  const published = await publish();
  assert((await notificationFeed()).some((notice: { type: string }) => notice.type === 'SCHEDULE_PUBLISHED'));
  assert.equal(published.publishedCount, 2);
  assert.equal(published.emailSummary.total, 2);
  assert.equal(published.emailSummary.sent, mockMail ? 2 : 0);
  assert.equal(published.emailSummary.skipped, mockMail ? 0 : 2);
  assert.equal(published.emailSummary.failed, 0);
  if (!mockMail) assert(published.emailSummary.reason);
  const republished = await publish();
  assert.equal(republished.publishedAt, published.publishedAt);
  assert.equal(republished.emailSummary.skipped, 2);
  assert.equal(deliveries.length, mockMail ? 2 : 0);
  const notices = async (type: string) => (await prisma!.userNotification.findMany({
    where: { notification: { type }, userId: { in: [alice.id, daniel.id, bob.id] } },
  })).map((notice) => notice.userId).sort();
  assert.deepEqual(await notices('SCHEDULE_PUBLISHED'), [alice.id, daniel.id].sort());
  const publishedWeek = await myWeek(alice);
  assert.equal(publishedWeek.timezone, 'Asia/Ho_Chi_Minh');
  assert.equal(publishedWeek.sessions.length, 1);
  assert.equal(publishedWeek.sessions[0].scheduleId, rl01.id);
  assert.equal(publishedWeek.sessions[0].meetLink, rl01.meetLink);
  assert.equal(publishedWeek.sessions[0].startTime, '19:00');
  assert.equal(publishedWeek.nextSession.scheduleId, rl01.id);
  assert.deepEqual(publishedWeek.unpublishedCourses, []);
  const memberCatalog = await call('/api/courses?q=RL01+fixture+course', alice);
  const otherCatalog = await call('/api/courses?q=RL01+fixture+course', bob);
  const guestCatalog = await originalFetch(origin + '/api/courses?q=RL01+fixture+course').then((response) => response.json());
  assert.equal(memberCatalog[0].schedules[0].meetLink, rl01.meetLink);
  assert.equal(otherCatalog[0].schedules[0].meetLink, '');
  assert.equal(guestCatalog[0].schedules[0].meetLink, '');
  assert.equal((await call('/api/academic/my-schedule', bob))[0].allCourseSchedules[0].meetLink, '');
  assert((await myWeek(daniel)).sessions.every((session: { scheduleId: string }) => session.scheduleId === rl02.id));
  console.log('PASS publish preview, draft privacy, publication notices, timetable and email retry summary');

  const details = (scheduleId: string, date: string, user = admin, expect = 200) =>
    call(`${base}/${scheduleId}/session-detail?date=${date}`, user, { expect });
  const attendance = (scheduleId: string, date: string, user = admin, expect = 200, student = alice) =>
    call(`${base}/${scheduleId}/attendance`, user, {
      method: 'PUT', expect, body: { sessionDate: date, records: [{ userId: student.id, status: 'LATE', note: 'Fixture note' }] },
    });
  await details(rl01.id, week, teacherB, 403);
  await attendance(rl01.id, week, teacherB, 403);
  await attendance(rl01.id, week, teacherA, 400, daniel);
  assert.equal((await attendance(rl01.id, week, teacherA)).savedCount, 1);
  await attendance(rl01.id, week, teacherA);
  assert.equal(await prisma.sessionAttendance.count({ where: { scheduleId: rl01.id, sessionDate: week } }), 1);

  const recording = await prisma.sessionRecording.create({
    data: { courseId: courseA.id, courseTitle: courseA.title, scheduleId: rl01.id, sessionDate: week, title: 'RL01 recording', videoUrl: 'https://example.test/video' },
  });
  const absence = await prisma.absenceRequest.create({
    data: {
      courseId: courseA.id, courseTitle: courseA.title, scheduleId: rl01.id, userId: alice.id, studentName: alice.name,
      studentEmail: alice.email, sessionDate: week, reason: 'Fixture absence',
    },
  });
  const moved = '2035-01-09';
  const change = () => call(`${base}/${rl01.id}/overrides`, teacherA, {
    method: 'POST', expect: 201,
    body: { type: 'RESCHEDULED', originalDate: week, sessionDate: moved, time: '18:00 - 19:00', meetLink: 'https://meet.example.test/moved' },
  });
  sendFailure = mockMail;
  const changed = await change();
  assert.equal(changed.emailSummary.total, 1);
  assert.equal(changed.emailSummary.failed, mockMail ? 1 : 0);
  assert.equal(changed.emailSummary.skipped, mockMail ? 0 : 1);
  sendFailure = false;
  const retried = await change();
  assert.equal(retried.override.id, changed.override.id);
  if (mockMail) {
    assert.equal(retried.emailSummary.sent, 1);
    assert.equal((await change()).emailSummary.skipped, 1);
    assert.equal(deliveries.length, 4);
    assert.deepEqual(deliveries.at(-1)?.to, [alice.email]);
  }
  assert.deepEqual(await notices('SCHEDULE_CHANGED'), [alice.id]);
  await call(`${base}/${rl01.id}`, teacherA, { method: 'PUT', body: { days: 'Thứ 3', startDate: '2035-01-15' } });
  const timetable = await call(`${base}/timetable?weekStart=${week}&semester=${semester}&publishStatus=PUBLISHED`);
  assert.deepEqual(timetable.sessions.map((row: { scheduleId: string; date: string }) => [row.scheduleId, row.date]), [[rl02.id, week], [rl01.id, moved]]);
  assert.equal(timetable.sessions[1].overrideType, 'RESCHEDULED');
  assert.equal((await myWeek(alice)).sessions[0].meetLink, 'https://meet.example.test/moved');
  const detail = await details(rl01.id, moved, teacherA);
  assert.equal(detail.students[0].attendanceStatus, 'LATE');
  assert.equal(detail.students[0].attendanceNote, 'Fixture note');
  assert.equal(detail.recordings[0].id, recording.id);
  assert.equal(detail.absenceRequests[0].id, absence.id);
  assert(detail.recentEmailLogs.some((log: { recipient: string }) => log.recipient === alice.email));
  assert.equal((await details(rl02.id, week, teacherB)).recordings.length, 0);
  assert.equal((await attendance(rl01.id, moved, teacherA)).savedCount, 1);
  console.log('PASS moved RL01 retains original attendance, recording and absence; RL02 is unaffected; attendance is writable');

  const override = (body: Record<string, unknown>) => call(`${base}/${rl01.id}/overrides`, teacherA, {
    method: 'POST', expect: 201, body: { ...body, notifyEmail: false },
  });
  await override({ type: 'MAKEUP', sessionDate: '2035-02-06', time: '09:00 - 10:00' });
  await override({ type: 'CANCELLED', originalDate: '2035-02-07', sessionDate: '2035-02-07' });
  const outside = await call(`${base}/timetable?weekStart=2035-02-05&scheduleId=${rl01.id}`);
  assert.deepEqual(outside.sessions.map((row: { overrideType: string }) => row.overrideType), ['MAKEUP', 'CANCELLED']);
  assert.equal(outside.sessions[1].meetLink, '');
  assert.deepEqual(await notices('SCHEDULE_CHANGED'), [alice.id, alice.id, alice.id]);
  console.log(`PASS makeup/cancelled overrides outside date range and web notification with email disabled (${mockMail ? 'mock mail' : 'SMTP absent'})`);
} finally {
  globalThis.fetch = originalFetch;
  if (server) await new Promise<void>((done) => server!.close(() => done()));
  if (prisma) await prisma.$disconnect();
  await rm(directory, { recursive: true, force: true, maxRetries: 3 });
}
