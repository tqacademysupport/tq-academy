import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

// Chạy từ backend/: npx tsx scripts/lms3-migration.test.ts
// Chỉ làm việc trên bản sao dev.db trong tmpdir(); không đụng DB gốc.
const backend = fileURLToPath(new URL('../', import.meta.url));
const name = '20261221040000_lms3_rubric_assessment_ai';
const sqlitePath = join(backend, 'prisma', 'migrations', name, 'migration.sql');
const pgPath = join(backend, 'prisma', 'postgresql', `${name}.sql`);
const source = process.env.TQ_LMS3_TEST_SOURCE || join(backend, 'prisma', 'dev.db');

const dir = await mkdtemp(join(tmpdir(), 'tq-lms3-'));
const dbFile = join(dir, 'lms3.db');
await copyFile(source, dbFile);
const prisma = new PrismaClient({ datasourceUrl: `file:${dbFile.replace(/\\/g, '/')}` });

const sqliteStatements = (await readFile(sqlitePath, 'utf8'))
  .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
  .split(';').map((s) => s.trim()).filter(Boolean);

try {
  // 1. Dữ liệu cũ được bảo toàn: đếm các bảng hiện hữu trước và sau thao tác.
  const tables = ['User', 'Course', 'Schedule', 'Exam', 'ExamAttempt', 'AttemptAnswer', 'Question', 'ClassAssignment', 'AssignmentSubmission', 'SessionAttendance', 'LessonProgress'];
  const count = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, Number((await prisma.$queryRawUnsafe<{ n: number | bigint }[]>(`SELECT COUNT(*) AS n FROM "${t}"`))[0].n)])));
  const before = await count();

  // 2. Áp migration SQLite lần 2: CREATE IF NOT EXISTS không lỗi; ALTER chỉ được lỗi "duplicate column".
  let duplicates = 0;
  for (const stmt of sqliteStatements) {
    try { await prisma.$executeRawUnsafe(stmt); } catch (e) {
      assert.match(String((e as Error).message), /duplicate column name/i, `Lỗi không mong đợi: ${stmt.slice(0, 80)}`);
      duplicates += 1;
    }
  }
  assert.ok(duplicates > 0, 'dev.db phải đã có cột mới sau db push');

  // 3. SQL PostgreSQL idempotent: kiểm tra tĩnh.
  const pg = await readFile(pgPath, 'utf8');
  assert.ok(!/^\s*DROP\s/im.test(pg.split('\n').filter((l) => !l.startsWith('--')).join('\n')), 'PostgreSQL SQL không được DROP');
  for (const m of pg.matchAll(/^ALTER TABLE "\w+" ADD COLUMN (?!IF NOT EXISTS)/gm)) assert.fail(`ADD COLUMN thiếu IF NOT EXISTS: ${m[0]}`);
  for (const m of pg.matchAll(/^CREATE (?:UNIQUE )?(?:TABLE|INDEX) (?!IF NOT EXISTS)/gm)) assert.fail(`CREATE thiếu IF NOT EXISTS: ${m[0]}`);
  const fkAdds = (pg.match(/ADD CONSTRAINT/g) || []).length;
  const fkGuards = (pg.match(/IF NOT EXISTS \(SELECT 1 FROM pg_constraint/g) || []).length;
  assert.equal(fkAdds, fkGuards, 'Mỗi ADD CONSTRAINT phải có guard pg_constraint');

  // 4. Tạo/đọc dữ liệu mới.
  const suffix = Date.now().toString(36);
  const user = await prisma.user.create({ data: { email: `lms3-${suffix}@example.test`, name: 'LMS3 Test', password: 'x', role: 'TEACHER' } });
  const course = await prisma.course.findFirst();
  assert.ok(course, 'cần ít nhất 1 khóa học trong dev.db');
  const assignment = await prisma.classAssignment.findFirst({ include: { submissions: true } });

  const rubric = await prisma.rubric.create({ data: { title: 'Rubric test', courseId: course.id, createdById: user.id } });
  assert.equal(rubric.maxPoints, 10);
  assert.equal(rubric.isArchived, false);
  const c1 = await prisma.rubricCriterion.create({ data: { rubricId: rubric.id, title: 'Nội dung', maxPoints: 5, orderNo: 1 } });
  assert.equal(c1.weight, 1);
  assert.equal(c1.levels, '[]');
  await assert.rejects(prisma.rubricCriterion.create({ data: { rubricId: rubric.id, title: 'Trùng thứ tự', maxPoints: 5, orderNo: 1 } }), /Unique constraint/i);
  const c2 = await prisma.rubricCriterion.create({ data: { rubricId: rubric.id, title: 'Trình bày', maxPoints: 5, orderNo: 2 } });

  // Cần một bài nộp; nếu dev.db chưa có thì tạo bộ dữ liệu tối thiểu.
  let submissionId: string | undefined = assignment?.submissions[0]?.id;
  const createdIds: { assignmentId?: string; submissionId?: string } = {};
  if (!submissionId) {
    const schedule = await prisma.schedule.findFirst();
    assert.ok(schedule, 'cần ít nhất 1 lịch học trong dev.db');
    const a = await prisma.classAssignment.create({ data: { scheduleId: schedule.id, courseId: schedule.courseId, title: 'Bài test', dueAt: new Date(), rubricId: rubric.id } });
    createdIds.assignmentId = a.id;
    const s = await prisma.assignmentSubmission.create({ data: { assignmentId: a.id, userId: user.id, scheduleId: schedule.id } });
    createdIds.submissionId = s.id;
    submissionId = s.id;
    assert.equal(a.maxScore, 10);
    assert.equal(a.maxAttempts, 1);
    assert.equal(a.submissionType, 'ANY');
    assert.equal(a.status, 'PUBLISHED');
    assert.equal(s.version, 1);
    assert.equal(s.submissionHistory, '[]');
    assert.equal(s.isDraftGrade, false);
  }

  const score = await prisma.submissionRubricScore.create({ data: { submissionId, criterionId: c1.id, points: 4, gradedById: user.id } });
  assert.equal(score.comment, '');
  await assert.rejects(prisma.submissionRubricScore.create({ data: { submissionId, criterionId: c1.id, points: 3 } }), /Unique constraint/i);
  await prisma.submissionRubricScore.create({ data: { submissionId, criterionId: c2.id, points: 5 } });
  await assert.rejects(prisma.rubricCriterion.delete({ where: { id: c1.id } }), /foreign key|constraint/i, 'xóa tiêu chí đã chấm phải bị Restrict');

  const gh = await prisma.gradeHistory.create({ data: { submissionId, previousScore: 4, newScore: 9, maxScore: 10, previousStatus: 'SUBMITTED', newStatus: 'GRADED', reason: 'Chấm theo rubric', changedById: user.id, changedByName: 'LMS3 Test' } });
  assert.equal((await prisma.gradeHistory.findMany({ where: { submissionId } })).length, 1);
  assert.equal(gh.newScore, 9);

  const log = await prisma.aiUsageLog.create({ data: { actorId: user.id, feature: 'TEACHER_RUBRIC' } });
  assert.deepEqual([log.tokensIn, log.tokensOut, log.status, log.errorCode], [0, 0, 'SUCCESS', '']);

  // Mặc định các cột mở rộng của Question / Exam / Course.
  const q = await prisma.question.create({ data: { bankKey: `lms3-${suffix}`, type: 'SHORT_ANSWER', prompt: 'Q?', courseId: course.id } });
  assert.deepEqual([q.tags, q.answerKey, q.rubricGuide, q.source, q.archivedAt], ['[]', '', '', 'MANUAL', null]);
  const exam = await prisma.exam.create({ data: { courseId: course.id, title: 'Exam test', durationMinutes: 10 } });
  assert.deepEqual([exam.purpose, exam.shuffleQuestions, exam.showExplanation, exam.releasePolicy, exam.scheduleId], ['PRACTICE', false, 'AFTER_SUBMIT', 'IMMEDIATE', null]);
  const attempt = await prisma.examAttempt.create({ data: { examId: exam.id, userId: user.id, attemptNo: 1 } });
  assert.deepEqual([attempt.questionOrder, attempt.optionOrders, attempt.revision, attempt.gradingStatus], ['[]', '{}', 0, 'AUTO_GRADED']);
  const ans = await prisma.attemptAnswer.create({ data: { attemptId: attempt.id, questionId: q.id } });
  assert.deepEqual([ans.selectedOptionIds, ans.manualScore, ans.manualFeedback], ['[]', null, '']);
  assert.equal((await prisma.course.findUniqueOrThrow({ where: { id: course.id } })).completionRule, '');

  // Xóa rubric: criteria Cascade; assignment.rubricId SetNull.
  await prisma.submissionRubricScore.deleteMany({ where: { submissionId } });
  await prisma.rubric.delete({ where: { id: rubric.id } });
  assert.equal(await prisma.rubricCriterion.count({ where: { rubricId: rubric.id } }), 0);

  // Dọn dữ liệu test rồi so lại số lượng với ban đầu.
  await prisma.attemptAnswer.delete({ where: { id: ans.id } });
  await prisma.examAttempt.delete({ where: { id: attempt.id } });
  await prisma.exam.delete({ where: { id: exam.id } });
  await prisma.question.delete({ where: { id: q.id } });
  await prisma.gradeHistory.deleteMany({ where: { submissionId } });
  if (createdIds.submissionId) await prisma.assignmentSubmission.delete({ where: { id: createdIds.submissionId } });
  if (createdIds.assignmentId) await prisma.classAssignment.delete({ where: { id: createdIds.assignmentId } });
  await prisma.aiUsageLog.deleteMany({ where: { actorId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  assert.deepEqual(await count(), before, 'dữ liệu cũ phải được bảo toàn');

  console.log(`PASS lms3-migration (bản sao tại tmpdir, ${duplicates} ALTER lặp bị bỏ qua đúng dự kiến)`);
} finally {
  await prisma.$disconnect();
  await rm(dir, { recursive: true, force: true });
}
