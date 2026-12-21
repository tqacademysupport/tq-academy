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

// Chạy từ backend/: npm run test:step2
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
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-step2-'));
const database = join(directory, 'step2.db');
const jwtSecret = 'local-step2-fixture-secret-without-external-access';
const originalFetch = globalThis.fetch;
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
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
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
      data: { name: `step2 ${role} ${serial}`, role, email: `step2-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: User | null, body?: unknown, expect = 200): Promise<any> => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (user) headers.authorization = 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret);
    const response = await fetch(origin + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, ownerInst, otherInst, studentA, studentB, outsider] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor(),
  ]);

  const course = await db.course.create({
    data: {
      title: 'Khóa Blended Bước 2', instructor: ownerInst.name, instructorId: ownerInst.id,
      type: 'single', deliveryMode: 'BLENDED', tag: 'step2', tagColor: '',
      originalPrice: 1_000_000, salePrice: 800_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const otherCourse = await db.course.create({
    data: {
      title: 'Khóa Khác', instructor: otherInst.name, instructorId: otherInst.id,
      type: 'single', deliveryMode: 'SELF_PACED', tag: 'other', tagColor: '',
      originalPrice: 500_000, salePrice: 500_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const classA = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp A', code: 'BLD-A', days: 'Thứ 2, 4', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/aaa-bbbb-ccc', teacherId: ownerInst.id, maxStudents: 10, isPublished: true,
    },
  });
  const classB = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp B', code: 'BLD-B', days: 'Thứ 3, 5', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/ddd-eeee-fff', teacherId: otherInst.id, maxStudents: 10, isPublished: true,
    },
  });

  // Cấp ghi danh + xếp lớp A cho studentA và lớp B cho studentB
  await call('POST', '/api/academic/assign-student', admin, { userId: studentA.id, courseId: course.id, scheduleIds: [classA.id], notifyEmail: false });
  await call('POST', '/api/academic/assign-student', admin, { userId: studentB.id, courseId: course.id, scheduleIds: [classB.id], notifyEmail: false });

  // ---------- 1. CRUD Chương & Bài học + RBAC chủ khóa ----------
  await call('POST', `/api/admin/courses/${course.id}/chapters`, otherInst, { title: 'Trái phép' }, 403);
  const ch1 = (await call('POST', `/api/admin/courses/${course.id}/chapters`, ownerInst, { title: 'Chương 1: Nhập môn', description: 'Mở đầu' }, 201)).chapter;
  const chOther = (await call('POST', `/api/admin/courses/${otherCourse.id}/chapters`, otherInst, { title: 'Chương khóa khác' }, 201)).chapter;
  assert.equal(ch1.orderNo, 1);

  await call('POST', `/api/admin/courses/${course.id}/lessons`, ownerInst, { title: 'Sai chương', chapterId: chOther.id }, 400);
  await call('POST', `/api/admin/courses/${course.id}/lessons`, otherInst, { title: 'Trái phép', chapterId: ch1.id }, 403);

  const previewLesson = (await call('POST', `/api/admin/courses/${course.id}/lessons`, ownerInst, {
    chapterId: ch1.id, title: 'Bài 1: Học thử miễn phí', videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    durationMinutes: 12, isPreview: true, status: 'PUBLISHED', content: 'Nội dung học thử',
  }, 201)).lesson;
  const paidLesson = (await call('POST', `/api/admin/courses/${course.id}/lessons`, ownerInst, {
    chapterId: ch1.id, title: 'Bài 2: Chuyên sâu', videoUrl: 'https://youtu.be/9bZkp7q19f0',
    durationMinutes: 25, isPreview: false, status: 'PUBLISHED', content: 'Nội dung trả phí',
  }, 201)).lesson;
  const draftLesson = (await call('POST', `/api/admin/courses/${course.id}/lessons`, ownerInst, {
    chapterId: ch1.id, title: 'Bài 3: Nháp', videoUrl: 'https://youtu.be/draft000001',
    isPreview: false, status: 'DRAFT',
  }, 201)).lesson;
  pass('CRUD Chương & Bài học: kiểm quyền chủ khóa và ràng buộc chương thuộc khóa');

  // ---------- 2. Học thử công khai & Trình học bài giảng + Tiến độ tách biệt ----------
  const publicCur = await call('GET', `/api/courses/${course.id}/curriculum`, null);
  assert.equal(publicCur.canLearn, false);
  assert.equal(publicCur.chapters[0].lessons.length, 2); // ẩn bài DRAFT
  assert.equal(publicCur.chapters[0].lessons[0].locked, false);
  assert.equal(publicCur.chapters[0].lessons[0].videoUrl, previewLesson.videoUrl);
  assert.equal(publicCur.chapters[0].lessons[1].locked, true);
  assert.equal(publicCur.chapters[0].lessons[1].videoUrl, null);
  assert.equal(publicCur.chapters[0].lessons[1].content, null);

  await call('GET', `/api/learn/courses/${course.id}`, outsider, undefined, 403);
  await call('GET', `/api/learn/lessons/${paidLesson.id}`, outsider, undefined, 403);
  assert.equal((await call('GET', `/api/learn/lessons/${previewLesson.id}`, outsider)).lesson.videoUrl, previewLesson.videoUrl);
  await call('PUT', `/api/learn/lessons/${paidLesson.id}/progress`, outsider, { progress: 50 }, 403);

  const learnView = await call('GET', `/api/learn/courses/${course.id}`, studentA);
  assert.equal(learnView.stats.totalLessons, 2);
  assert.equal(learnView.stats.completedLessons, 0);
  const p1 = (await call('PUT', `/api/learn/lessons/${paidLesson.id}/progress`, studentA, { lastPositionSec: 125, progress: 60 })).progress;
  assert.deepEqual([p1.status, p1.progress, p1.lastPositionSec], ['IN_PROGRESS', 60, 125]);
  const p2 = (await call('PUT', `/api/learn/lessons/${paidLesson.id}/progress`, studentA, { completed: true })).progress;
  assert.equal(p2.status, 'COMPLETED');
  assert.equal(p2.progress, 100);
  assert.ok(p2.completedAt);
  const learnAfter = await call('GET', `/api/learn/courses/${course.id}`, studentA);
  assert.deepEqual([learnAfter.stats.completedLessons, learnAfter.stats.percent], [1, 50]);
  assert.equal(await db.sessionCompletion.count({ where: { userId: studentA.id } }), 0);
  pass('Học thử, trình học bài giảng & LessonProgress tách bạch hoàn toàn với SessionCompletion');

  // ---------- 3. Tài liệu riêng theo lớp (StudyDocument.scheduleId) ----------
  await call('POST', '/api/documents', otherInst, {
    title: 'Tài liệu trái phép lớp A', courseId: course.id, scheduleId: classA.id,
    fileUrl: 'https://example.test/hack.pdf', accessLevel: 'STUDENT',
  }, 403);
  const docClassA = await call('POST', '/api/documents', ownerInst, {
    title: 'Slide riêng lớp A', courseId: course.id, scheduleId: classA.id,
    fileUrl: 'https://example.test/class-a.pdf', accessLevel: 'STUDENT',
  }, 201);
  const docCourseAll = await call('POST', '/api/documents', ownerInst, {
    title: 'Giáo trình chung khóa', courseId: course.id,
    fileUrl: 'https://example.test/course-all.pdf', accessLevel: 'STUDENT',
  }, 201);
  const docsForA = await call('GET', `/api/documents?courseId=${course.id}`, studentA);
  const docsForB = await call('GET', `/api/documents?courseId=${course.id}`, studentB);
  const aClassDoc = docsForA.find((d: any) => d.id === docClassA.id);
  const bClassDoc = docsForB.find((d: any) => d.id === docClassA.id);
  const bCourseDoc = docsForB.find((d: any) => d.id === docCourseAll.id);
  assert.deepEqual([aClassDoc.locked, aClassDoc.fileUrl, aClassDoc.scheduleCode], [false, 'https://example.test/class-a.pdf', 'BLD-A']);
  assert.deepEqual([bClassDoc.locked, bClassDoc.fileUrl], [true, '']);
  assert.deepEqual([bCourseDoc.locked, bCourseDoc.fileUrl], [false, 'https://example.test/course-all.pdf']);
  pass('StudyDocument.scheduleId: học viên lớp A mở được tài liệu lớp A, học viên lớp B bị khóa');

  // ---------- 4. Chấm bài, Sổ điểm lớp & Bảng điểm học viên ----------
  const asg = await db.classAssignment.create({
    data: {
      courseId: course.id, scheduleId: classA.id, title: 'Bài tập thực hành 01',
      description: 'Hoàn thành chiến dịch mẫu', dueAt: new Date(Date.now() + 86_400_000),
      isPublished: true, allowLate: true, createdById: ownerInst.id,
    },
  });
  const sub = (await call('POST', `/api/academic/assignments/${asg.id}/submit`, studentA, {
    contentText: 'Em đã hoàn thành đủ 3 bước', submissionUrl: 'https://example.test/work-1',
  })).submission;

  await call('PUT', `/api/admin/submissions/${sub.id}/grade`, otherInst, { score: 9, maxScore: 10 }, 403);
  await call('GET', `/api/admin/schedules/${classA.id}/gradebook`, otherInst, undefined, 403);
  await call('PUT', `/api/admin/submissions/${sub.id}/grade`, ownerInst, { score: 12, maxScore: 10 }, 400);

  const graded = (await call('PUT', `/api/admin/submissions/${sub.id}/grade`, ownerInst, {
    score: 8.5, maxScore: 10, feedback: 'Phân tích số liệu rất rõ ràng',
  })).submission;
  assert.deepEqual([graded.status, graded.score, graded.maxScore, graded.grade, graded.gradedById],
    ['GRADED', 8.5, 10, '8.5/10', ownerInst.id]);

  // Nộp lại bài đã chấm phải bị chặn 409 ALREADY_GRADED
  assert.equal((await call('POST', `/api/academic/assignments/${asg.id}/submit`, studentA, { contentText: 'Sửa lại' }, 409)).code, 'ALREADY_GRADED');

  // Học viên xem bảng điểm cá nhân & thông báo
  const myGrades = await call('GET', '/api/my/grades', studentA);
  assert.equal(myGrades.summary.gradedCount, 1);
  assert.equal(myGrades.summary.averageScore10, 8.5);
  assert.equal(myGrades.items[0].grade, '8.5/10');
  assert.equal(myGrades.items[0].feedback, 'Phân tích số liệu rất rõ ràng');
  const notifs = await call('GET', '/api/notifications', studentA);
  assert.ok(JSON.stringify(notifs).includes('Bài tập đã có điểm'));

  // Giảng viên lớp A xem sổ điểm lớp
  const gradebook = await call('GET', `/api/admin/schedules/${classA.id}/gradebook`, ownerInst);
  assert.equal(gradebook.assignments.length, 1);
  assert.equal(gradebook.students.length, 1);
  assert.equal(gradebook.students[0].averageScore10, 8.5);
  assert.equal(gradebook.students[0].items[0].grade, '8.5/10');
  pass('Chấm bài, thông báo có điểm, khóa nộp đè, bảng điểm học viên & sổ điểm lớp đạt đủ');

  // Dọn bài nháp để kiểm DELETE
  await call('DELETE', `/api/admin/lessons/${draftLesson.id}`, ownerInst);
  pass('DELETE bài học hoạt động đúng quyền');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
