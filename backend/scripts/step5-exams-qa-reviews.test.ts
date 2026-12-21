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

// Chạy từ backend/: npm run test:step5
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

const directory = await mkdtemp(join(tmpdir(), 'tq-step5-'));
const database = join(directory, 'step5.db');
const jwtSecret = 'local-step5-fixture-secret-without-external-access';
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
    return Response.json({ id: 'fixture-mail' });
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
      data: { name: `step5 ${role} ${serial}`, role, email: `step5-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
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

  const [admin, ownerInst, otherInst, student1, student2, outsider] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor(),
  ]);
  const course = await db.course.create({
    data: {
      title: 'Khóa Step 5', instructor: ownerInst.name, instructorId: ownerInst.id,
      type: 'single', deliveryMode: 'BLENDED', tag: 's5', tagColor: '',
      originalPrice: 800_000, salePrice: 800_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  await call('POST', '/api/admin/enrollments', admin, { email: student1.email, courseId: course.id });
  await call('POST', '/api/admin/enrollments', admin, { email: student2.email, courseId: course.id });

  // ---------- 1. Thi thử đếm giờ & chấm trắc nghiệm tự động ----------
  await call('POST', '/api/admin/exams', otherInst, { courseId: course.id, title: 'Trái phép', durationMinutes: 15 }, 403);
  const exam = (await call('POST', '/api/admin/exams', ownerInst, {
    courseId: course.id, title: 'Kiểm tra giữa khóa', durationMinutes: 15, maxAttempts: 1, passingScore: 5, status: 'PUBLISHED',
  }, 201)).exam;

  const q1 = (await call('POST', `/api/admin/exams/${exam.id}/questions`, ownerInst, {
    prompt: '2 + 2 bằng mấy?', explanation: 'Phép cộng cơ bản', points: 5,
    options: [{ content: '3', isCorrect: false }, { content: '4', isCorrect: true }],
  }, 201)).question;
  const q2 = (await call('POST', `/api/admin/exams/${exam.id}/questions`, ownerInst, {
    prompt: 'Thủ đô Việt Nam?', explanation: 'Hà Nội', points: 5,
    options: [{ content: 'Hà Nội', isCorrect: true }, { content: 'Đà Nẵng', isCorrect: false }],
  }, 201)).question;

  await call('POST', `/api/exams/${exam.id}/attempts`, outsider, {}, 403);
  const myExams = await call('GET', '/api/my/exams', student1);
  assert.equal(myExams.length, 1);
  assert.equal(myExams[0].questionCount, 2);

  const started = (await call('POST', `/api/exams/${exam.id}/attempts`, student1, {}, 201)).attempt;
  // Khi đang làm bài tuyệt đối không lộ isCorrect và explanation
  assert.equal(started.questions[0].explanation, null);
  assert.ok(!('isCorrect' in started.questions[0].options[0]));

  // Chọn đúng q1, chọn sai q2
  const q1Correct = q1.options.find((o: any) => o.isCorrect).id;
  const q2Wrong = q2.options.find((o: any) => !o.isCorrect).id;
  await call('PUT', `/api/exam-attempts/${started.id}/answers`, student1, {
    answers: [{ questionId: q1.id, selectedOptionId: q1Correct }],
  });
  const submitted = await call('POST', `/api/exam-attempts/${started.id}/submit`, student1, {
    answers: [{ questionId: q2.id, selectedOptionId: q2Wrong }],
  });
  assert.equal(submitted.duplicate, false);
  assert.equal(submitted.attempt.score, 5);
  assert.equal(submitted.attempt.passed, true);
  assert.equal(submitted.attempt.questions[0].explanation, 'Phép cộng cơ bản');

  // Nộp lại idempotent & vượt maxAttempts = 1 trả 409
  assert.equal((await call('POST', `/api/exam-attempts/${started.id}/submit`, student1, {})).duplicate, true);
  assert.equal((await call('POST', `/api/exams/${exam.id}/attempts`, student1, {}, 409)).code, 'MAX_ATTEMPTS_REACHED');

  // Kiểm tra hết giờ trên student2
  const s2Attempt = (await call('POST', `/api/exams/${exam.id}/attempts`, student2, {}, 201)).attempt;
  await db.examAttempt.update({ where: { id: s2Attempt.id }, data: { startedAt: new Date(Date.now() - 20 * 60_000) } });
  assert.equal((await call('PUT', `/api/exam-attempts/${s2Attempt.id}/answers`, student2, {
    answers: [{ questionId: q1.id, selectedOptionId: q1Correct }],
  }, 409)).code, 'EXAM_TIME_EXPIRED');
  pass('Thi thử đếm giờ: ẩn đáp án khi đang thi, chấm tự động chính xác, khóa quá hạn & giới hạn lượt');

  // ---------- 2. Đánh giá khóa học ----------
  await call('POST', `/api/courses/${course.id}/reviews`, outsider, { rating: 5, comment: 'Chưa học' }, 403);
  await call('POST', `/api/courses/${course.id}/reviews`, student1, { rating: 5, comment: 'Khóa học rất thực tế' }, 201);
  const r2 = (await call('POST', `/api/courses/${course.id}/reviews`, student2, { rating: 3, comment: 'Ổn' }, 201)).review;
  const revList = await call('GET', `/api/courses/${course.id}/reviews`, null);
  assert.equal(revList.reviewCount, 2);
  assert.equal(revList.averageRating, 4);
  assert.equal((await db.course.findUniqueOrThrow({ where: { id: course.id } })).rating, 4);

  // Admin ẩn đánh giá r2 → rating tự tính lại 5.0
  await call('PATCH', `/api/admin/reviews/${r2.id}`, admin, { status: 'HIDDEN' });
  const revAfter = await call('GET', `/api/courses/${course.id}/reviews`, null);
  assert.equal(revAfter.reviewCount, 1);
  assert.equal(revAfter.averageRating, 5);
  pass('Đánh giá khóa học: chỉ học viên đã ghi danh, tự tính lại điểm trung bình & kiểm duyệt Admin');

  // ---------- 3. Hỏi đáp học tập ----------
  await call('GET', `/api/discussions?courseId=${course.id}`, outsider, undefined, 403);
  await call('POST', '/api/discussions', outsider, { courseId: course.id, title: 'Hỏi', content: 'Nội dung' }, 403);
  const disc = (await call('POST', '/api/discussions', student1, {
    courseId: course.id, title: 'Cách tối ưu ngân sách?', content: 'Em nên chạy test bao nhiêu ngày?',
  }, 201)).discussion;
  const reply = (await call('POST', `/api/discussions/${disc.id}/posts`, ownerInst, {
    content: 'Nên chạy test tối thiểu 3 ngày trước khi tăng ngân sách.',
  }, 201)).post;
  assert.equal(reply.isInstructorReply, true);
  assert.ok(JSON.stringify(await call('GET', '/api/notifications', student1)).includes('Giảng viên đã trả lời'));
  const resolved = (await call('PATCH', `/api/discussions/${disc.id}/resolve`, student1, { isResolved: true })).discussion;
  assert.equal(resolved.isResolved, true);
  pass('Hỏi đáp học tập: đúng phạm vi khóa học, gắn nhãn giảng viên trả lời, gửi thông báo & đánh dấu đã giải quyết');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
