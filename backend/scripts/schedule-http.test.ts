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
const academicMigration = join(backend, 'prisma', 'migrations', '20261210103500_academic_portal_v2', 'migration.sql');
const completionMigration = join(backend, 'prisma', 'migrations', '20261210110000_session_completion', 'migration.sql');
const p02Migration = join(backend, 'prisma', 'migrations', '20261219120000_class_teacher_delivery_mode', 'migration.sql');
const step2Migration = join(backend, 'prisma', 'migrations', '20261219163000_lessons_class_docs_grading', 'migration.sql');
const step3Migration = join(backend, 'prisma', 'migrations', '20261219170000_cart_course_orders_payos', 'migration.sql');
const step4Migration = join(backend, 'prisma', 'migrations', '20261219173000_notifications_read_outbox', 'migration.sql');
const step5Migration = join(backend, 'prisma', 'migrations', '20261219180000_reviews_discussions', 'migration.sql');
const step6Migration = join(backend, 'prisma', 'migrations', '20261219183000_course_categories', 'migration.sql');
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
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("ClassSession",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[4]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("SessionCompletion",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[5]).read_text(encoding="utf-8-sig"))',
    '    if not any(row[1] == "teacherId" for row in target.execute("PRAGMA table_info(Schedule)")):',
    '        target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("Chapter",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[7]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("CourseOrder",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[8]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("NotificationOutbox",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[9]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("CourseReview",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[10]).read_text(encoding="utf-8-sig"))',
    '    if not target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", ("CourseCategory",)).fetchone():',
    '        target.executescript(pathlib.Path(sys.argv[11]).read_text(encoding="utf-8-sig"))',
  ].join('\n'), resolve(source), database, migration, academicMigration, completionMigration, p02Migration, step2Migration, step3Migration, step4Migration, step5Migration, step6Migration], { stdio: 'inherit' });

  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = jwtSecret;
  process.env.RESEND_API_KEY = mockMail ? 'fixture-key' : '';
  process.env.RESEND_FROM_EMAIL = mockMail ? 'fixture@example.test' : '';
  process.env.SMTP_EMAIL = '';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASSWORD = '';
  process.env.TURNSTILE_SECRET_KEY = '';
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
  const studentTimetable = '/api/academic/my-timetable';
  const dayMs = 86_400_000;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date());
  const todayMs = Date.parse(today);
  const daysUntilMonday = (8 - new Date(todayMs).getUTCDay()) % 7;
  const firstMonday = todayMs + (14 + daysUntilMonday) * dayMs;
  const dateFrom = (time: number, days: number) => new Date(time + days * dayMs).toISOString().slice(0, 10);
  const classDate = (days: number) => dateFrom(firstMonday, days);
  const timetableRange = (startDate: string, endDate: string) => `${studentTimetable}?startDate=${startDate}&endDate=${endDate}`;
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
      code, name: code, courseId, semester, days: 'Thứ 2', time: '19:00 - 20:30', startDate: classDate(0), endDate: classDate(30),
      meetLink: `https://meet.example.test/${code.toLowerCase()}`, ...fields,
    },
  });

  const { schedule: rl01 } = await create('RL01', courseA.id, teacherA, { maxStudents: 1 });
  const { schedule: rl02 } = await create('RL02', courseB.id, teacherB, { maxStudents: 2, days: 'T2' });
  const conflict = await create('RL-CONFLICT', courseSameTeacher.id, teacherA, { days: 'Thu 2', instructorName: 'alternate label' }, 409);
  assert.equal(conflict.conflict.scheduleId, rl01.id);
  await create('RL-FORBIDDEN', courseB.id, teacherA, {}, 403);
  await create('RL-BAD-DATE', courseA.id, admin, { startDate: '2035-02-30' }, 400);
  const { schedule: later } = await create('RL-LATER', courseSameTeacher.id, teacherA, { startDate: classDate(31), endDate: classDate(58) });
  const updateConflict = await call(`${base}/${later.id}`, teacherA, {
    method: 'PUT', expect: 409, body: { startDate: classDate(28), endDate: classDate(58) },
  });
  assert.equal(updateConflict.conflict.scheduleId, rl01.id);
  const classes = await call(`${base}?semester=${semester}&publishStatus=DRAFT&scheduleId=${rl01.id}`, teacherA);
  assert.equal(classes.total, 1);
  assert.equal(classes.items[0].id, rl01.id);
  assert.equal(classes.items[0].startDate, classDate(0));
  assert.equal(classes.items[0].endDate, classDate(30));
  assert(classes.semesters.includes(semester));
  assert(classes.courses.every((row: { id: string }) => row.id !== courseB.id));
  console.log('PASS RL01/RL02 creation, date validation, instructor overlap on POST/PUT and scoped listing');

  const oldSchedule = await prisma.schedule.create({
    data: {
      courseId: courseA.id, name: 'Legacy class without shift', semester, days: '', time: '',
      meetLink: 'https://meet.example.test/legacy', startDate: classDate(0), endDate: classDate(30),
    },
  });
  const oldListing = await call(`${base}?scheduleId=${oldSchedule.id}`, teacherA);
  assert.equal(oldListing.items[0].needsClassAssignment, true);
  assert.equal(oldListing.summary.needsClassAssignment, 1);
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

  const week = classDate(7);
  const myWeek = async (user: typeof alice) => call(`${studentTimetable}?weekStart=${week}`, user);
  const quick = (id: string, body: Record<string, unknown>, user = teacherA, expect = 201) =>
    call(`${base}/${id}/quick-sessions`, user, { method: 'POST', body, expect });
  const extraDate = classDate(16);
  const single = { mode: 'single', sessionDate: extraDate, startTime: '18:00', endTime: '19:00', title: 'Ôn tập' };
  await quick(rl01.id, single, teacherB, 403);
  await quick(rl01.id, single, alice, 403);
  const quickConflict = await quick(rl01.id, { ...single, sessionDate: week, startTime: '19:30', endTime: '20:00' }, teacherA, 409);
  assert.equal(quickConflict.conflict.scheduleId, rl01.id);
  const draftExtra = await quick(rl01.id, single);
  assert.equal(draftExtra.createdCount, 1);
  assert.equal(draftExtra.override.type, 'MAKEUP');
  assert.equal(draftExtra.override.meetLink, rl01.meetLink);
  assert.equal(draftExtra.override.note, 'Ôn tập');
  assert.equal(draftExtra.emailSummary.total, 0);
  assert.equal((await call(timetableRange(extraDate, extraDate), alice)).sessions.length, 0);
  const rangePath = timetableRange(classDate(0), classDate(34));
  const draftRange = await call(rangePath, alice);
  assert.deepEqual(draftRange.sessions, []);
  assert.equal(draftRange.nextSession, null);
  assert.equal(draftRange.unpublishedCourses[0].status, 'UNPUBLISHED_SCHEDULE');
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
  const beforeStart = await call(`${base}/timetable?weekStart=${classDate(-7)}&scheduleId=${rl01.id}`);
  assert.equal(beforeStart.sessions.length, 0);
  const afterEnd = await call(`${base}/timetable?weekStart=${classDate(35)}&scheduleId=${rl01.id}`);
  assert.equal(afterEnd.sessions.length, 0);
  const preview = await call(`${base}/publish-preview?scheduleIds=${rl01.id},${rl02.id}`);
  assert.deepEqual([preview.classCount, preview.draftCount, preview.publishedCount, preview.sessionCount, preview.studentCount], [2, 2, 0, 11, 2]);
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

  assert.equal(publishedWeek.weekStart, week);
  assert.equal(publishedWeek.weekEnd, classDate(13));
  assert.equal(publishedWeek.startDate, publishedWeek.weekStart);
  assert.equal(publishedWeek.endDate, publishedWeek.weekEnd);
  assert.equal(publishedWeek.days.length, 7);
  const defaultWeek = await call(studentTimetable, alice);
  assert(defaultWeek.weekStart <= today && today <= defaultWeek.weekEnd);
  assert.equal(defaultWeek.days.length, 7);

  const [rangeA, rangeB] = await Promise.all([call(rangePath, alice), call(rangePath, daniel)]);
  const expectedCourse = (course: typeof courseA) => ({
    courseId: course.id, courseTitle: course.title, instructor: course.instructor,
  });
  assert.deepEqual(rangeA.courses, [expectedCourse(courseA)]);
  assert.deepEqual([...rangeB.courses].sort((a, b) => a.courseId.localeCompare(b.courseId)),
    [expectedCourse(courseA), expectedCourse(courseB)].sort((a, b) => a.courseId.localeCompare(b.courseId)));
  const expectedDates = [0, 7, 14, 21, 28].map(classDate);
  for (const [range, schedule] of [[rangeA, rl01], [rangeB, rl02]]) {
    assert.equal(range.today, today);
    assert.equal(range.startDate, classDate(0));
    assert.equal(range.endDate, classDate(34));
    assert.equal(range.days.length, 35);
    assert.equal(range.days[0].date, range.startDate);
    assert.equal(range.days.at(-1)?.date, range.endDate);
    assert.deepEqual(range.sessions.map((session: { date: string }) => session.date),
      schedule.id === rl01.id ? [...expectedDates, extraDate].sort() : expectedDates);
    assert(range.sessions.every((session: { scheduleId: string }) => session.scheduleId === schedule.id));
    assert.deepEqual(range.nextSession, range.sessions[0]);
  }
  const extraMonthStart = `${extraDate.slice(0, 7)}-01`;
  const [extraYear, extraMonth] = extraDate.split('-').map(Number);
  const extraMonthEnd = new Date(Date.UTC(extraYear, extraMonth, 0)).toISOString().slice(0, 10);
  const [monthView, timelineView] = await Promise.all([
    call(timetableRange(extraMonthStart, extraMonthEnd), alice),
    call(`${timetableRange(today, classDate(34))}&courseId=${courseA.id}`, alice),
  ]);
  const extraSessions = monthView.sessions.filter((session: { date: string }) => session.date === extraDate);
  assert.equal(extraSessions.length, 1);
  const [extraSession] = extraSessions;
  assert.deepEqual([extraSession.date, extraSession.startTime, extraSession.endTime, extraSession.overrideId],
    [extraDate, '18:00', '19:00', draftExtra.override.id]);
  assert.deepEqual(timelineView.sessions.find((session: { id: string }) => session.id === extraSession.id), extraSession);
  assert.equal((await call(timetableRange(extraDate, extraDate), daniel)).sessions.length, 0);
  const filtered = await call(`${rangePath}&courseId=${courseA.id}`, daniel);
  assert.deepEqual(filtered.courses, rangeB.courses);
  assert.deepEqual(filtered.sessions, []);
  assert.equal(filtered.nextSession, null);
  assert.equal(filtered.unassignedCourses[0].courseId, courseA.id);
  assert.deepEqual((await call(`${rangePath}&courseId=ALL`, daniel)).sessions, rangeB.sessions);
  const upcoming = await call(timetableRange(today, today), alice);
  assert.deepEqual(upcoming.sessions, []);
  assert.deepEqual(upcoming.nextSession, rangeA.nextSession);
  assert.equal((await call(timetableRange(today, dateFrom(todayMs, 119)), alice)).days.length, 120);
  for (const path of [
    timetableRange(today, dateFrom(todayMs, 120)), timetableRange(classDate(1), classDate(0)),
    timetableRange('2035-02-30', today), `${studentTimetable}?startDate=${today}`,
    `${studentTimetable}?startDate=&endDate=${today}`, `${rangePath}&startDate=${today}`,
  ]) {
    await call(path, alice, { expect: 400 });
  }
  console.log('PASS 35-day RL01/RL02 visibility, course filtering, next session outside range and 120-day validation');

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
  const moved = classDate(8);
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
  const movedRange = await call(rangePath, alice);
  assert(!movedRange.sessions.some((session: { date: string }) => session.date === week));
  const replacement = movedRange.sessions.find((session: { date: string }) => session.date === moved);
  assert.equal(replacement.status, 'RESCHEDULED');
  assert.equal(replacement.originalDate, week);
  assert.deepEqual((await call(rangePath, daniel)).sessions, rangeB.sessions);
  await call(`${base}/${rl01.id}`, teacherA, { method: 'PUT', body: { days: 'Thứ 3', startDate: classDate(14) } });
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
  await override({ type: 'MAKEUP', sessionDate: classDate(36), time: '09:00 - 10:00' });
  await override({ type: 'CANCELLED', originalDate: classDate(37), sessionDate: classDate(37) });
  const outside = await call(`${base}/timetable?weekStart=${classDate(35)}&scheduleId=${rl01.id}`);
  assert.deepEqual(outside.sessions.map((row: { overrideType: string }) => row.overrideType), ['MAKEUP', 'CANCELLED']);
  assert.equal(outside.sessions[1].meetLink, '');
  const overrideRange = await call(timetableRange(classDate(4), classDate(38)), alice);
  assert.equal(overrideRange.sessions.find((row: { date: string }) => row.date === classDate(36)).status, 'MAKEUP');
  const cancelled = overrideRange.sessions.find((row: { date: string }) => row.date === classDate(37));
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.meetLink, '');
  assert.deepEqual(await notices('SCHEDULE_CHANGED'), [alice.id, alice.id, alice.id]);
  console.log(`PASS makeup/cancelled overrides outside date range and web notification with email disabled (${mockMail ? 'mock mail' : 'SMTP absent'})`);

  const beforeQuickEmails = deliveries.length;
  const liveSingle = { ...single, sessionDate: classDate(38) };
  const liveExtra = await quick(rl01.id, liveSingle);
  assert.equal(liveExtra.emailSummary.total, 1);
  assert.equal(liveExtra.emailSummary.sent, mockMail ? 1 : 0);
  const duplicate = await quick(rl01.id, liveSingle);
  assert.equal(duplicate.override.id, liveExtra.override.id);
  assert.equal(deliveries.length - beforeQuickEmails, mockMail ? 1 : 0);
  assert.deepEqual(await notices('SCHEDULE_CHANGED'), [alice.id, alice.id, alice.id, alice.id]);
  await quick(rl01.id, { ...liveSingle, startTime: '18:30', endTime: '19:30' }, teacherA, 409);
  const secondExtra = await quick(rl01.id, { ...liveSingle, startTime: '19:00', endTime: '20:00' });
  assert.equal(secondExtra.emailSummary.sent, mockMail ? 1 : 0);
  assert.deepEqual((await call(timetableRange(liveSingle.sessionDate, liveSingle.sessionDate), alice)).sessions
    .map((session: { overrideId: string }) => session.overrideId), [liveExtra.override.id, secondExtra.override.id]);

  const recordedDate = classDate(15);
  assert.equal((await attendance(rl01.id, recordedDate, teacherA)).savedCount, 1);
  const recurring = {
    mode: 'recurring', days: ['T2', 'Thứ 5'], startDate: classDate(63), endDate: classDate(77), startTime: '18:00', endTime: '19:00',
  };
  await quick(rl01.id, {
    ...recurring, days: 'T2', startDate: classDate(35), endDate: classDate(56), startTime: '19:00', endTime: '20:00',
  }, teacherA, 409);
  const repeated = await quick(rl01.id, recurring, teacherA, 200);
  assert(repeated.createdCount > 1);
  assert.equal(repeated.createdCount, repeated.sessionsPreview.length);
  for (const session of repeated.sessionsPreview) {
    assert.equal(session.startTime, '18:00');
    assert.equal(session.endTime, '19:00');
  }
  assert.deepEqual((await call(timetableRange(recurring.startDate, recurring.endDate), alice)).sessions.map((session: { date: string }) => session.date),
    repeated.sessionsPreview.map((session: { date: string }) => session.date));
  const retained = await details(rl01.id, recordedDate, teacherA);
  assert.equal(retained.session.time, '19:00 - 20:30');
  assert.equal(retained.session.overrideType, null);
  assert.equal(retained.students[0].attendanceStatus, 'LATE');
  const retainedMoved = await details(rl01.id, moved, teacherA);
  assert.equal(retainedMoved.recordings[0].id, recording.id);
  assert.equal(retainedMoved.absenceRequests[0].id, absence.id);

  const legacyCode = await call(`${base}/${oldSchedule.id}`, admin, { method: 'PUT', body: { code: 'RL-OLD' } });
  assert.equal(legacyCode.schedule.meetLink, oldSchedule.meetLink);
  const reassigned = await call(`${base}/${oldSchedule.id}`, admin, { method: 'PUT', body: { days: 'T6', time: '09:00 - 10:00' } });
  assert.equal(reassigned.schedule.startDate, oldSchedule.startDate);
  assert.equal(reassigned.schedule.endDate, oldSchedule.endDate);
  assert.equal(reassigned.schedule.meetLink, oldSchedule.meetLink);
  assert.equal((await prisma.enrollment.findFirstOrThrow({ where: { userId: legacy.id } })).registeredScheduleId, oldSchedule.id);
  assert.equal((await call(`${base}?scheduleId=${oldSchedule.id}`)).items[0].needsClassAssignment, false);

  const dateAlreadyTaught = dateFrom(todayMs, -7);
  const { schedule: historic } = await create('RL-HISTORY', courseSameTeacher.id, teacherA, {
    days: dateAlreadyTaught, startDate: dateAlreadyTaught, endDate: dateAlreadyTaught, time: '08:00 - 09:00',
  });
  await quick(historic.id, {
    ...recurring, days: 'T6', startTime: '10:00', endTime: '11:00', meetLink: 'https://meet.example.test/updated',
  }, teacherA, 200);
  const historicalSession = (await details(historic.id, dateAlreadyTaught, teacherA)).session;
  assert.equal(historicalSession.time, historic.time);
  assert.equal(historicalSession.meetLink, historic.meetLink);
  assert.equal(historicalSession.changeType, null);
  console.log('PASS quick sessions, draft and published range views, email deduplication, recurrence and legacy reassignment');

  const horizon = dateFrom(todayMs, 90);
  const beyondHorizon = dateFrom(todayMs, 91);
  await addEnrollment(courseSameTeacher.id, bob.id, later.id);
  const startLater = (date: string) => prisma!.schedule.update({
    where: { id: later.id },
    data: { isPublished: true, days: date, startDate: date, endDate: date },
  });
  await startLater(beyondHorizon);
  assert.equal((await call(timetableRange(today, today), bob)).nextSession, null);
  await startLater(horizon);
  assert.equal((await call(timetableRange(today, today), bob)).nextSession.date, horizon);
  console.log('PASS next session includes day +90 and excludes day +91');

  const courseV2 = await course('Facebook Ads V2 fixture', teacherB);
  await prisma.course.update({
    where: { id: courseV2.id }, data: { codePrefix: 'FBADS', curriculum: JSON.stringify(['Tổng quan', { title: 'Tạo chiến dịch' }]) },
  });
  // Reserve the first two numbers in the copied fixture, including when the source already has them.
  await prisma.schedule.updateMany({ where: { code: { startsWith: 'FBADS-' } }, data: { code: 'EXISTING-ACADEMIC-FIXTURE' } });
  await prisma.schedule.createMany({
    data: ['FBADS-01', 'FBADS-02'].map((code) => ({ courseId: courseV2.id, code, name: code, semester, time: '', meetLink: '' })),
  });
  const previewCodes = base + '/preview-codes?courseId=' + courseV2.id + '&count=2';
  assert.deepEqual(await call(previewCodes, teacherB), { coursePrefix: 'FBADS', nextCodes: ['FBADS-03', 'FBADS-04'] });
  await call(previewCodes, teacherA, { expect: 403 });
  const batch = (count: number, user = teacherB, expect = 201) => call(base + '/batch', user, {
    method: 'POST', expect, body: { courseId: courseV2.id, count, semester, instructorName: teacherB.name,
      maxStudents: 2, startDate: classDate(0), room: 'Phòng V2', meetLink: 'https://meet.example.test/course-v2' },
  });
  await batch(1, teacherA, 403);
  const { created: [classA, classB] } = await batch(2);
  assert.deepEqual([classA.code, classB.code], ['FBADS-03', 'FBADS-04']);
  const concurrentBatches = await Promise.all([batch(1), batch(1)]);
  assert.deepEqual(concurrentBatches.map(({ created }) => created[0].code).sort(), ['FBADS-05', 'FBADS-06']);
  const { schedule: renamed } = await call(base + '/' + classA.id, teacherB, {
    method: 'PUT', body: { code: 'CHANGED', instructorName: 'V2 instructor' },
  });
  assert.equal(renamed.code, classA.code);
  assert.equal((await call(base + '?scheduleId=' + classA.id, teacherB)).items[0].scheduleState, 'UNSCHEDULED');

  const createStudent = async (name: string) => {
    const { user } = await call('/api/admin/users', admin, {
      method: 'POST', body: { name, email: prefix + name + '@example.test', password: 'fixture-password', role: 'USER' },
    });
    assert.match(user.studentCode, /^HV-\d{4,}$/);
    assert.equal((await call('/api/auth/me', user)).studentCode, user.studentCode);
    return user;
  };
  const [v2Alice, v2Bob, v2Third] = await Promise.all(['v2-alice', 'v2-bob', 'v2-third'].map(createStudent));
  assert.equal(new Set([v2Alice.studentCode, v2Bob.studentCode, v2Third.studentCode]).size, 3);
  const v2Enrollment = await addEnrollment(courseV2.id, v2Alice.id);
  await addEnrollment(courseV2.id, v2Bob.id);
  await addEnrollment(courseV2.id, v2Third.id);
  const unassignedV2 = await call(base + '/unassigned-students?courseId=' + courseV2.id, teacherB);
  assert.equal(unassignedV2.students.find((row: { userId: string }) => row.userId === v2Alice.id).studentCode, v2Alice.studentCode);
  console.log('PASS academic v2 batch code preview, concurrent class/student codes, stable code on edits and ownership checks');

  const v2Config = {
    startDate: classDate(0), totalSessions: 15, holidays: [classDate(7)],
    weekdays: [{ day: 1, startTime: '08:00', endTime: '09:00' }, { day: 3, startTime: '09:00', endTime: '10:00' }],
  };
  const planPath = (id: string) => base + '/' + id + '/plan-sessions';
  const previewPlan = (id: string, body: unknown, user = teacherB, expect = 200) =>
    call(planPath(id) + '/preview', user, { method: 'POST', body, expect });
  const savePlan = (id: string, body: unknown, expect = 200) => call(planPath(id), teacherB, { method: 'POST', body, expect });
  await previewPlan(classA.id, v2Config, teacherA, 403);
  const v2Preview = await previewPlan(classA.id, v2Config);
  assert.equal(v2Preview.sessions.length, 15);
  assert.deepEqual(v2Preview.sessions.slice(0, 3).map((row: { sessionDate: string; title: string }) => [row.sessionDate, row.title]),
    [[classDate(0), 'Tổng quan'], [classDate(2), 'Tạo chiến dịch'], [classDate(9), 'Buổi 3']]);
  assert(!v2Preview.sessions.some((row: { sessionDate: string }) => row.sessionDate === classDate(7)));
  const planned = await savePlan(classA.id, {
    ...v2Config, sessions: v2Preview.sessions.map((row: { sessionNumber: number }) =>
      row.sessionNumber === 2 ? { ...row, title: 'Buổi chỉnh riêng', startTime: '10:00', endTime: '11:00', isCustomEdited: true } : row),
  });
  assert.equal(planned.sessions.length, 15);
  const plannedClass = (await call(base + '?scheduleId=' + classA.id, teacherB)).items[0];
  assert.equal(plannedClass.sessionCount, 15);
  assert.equal(plannedClass.scheduleState, 'DRAFT');
  assert.equal(plannedClass.isOverduePublish, false);
  await savePlan(classB.id, v2Config, 409);
  const plannedB = await savePlan(classB.id, {
    ...v2Config, weekdays: [{ day: 2, startTime: '10:00', endTime: '11:00' }],
  });
  const historicClass = concurrentBatches[0].created[0];
  const past = dateFrom(todayMs, -14);
  const historyConfig = { startDate: past, weekdays: [{ day: new Date(past).getUTCDay(), startTime: '05:00', endTime: '06:00' }], totalSessions: 2 };
  const historyPlan = await savePlan(historicClass.id, historyConfig);
  const historyPlanAgain = await savePlan(historicClass.id, {
    ...historyConfig, startDate: today,
  });
  assert.deepEqual(historyPlanAgain.sessions.map((row: { id: string; sessionDate: string }) => [row.id, row.sessionDate]),
    historyPlan.sessions.map((row: { id: string; sessionDate: string }) => [row.id, row.sessionDate]));
  assert.equal((await call(base + '?scheduleId=' + historicClass.id, teacherB)).items[0].isOverduePublish, true);
  await assign(classA.id, [v2Alice.id], teacherB);
  await assign(classB.id, [v2Bob.id], teacherB);
  assert.equal((await assign(classB.id, [v2Alice.id], teacherB)).skipped[0].code, 'CLASS_TRANSFER_REQUIRED');
  const roster = await call(base + '/' + classA.id + '/students', teacherB);
  assert.equal(roster.students[0].studentCode, v2Alice.studentCode);
  assert.equal((await call('/api/enrollments', v2Alice))[0].studentCode, v2Alice.studentCode);

  const linkedSession = planned.sessions[1];
  assert.equal((await attendance(classA.id, linkedSession.sessionDate, teacherB, 200, v2Alice)).savedCount, 1);
  const v2Recording = await prisma.sessionRecording.create({
    data: { courseId: courseV2.id, courseTitle: courseV2.title, scheduleId: classA.id, sessionDate: linkedSession.sessionDate,
      title: 'Video V2', videoUrl: 'https://example.test/v2-video' },
  });
  const v2Absence = await prisma.absenceRequest.create({
    data: { courseId: courseV2.id, courseTitle: courseV2.title, scheduleId: classA.id, sessionDate: linkedSession.sessionDate,
      userId: v2Alice.id, studentName: v2Alice.name, studentEmail: v2Alice.email, reason: 'Fixture V2' },
  });
  const assignmentRoot = '/api/academic/assignments/';
  const assignmentAdmin = '/api/admin/assignments/';
  const makeAssignment = async (scheduleId: string, title: string, fields: Record<string, unknown> = {}) =>
    (await call(base + '/' + scheduleId + '/assignments', teacherB, {
      method: 'POST', expect: 201, body: { title, description: 'Bài tập theo lớp', dueAt: classDate(5) + 'T23:30:00+07:00', ...fields },
    })).assignment;
  const assignmentA = await makeAssignment(classA.id, 'Bài A', { sessionId: linkedSession.id });
  const assignmentB = await makeAssignment(classB.id, 'Bài B');
  const draftAssignment = await makeAssignment(classB.id, 'Bài nháp', { isPublished: false });
  await call(base + '/' + classA.id + '/assignments', teacherA, { expect: 403 });
  await call(assignmentRoot + assignmentA.id, v2Bob, { expect: 403 });
  await call(assignmentRoot + assignmentA.id + '/submit', v2Bob, { method: 'POST', body: { contentText: 'Sai lớp' }, expect: 403 });
  await call(assignmentRoot + draftAssignment.id, v2Bob, { expect: 403 });
  await call(assignmentAdmin + draftAssignment.id, teacherB, { method: 'DELETE' });
  const replan = await savePlan(classA.id, v2Config);
  assert.equal(replan.sessions[1].title, 'Buổi chỉnh riêng');
  assert.equal(replan.sessions[1].id, linkedSession.id);
  const newSessionDate = classDate(3);
  const movedPlan = await savePlan(classA.id, {
    ...v2Config, sessions: replan.sessions.map((row: { id: string }) =>
      row.id === linkedSession.id ? { ...row, sessionDate: newSessionDate, isCustomEdited: true } : row),
  });
  assert.equal(movedPlan.sessions[1].id, linkedSession.id);
  const movedDetails = await details(classA.id, newSessionDate, teacherB);
  assert.equal(movedDetails.session.sessionId, linkedSession.id);
  assert.equal(movedDetails.session.sessionTitle, linkedSession.title);
  assert.equal(movedDetails.session.originalDate, linkedSession.sessionDate);
  assert.equal(movedDetails.students[0].attendanceStatus, 'LATE');
  assert.equal(movedDetails.recordings[0].id, v2Recording.id);
  assert.equal(movedDetails.absenceRequests[0].id, v2Absence.id);
  assert.equal((await prisma.classAssignment.findUniqueOrThrow({ where: { id: assignmentA.id } })).dueAt.toISOString(), assignmentA.dueAt);
  const publishV2 = await call(base + '/publish', teacherB, {
    method: 'POST', body: { scheduleIds: [classA.id, classB.id], notifyEmail: false },
  });
  assert.equal(publishV2.success, true);
  const adminV2Week = await call(base + '/timetable?scheduleId=' + classA.id + '&weekStart=' + classDate(0), teacherB);
  assert(adminV2Week.sessions.some((row: { sessionId: string; date: string }) => row.sessionId === linkedSession.id && row.date === newSessionDate));
  console.log('PASS academic v2 15 sessions, skipped holiday, curriculum, custom edits, historic lock, conflicts and moved session links');

  const myAssignments = '/api/academic/my-assignments';
  const v2Week = timetableRange(classDate(0), classDate(6)) + '&courseId=' + courseV2.id;
  const v2Before = await call(v2Week, v2Alice);
  assert.equal(v2Before.studentCode, v2Alice.studentCode);
  assert.equal(v2Before.myClasses[0].scheduleId, classA.id);
  assert.equal(v2Before.sessions.find((row: { sessionId: string }) => row.sessionId === linkedSession.id).date, newSessionDate);
  assert.deepEqual(v2Before.assignmentDeadlines.map((row: { assignmentId: string }) => row.assignmentId), [assignmentA.id]);
  assert.equal(v2Before.assignmentDeadlines[0].dueDate, classDate(5));
  assert.equal(v2Before.assignmentDeadlines[0].dueTime, '23:30');
  assert.equal(v2Before.assignmentDeadlines[0].submissionStatus, 'NOT_SUBMITTED');
  assert.deepEqual((await call(myAssignments, v2Alice)).activeAssignments.map((row: { id: string }) => row.id), [assignmentA.id]);
  assert.deepEqual((await call(myAssignments, v2Bob)).activeAssignments.map((row: { id: string }) => row.id), [assignmentB.id]);
  const submitted = (await call(assignmentRoot + assignmentA.id + '/submit', v2Alice, {
    method: 'POST', body: { contentText: 'Nội dung của Alice', submissionUrl: 'https://example.test/submission' },
  })).submission;
  assert.equal(submitted.status, 'SUBMITTED');
  assert.equal(submitted.scheduleId, classA.id);
  assert.equal((await call('/api/enrollments', v2Alice))[0].verifiedSessionsCount, 0);
  assert.equal((await call(v2Week, v2Alice)).myClasses[0].verifiedSessionsCount, 0);
  const teacherResults = await call(assignmentAdmin + assignmentA.id + '/submissions', teacherB);
  assert.deepEqual(teacherResults.summary, { totalStudents: 1, submitted: 1, late: 0, notSubmitted: 0, overdue: 0 });
  assert.equal(teacherResults.submissions[0].contentText, submitted.contentText);
  assert.equal(teacherResults.submissions[0].studentCode, v2Alice.studentCode);
  const teacherAssignment = (await call(base + '/' + classA.id + '/assignments', teacherB)).assignments[0];
  assert.equal(teacherAssignment.sessionId, linkedSession.id);
  assert.equal(teacherAssignment.submittedCount, 1);
  await call(assignmentAdmin + assignmentA.id, teacherB, { method: 'PUT', body: { dueAt: classDate(6) + 'T00:30:00' } });
  const deadlineVn = (await call(timetableRange(classDate(6), classDate(6)), v2Alice)).assignmentDeadlines[0];
  assert.equal(deadlineVn.dueDate, classDate(6));
  assert.equal(deadlineVn.dueTime, '00:30');
  assert.equal(deadlineVn.status, 'SUBMITTED');
  assert.equal((await prisma.classSession.findUniqueOrThrow({ where: { id: linkedSession.id } })).sessionDate, newSessionDate);
  const adjustPlanned = (sessionDate: string, expect: number) => call(base + '/' + classA.id + '/overrides', teacherB, {
    method: 'POST', expect, body: {
      type: 'RESCHEDULED', originalDate: linkedSession.sessionDate, sessionDate, time: '10:30 - 11:30', notifyEmail: false,
    },
  });
  await adjustPlanned(classDate(1), 409);
  const overrideDay = classDate(4);
  await adjustPlanned(overrideDay, 201);
  const overridden = await details(classA.id, overrideDay, teacherB);
  assert.equal(overridden.session.sessionId, linkedSession.id);
  assert.equal(overridden.recordings[0].id, v2Recording.id);
  assert.equal(overridden.absenceRequests[0].id, v2Absence.id);
  assert.equal(overridden.students[0].attendanceStatus, 'LATE');

  const transfer = (userId: string, user = teacherB, expect = 200, from: string | null = classA.id) => call(base + '/transfer-student', user, {
    method: 'POST', expect, body: { userId, courseId: courseV2.id, fromScheduleId: from, toScheduleId: classB.id, reason: 'Fixture transfer', notifyEmail: true },
  });
  await transfer(v2Alice.id, teacherA, 403);
  const { schedule: occupiedClass } = await create('V2-OCCUPIED', courseSameTeacher.id, teacherA, {
    days: 'T3', time: '10:30 - 11:30',
  });
  const otherEnrollment = await addEnrollment(courseSameTeacher.id, v2Alice.id, occupiedClass.id);
  const transferConflict = await transfer(v2Alice.id, teacherB, 409);
  assert.equal(transferConflict.conflict.scheduleId, occupiedClass.id);
  assert.equal(await prisma.classTransferLog.count({ where: { enrollmentId: v2Enrollment.id } }), 0);
  assert.equal((await prisma.enrollment.findUniqueOrThrow({ where: { id: v2Enrollment.id } })).registeredScheduleId, classA.id);
  await prisma.enrollment.delete({ where: { id: otherEnrollment.id } });
  const emailsBeforeTransfer = deliveries.length;
  const transferred = await transfer(v2Alice.id);
  assert.equal(transferred.enrollment.registeredScheduleId, classB.id);
  assert.equal(transferred.enrollment.studentCode, v2Alice.studentCode);
  assert.equal(transferred.nextSession.scheduleId, classB.id);
  assert.equal(transferred.transferLog.enrollmentId, v2Enrollment.id);
  assert.equal(transferred.transferLog.fromScheduleId, classA.id);
  assert.equal(transferred.transferLog.toScheduleId, classB.id);
  assert.equal((await transfer(v2Alice.id)).transferLog.id, transferred.transferLog.id);
  await transfer(v2Third.id, teacherB, 409, null);
  assert.equal(deliveries.length - emailsBeforeTransfer, mockMail ? 1 : 0);
  assert.equal(await prisma.classTransferLog.count({ where: { enrollmentId: v2Enrollment.id } }), 1);
  assert.equal(await prisma.userNotification.count({ where: { userId: v2Alice.id, notification: { type: 'CLASS_TRANSFERRED' } } }), 1);
  assert.equal((await call(base + '/' + classA.id + '/students', teacherB)).schedule.enrolledCount, 0);
  assert.equal((await call(base + '/' + classB.id + '/students', teacherB)).schedule.enrolledCount, 2);
  const after = await call(v2Week, v2Alice);
  assert.equal(after.studentCode, v2Alice.studentCode);
  assert.equal(after.myClasses[0].scheduleId, classB.id);
  assert(after.sessions.length && after.sessions.every((row: { scheduleId: string }) => row.scheduleId === classB.id));
  assert.deepEqual(after.assignmentDeadlines.map((row: { assignmentId: string }) => row.assignmentId), [assignmentB.id]);
  const myAfter = await call(myAssignments, v2Alice);
  assert.deepEqual(myAfter.activeAssignments.map((row: { id: string }) => row.id), [assignmentB.id]);
  assert.equal(myAfter.pastSubmissions[0].id, submitted.id);
  assert.equal(myAfter.pastSubmissions[0].scheduleCode, classA.code);
  assert.equal((await call(assignmentRoot + assignmentA.id, v2Alice)).submission.id, submitted.id);
  await call(assignmentRoot + assignmentA.id + '/submit', v2Alice, { method: 'POST', body: { contentText: 'Nộp lại' }, expect: 403 });
  assert.equal(await prisma.sessionAttendance.count({ where: { scheduleId: classA.id, userId: v2Alice.id, sessionDate: newSessionDate } }), 1);
  const overdueDue = dateFrom(todayMs, -1) + 'T23:59:59+07:00';
  const lateAllowed = await makeAssignment(classB.id, 'Nộp muộn', { dueAt: overdueDue, allowLate: true });
  const lateBlocked = await makeAssignment(classB.id, 'Quá hạn', { dueAt: overdueDue, allowLate: false });
  const lateSubmission = await call(assignmentRoot + lateAllowed.id + '/submit', v2Bob, {
    method: 'POST', body: { contentText: 'Bài nộp muộn' },
  });
  assert.equal(lateSubmission.submission.status, 'LATE');
  await call(assignmentRoot + lateBlocked.id + '/submit', v2Bob, { method: 'POST', body: { contentText: 'Quá hạn' }, expect: 409 });
  const lateReport = await call(assignmentAdmin + lateAllowed.id + '/submissions', teacherB);
  assert.equal(lateReport.summary.late, 1);
  assert.equal(lateReport.summary.overdue, 1);
  console.log('PASS academic v2 class assignment RBAC, local deadlines, late submissions, atomic transfer, capacity, preserved history and email deduplication');

  assert.equal((await assign(classA.id, [v2Third.id], teacherB)).assignedCount, 1);
  const enrollmentProgress = async (student: typeof v2Alice) => {
    const enrollments = await call('/api/enrollments', student);
    return enrollments.find((row: { courseId: string }) => row.courseId === courseV2.id);
  };
  const firstB = plannedB.sessions[0];
  const saveCompletion = (
    user: typeof admin, records: { userId: string; completed: boolean; note?: string }[], expect = 200, sessionDate = firstB.sessionDate,
  ) => call(`${base}/${classB.id}/session-completion`, user, {
    method: 'PUT', expect,
    body: { sessionDate, sessionId: firstB.id, records },
  });
  const updateLegacyProgress = (user: typeof admin, expect: number) => call('/api/enrollments/progress', user, {
    method: 'PUT', expect, body: { courseId: courseV2.id, userId: v2Alice.id, completedIndexes: [0, 1] },
  });
  const denied = { error: 'Tiến độ học tập do giảng viên phụ trách xác nhận. Học viên không thể tự cập nhật tiến độ.' };
  const recipients = [{ userId: v2Alice.id, completed: true, note: 'Hoàn thành bài thực hành' }, { userId: v2Bob.id, completed: true }];
  await updateLegacyProgress(teacherB, 200);
  assert.deepEqual(await updateLegacyProgress(v2Alice, 403), denied);
  assert.deepEqual(await updateLegacyProgress(teacherA, 403), denied);
  await saveCompletion(v2Alice, recipients, 403);
  await saveCompletion(teacherA, recipients, 403);
  await saveCompletion(teacherB, [...recipients, { userId: v2Third.id, completed: true }], 400);
  await call(`${base}/${classB.id}/attendance`, teacherB, {
    method: 'PUT', body: { sessionDate: firstB.sessionDate, records: [{ userId: v2Alice.id, status: 'PRESENT' }] },
  });
  const videos = await call(`/api/recordings?courseId=${courseV2.id}`, v2Alice);
  assert(videos.some((recording: { id: string }) => recording.id === v2Recording.id));
  assert.equal((await enrollmentProgress(v2Alice)).verifiedSessionsCount, 0);
  const beforeVerification = await details(classB.id, firstB.sessionDate, teacherB);
  const aliceBeforeVerification = beforeVerification.students.find((row: { userId: string }) => row.userId === v2Alice.id);
  assert.equal(aliceBeforeVerification.studentCode, v2Alice.studentCode);
  assert.equal(aliceBeforeVerification.attendanceStatus, 'PRESENT');
  assert.equal(aliceBeforeVerification.completionStatus, 'UNVERIFIED');

  const verified = await saveCompletion(teacherB, recipients);
  assert.equal(verified.verifiedCount, 2);
  assert.equal(verified.revokedCount, 0);
  const [aliceProgress, bobProgress, thirdProgress] = await Promise.all([v2Alice, v2Bob, v2Third].map(enrollmentProgress));
  assert.deepEqual([aliceProgress.verifiedSessionsCount, bobProgress.verifiedSessionsCount, thirdProgress.verifiedSessionsCount], [1, 1, 0]);
  assert.equal(aliceProgress.totalProgressSessions, 15);
  assert.equal(aliceProgress.progressPercent, 7);
  assert.deepEqual(aliceProgress.verifiedCurriculumIndexes, [0]);
  assert.deepEqual(aliceProgress.verifiedCompletions, [{
    sessionDate: firstB.sessionDate, sessionNumber: 1, curriculumIndex: 0,
    verifiedByName: teacherB.name, verifiedAt: verified.records[0].verifiedAt,
  }]);
  assert.deepEqual(aliceProgress.legacySelfCheckedIndexes, [0, 1]);
  const staffEnrollments = await call(`/api/enrollments?all=true&userId=${v2Alice.id}&courseId=${courseV2.id}`, teacherB);
  assert.equal(staffEnrollments[0].verifiedSessionsCount, 1);
  const classProgress = (await call(v2Week, v2Alice)).myClasses[0];
  assert.equal(classProgress.progressPercent, aliceProgress.progressPercent);
  assert.deepEqual(classProgress.verifiedCompletions, aliceProgress.verifiedCompletions);

  const verifiedAgain = await saveCompletion(teacherB, [{ userId: v2Alice.id, completed: true }]);
  const aliceCompletion = verified.records.find((record: { userId: string }) => record.userId === v2Alice.id);
  assert.equal(verifiedAgain.records[0].id, aliceCompletion.id);
  assert.equal((await enrollmentProgress(v2Alice)).verifiedSessionsCount, 1);
  const completionDetails = await details(classB.id, firstB.sessionDate, teacherB);
  const aliceDetails = completionDetails.students.find((row: { userId: string }) => row.userId === v2Alice.id);
  assert.equal(aliceDetails.attendanceStatus, 'PRESENT');
  assert.equal(aliceDetails.completionStatus, 'VERIFIED');
  assert.equal(aliceDetails.verifiedByName, teacherB.name);
  assert.equal(aliceDetails.verifiedAt, verifiedAgain.records[0].verifiedAt);
  assert.equal(aliceDetails.completionNote, recipients[0].note);
  const movedFirstB = classDate(5);
  await call(`${base}/${classB.id}/overrides`, teacherB, {
    method: 'POST', expect: 201, body: {
      type: 'RESCHEDULED', originalDate: firstB.sessionDate, sessionDate: movedFirstB, time: '10:00 - 11:00', notifyEmail: false,
    },
  });
  const movedCompletion = await details(classB.id, movedFirstB, teacherB);
  assert.equal(movedCompletion.students.find((row: { userId: string }) => row.userId === v2Alice.id).completionStatus, 'VERIFIED');
  const verifiedAfterMove = await saveCompletion(teacherB, [{ userId: v2Alice.id, completed: true }], 200, movedFirstB);
  assert.equal(verifiedAfterMove.records[0].id, aliceCompletion.id);
  assert.equal(verifiedAfterMove.records[0].sessionDate, movedFirstB);
  assert.equal((await enrollmentProgress(v2Alice)).verifiedSessionsCount, 1);

  const revoked = await saveCompletion(admin, [{ userId: v2Alice.id, completed: false }], 200, movedFirstB);
  assert.equal(revoked.verifiedCount, 0);
  assert.equal(revoked.revokedCount, 1);
  assert.equal(revoked.records[0].id, aliceCompletion.id);
  assert.equal((await enrollmentProgress(v2Alice)).verifiedSessionsCount, 0);
  assert.equal((await enrollmentProgress(v2Bob)).verifiedSessionsCount, 1);
  await call(base + '/transfer-student', teacherB, {
    method: 'POST',
    body: { userId: v2Bob.id, courseId: courseV2.id, fromScheduleId: classB.id, toScheduleId: classA.id },
  });
  const firstA = planned.sessions[0];
  await call(base + '/' + classA.id + '/session-completion', teacherB, {
    method: 'PUT',
    body: {
      sessionDate: firstA.sessionDate, sessionId: firstA.id,
      records: [{ userId: v2Bob.id, completed: true }],
    },
  });
  assert.equal((await enrollmentProgress(v2Bob)).verifiedSessionsCount, 1);
  const legacyProgress = await prisma.enrollment.findUniqueOrThrow({ where: { id: v2Enrollment.id } });
  assert.equal(legacyProgress.completedCurriculumIndexes, '[0,1]');
  console.log('PASS instructor-verified progress, class roster isolation, student RBAC, idempotency, independent attendance/submission and revocation');

  if (mockMail) {
    const registration = { name: 'Self registered V2', email: prefix + 'v2-register@example.test', password: 'fixture-password' };
    const response = await call('/api/auth/register', admin, { method: 'POST', body: registration });
    assert.equal(response.requireEmailVerification, true);
    const registered = await prisma.user.findUniqueOrThrow({ where: { email: registration.email } });
    assert.match(registered.studentCode ?? '', /^HV-\d{4,}$/);
    console.log('PASS academic v2 registration issues a student code');
  }

} finally {
  globalThis.fetch = originalFetch;
  if (server) await new Promise<void>((done) => server!.close(() => done()));
  if (prisma) await prisma.$disconnect();
  await rm(directory, { recursive: true, force: true, maxRetries: 3 });
}
