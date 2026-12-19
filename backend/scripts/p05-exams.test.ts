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

const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-p05-exams-'));
const database = join(directory, 'exams.db');
const jwtSecret = 'local-p05-exams-fixture-secret';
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
    RESEND_API_KEY: '', SMTP_HOST: '', TELEGRAM_BOT_TOKEN: '', GROQ_API_KEY: '',
  });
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
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `EUser ${serial}`, role, email: `euser-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: { id: string; role: string }, body?: unknown, expect = 200): Promise<any> => {
    const res = await fetch(origin + path, {
      method,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await res.json();
    assert.equal(res.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, owner, otherTeacher, student, unenrolled] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);

  const course = await db.course.create({
    data: {
      title: 'Khóa HSK 1', instructor: owner.name, instructorId: owner.id,
      type: 'single', deliveryMode: 'LIVE', tag: 'HSK1', tagColor: '',
      originalPrice: 1000000, salePrice: 800000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]' },
  });

  // 1. Create exam with inline questions
  await call('POST', `/api/admin/courses/${course.id}/exams`, student, { title: 'Đề 1' }, 403);
  await call('POST', `/api/admin/courses/${course.id}/exams`, otherTeacher, { title: 'Đề 1' }, 403);
  await call('POST', `/api/admin/courses/${course.id}/exams`, owner, {
    title: 'Đề lỗi',
    questions: [{ prompt: 'Câu 1', options: [{ content: 'A', isCorrect: false }, { content: 'B', isCorrect: false }] }],
  }, 400);

  const created = (await call('POST', `/api/admin/courses/${course.id}/exams`, owner, {
    title: 'Thi thử HSK 1 - Đề 01',
    durationMinutes: 20,
    maxAttempts: 2,
    passingScore: 1,
    status: 'PUBLISHED',
    questions: [
      {
        prompt: '"Nǐ hǎo" nghĩa là gì?',
        points: 1,
        explanation: 'Nǐ hǎo (你好) nghĩa là Xin chào.',
        options: [
          { content: 'Xin chào', isCorrect: true },
          { content: 'Tạm biệt', isCorrect: false },
        ],
      },
      {
        prompt: '"Xièxie" nghĩa là gì?',
        points: 1,
        explanation: 'Xièxie (谢谢) nghĩa là Cảm ơn.',
        options: [
          { content: 'Xin lỗi', isCorrect: false },
          { content: 'Cảm ơn', isCorrect: true },
        ],
      },
    ],
  }, 201)).exam;
  assert.equal(created.questions.length, 2);
  pass('POST /api/admin/courses/:courseId/exams: tạo đề + câu hỏi + đáp án đúng phân quyền');

  // 2. Student GET exam — MUST NOT leak isCorrect or explanation
  await call('GET', `/api/academic/exams/${created.id}`, unenrolled, undefined, 403);
  const stuExam = await call('GET', `/api/academic/exams/${created.id}`, student);
  assert.equal(stuExam.exam.questions.length, 2);
  assert.equal(stuExam.canAttempt, true);
  assert.equal('explanation' in stuExam.exam.questions[0], false);
  assert.equal('isCorrect' in stuExam.exam.questions[0].options[0], false);
  pass('GET /api/academic/exams/:id: không lộ đáp án đúng & giải thích cho học viên');

  // 3. Submit attempt 1 (1/2 -> passed because passingScore=1)
  const q1 = created.questions[0].question;
  const q2 = created.questions[1].question;
  const q1Right = q1.options.find((o: any) => o.isCorrect).id;
  const q2Wrong = q2.options.find((o: any) => !o.isCorrect).id;
  const q2Right = q2.options.find((o: any) => o.isCorrect).id;

  const sub1 = await call('POST', `/api/academic/exams/${created.id}/submit`, student, {
    answers: [
      { questionId: q1.id, selectedOptionId: q1Right },
      { questionId: q2.id, selectedOptionId: q2Wrong },
    ],
  }, 201);
  assert.equal(sub1.attempt.score, 1);
  assert.equal(sub1.maxScore, 2);
  assert.equal(sub1.attempt.passed, true);
  assert.equal(sub1.review[0].isCorrect, true);
  assert.equal(sub1.review[1].isCorrect, false);
  assert.equal(sub1.review[1].correctOptionId, q2Right);

  // 4. Submit attempt 2 (2/2) and attempt 3 -> 409 out of attempts
  const sub2 = await call('POST', `/api/academic/exams/${created.id}/submit`, student, {
    answers: [
      { questionId: q1.id, selectedOptionId: q1Right },
      { questionId: q2.id, selectedOptionId: q2Right },
    ],
  }, 201);
  assert.equal(sub2.attempt.score, 2);
  assert.equal(sub2.attempt.attemptNo, 2);

  await call('POST', `/api/academic/exams/${created.id}/submit`, student, { answers: [] }, 409);
  const listAfter = await call('GET', `/api/courses/${course.id}/exams`, student);
  assert.equal(listAfter.exams[0].canAttempt, false);
  assert.equal(listAfter.exams[0].attempts.length, 2);
  pass('POST /api/academic/exams/:id/submit: tự chấm điểm, trả giải thích, chặn quá số lượt (409)');
} finally {
  io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true });
}
