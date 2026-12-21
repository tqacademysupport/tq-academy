import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

// Chạy từ backend/: npx tsx scripts/lms31-soft-revoke-migration.test.ts
// Chỉ làm việc trên bản sao dev.db trong tmpdir(); không đụng dev.db gốc hay Supabase.
const backend = fileURLToPath(new URL('../', import.meta.url));
const name = '20261221153000_lms31_enrollment_soft_revoke';
const sqlitePath = join(backend, 'prisma', 'migrations', name, 'migration.sql');
const pgPath = join(backend, 'prisma', 'postgresql', `${name}.sql`);
const source = process.env.TQ_LMS31_TEST_SOURCE || join(backend, 'prisma', 'dev.db');

const dir = await mkdtemp(join(tmpdir(), 'tq-lms31-'));
const dbFile = join(dir, 'lms31.db');
await copyFile(source, dbFile);
const prisma = new PrismaClient({ datasourceUrl: `file:${dbFile.replace(/\\/g, '/')}` });

const strip = (sql: string) => sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const sqliteStatements = strip(await readFile(sqlitePath, 'utf8')).split(';').map((s) => s.trim()).filter(Boolean);
const run = (sql: string) => prisma.$executeRawUnsafe(sql);
const q = <T = Record<string, unknown>>(sql: string) => prisma.$queryRawUnsafe<T[]>(sql);
const n = async (t: string) => Number((await q<{ n: number | bigint }>(`SELECT COUNT(*) AS n FROM "${t}"`))[0].n);

try {
  // 1. Tĩnh: SQLite chỉ ALTER ADD COLUMN + CREATE INDEX IF NOT EXISTS.
  assert.equal(sqliteStatements.length, 5);
  assert.equal(sqliteStatements.filter((s) => /^ALTER TABLE "Enrollment" ADD COLUMN /.test(s)).length, 3);
  assert.equal(sqliteStatements.filter((s) => /^CREATE INDEX IF NOT EXISTS /.test(s)).length, 2);
  assert.ok(!sqliteStatements.some((s) => /\bDROP\b/i.test(s)), 'SQLite migration không được DROP');

  // 2. Tĩnh: PostgreSQL idempotent.
  const pgBody = strip(await readFile(pgPath, 'utf8'));
  const pgStatements = pgBody.split(';').map((s) => s.trim()).filter(Boolean);
  assert.equal(pgStatements.length, 5);
  assert.ok(!/\bDROP\b/i.test(pgBody), 'PostgreSQL SQL không được DROP');
  for (const s of pgStatements.filter((x) => x.startsWith('ALTER'))) assert.match(s, /^ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS /);
  for (const s of pgStatements.filter((x) => x.startsWith('CREATE'))) assert.match(s, /^CREATE INDEX IF NOT EXISTS /);
  assert.equal(pgStatements.filter((x) => !/^(ALTER|CREATE)/.test(x)).length, 0);

  // 3. Dữ liệu "cũ" (trước migration): nếu bản sao tạm sinh từ schema mới (CI), hạ 3 cột tạm về đúng trạng thái trước migration 3.1.
  let cols = (await q<{ name: string }>(`SELECT name FROM pragma_table_info('Enrollment')`)).map((c) => c.name);
  if (cols.includes('accessStatus')) {
    await run(`DROP INDEX IF EXISTS "Enrollment_userId_accessStatus_idx"`);
    await run(`DROP INDEX IF EXISTS "Enrollment_courseId_accessStatus_idx"`);
    for (const col of ['revokedReason', 'revokedAt', 'accessStatus']) {
      if (cols.includes(col)) await run(`ALTER TABLE "Enrollment" DROP COLUMN "${col}"`);
    }
    cols = (await q<{ name: string }>(`SELECT name FROM pragma_table_info('Enrollment')`)).map((c) => c.name);
  }
  assert.ok(!cols.includes('accessStatus'), 'bản sao tạm phải ở trạng thái trước cột accessStatus');
  const s = Date.now().toString(36);
  const id = (p: string) => `${p}-${s}`;
  const now = Date.now();
  await run(`INSERT INTO "User"(id,name,email,password,updatedAt) VALUES ('${id('u')}','T','lms31-${s}@example.test','x',${now})`);
  await run(`INSERT INTO "Course"(id,title,instructor,type,tag,tagColor,originalPrice,salePrice,status,thumbnail,curriculum,updatedAt) VALUES ('${id('c')}','T','I','ONLINE','t','c',0,0,'PUBLISHED','','[]',${now})`);
  await run(`INSERT INTO "Schedule"(id,courseId,name,time,meetLink) VALUES ('${id('s')}','${id('c')}','S','T','')`);
  await run(`INSERT INTO "AcademicClass"(id,code,name,courseId,updatedAt) VALUES ('${id('ac')}','C-${s}','L','${id('c')}',${now})`);
  await run(`INSERT INTO "Enrollment"(id,courseId,userId,completedCurriculumIndexes,updatedAt) VALUES ('${id('e')}','${id('c')}','${id('u')}','[]',${now})`);
  await run(`INSERT INTO "ClassEnrollment"(id,classId,studentId,enrollmentId) VALUES ('${id('ce')}','${id('ac')}','${id('u')}','${id('e')}')`);
  await run(`INSERT INTO "Lesson"(id,courseId,title,orderNo,updatedAt) VALUES ('${id('l')}','${id('c')}','L',1,${now})`);
  await run(`INSERT INTO "LessonProgress"(id,enrollmentId,lessonId,updatedAt) VALUES ('${id('lp')}','${id('e')}','${id('l')}',${now})`);
  await run(`INSERT INTO "SessionCompletion"(id,enrollmentId,courseId,scheduleId,userId,sessionDate,verifiedById) VALUES ('${id('sc')}','${id('e')}','${id('c')}','${id('s')}','${id('u')}','2026-12-21','${id('u')}')`);
  await run(`INSERT INTO "ScheduleConflictRequest"(id,enrollmentId,userId,courseId,reason,updatedAt) VALUES ('${id('cr')}','${id('e')}','${id('u')}','${id('c')}','r',${now})`);
  await run(`INSERT INTO "CourseOrder"(id,orderCode,userId,subtotalVnd,totalVnd,updatedAt) VALUES ('${id('o')}',${now},'${id('u')}',0,0,${now})`);
  await run(`INSERT INTO "CourseOrderItem"(id,orderId,courseId,courseTitle,unitPriceVnd,enrollmentId) VALUES ('${id('oi')}','${id('o')}','${id('c')}','T',0,'${id('e')}')`);
  await run(`INSERT INTO "ClassAssignment"(id,scheduleId,courseId,title,dueAt,updatedAt) VALUES ('${id('as')}','${id('s')}','${id('c')}','A',${now},${now})`);
  await run(`INSERT INTO "AssignmentSubmission"(id,assignmentId,userId,scheduleId,updatedAt) VALUES ('${id('sub')}','${id('as')}','${id('u')}','${id('s')}',${now})`);
  await run(`INSERT INTO "Exam"(id,courseId,title,durationMinutes,updatedAt) VALUES ('${id('x')}','${id('c')}','E',30,${now})`);
  await run(`INSERT INTO "ExamAttempt"(id,examId,userId,attemptNo,updatedAt) VALUES ('${id('xa')}','${id('x')}','${id('u')}',1,${now})`);

  const tables = ['Enrollment', 'ClassEnrollment', 'LessonProgress', 'SessionCompletion', 'ScheduleConflictRequest', 'CourseOrderItem', 'AssignmentSubmission', 'ExamAttempt'];
  const count = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await n(t)])));
  const before = await count();
  for (const t of tables) assert.ok(before[t] >= 1, `${t} phải có ít nhất 1 bản ghi fixture`);

  // 4. Áp migration SQLite.
  for (const stmt of sqliteStatements) await run(stmt);
  const idx = (await q<{ name: string }>(`SELECT name FROM pragma_index_list('Enrollment')`)).map((i) => i.name);
  assert.ok(idx.includes('Enrollment_userId_accessStatus_idx'));
  assert.ok(idx.includes('Enrollment_courseId_accessStatus_idx'));
  // Chạy lại: CREATE INDEX IF NOT EXISTS không lỗi; ALTER chỉ được lỗi "duplicate column".
  for (const stmt of sqliteStatements) {
    try { await run(stmt); } catch (e) { assert.match(String((e as Error).message), /duplicate column name/i); }
  }

  // 5. Bản ghi cũ tự có giá trị mặc định (qua SQL thô và qua Prisma Client).
  const raw = (await q<{ accessStatus: string; revokedAt: unknown; revokedReason: string }>(`SELECT accessStatus, revokedAt, revokedReason FROM "Enrollment" WHERE id='${id('e')}'`))[0];
  assert.equal(raw.accessStatus, 'ACTIVE');
  assert.equal(raw.revokedAt, null);
  assert.equal(raw.revokedReason, '');
  const viaClient = await prisma.enrollment.findUniqueOrThrow({ where: { id: id('e') } });
  assert.equal(viaClient.accessStatus, 'ACTIVE');
  assert.equal(viaClient.revokedAt, null);
  assert.equal(viaClient.revokedReason, '');
  assert.deepEqual(await count(), before, 'Migration không được làm đổi số bản ghi');

  // 6. Thu hồi mềm: không xóa gì.
  const revokedAt = new Date();
  await prisma.$transaction([
    prisma.enrollment.update({ where: { id: id('e') }, data: { accessStatus: 'REVOKED', revokedAt, revokedReason: 'Chuyển Học viên → Khách' } }),
    prisma.classEnrollment.update({ where: { id: id('ce') }, data: { status: 'REVOKED' } }),
  ]);
  assert.deepEqual(await count(), before, 'Thu hồi mềm phải giữ nguyên 100% bản ghi liên quan');
  const after = await prisma.enrollment.findUniqueOrThrow({ where: { id: id('e') } });
  assert.equal(after.accessStatus, 'REVOKED');
  assert.equal(after.revokedAt?.getTime(), revokedAt.getTime());
  assert.equal((await prisma.classEnrollment.findUniqueOrThrow({ where: { id: id('ce') } })).status, 'REVOKED');
  assert.equal((await prisma.courseOrderItem.findUniqueOrThrow({ where: { id: id('oi') } })).enrollmentId, id('e'));
  assert.equal(await prisma.enrollment.count({ where: { userId: id('u'), accessStatus: 'ACTIVE' } }), 0);

  console.log('lms31-soft-revoke-migration: OK');
} finally {
  await prisma.$disconnect();
  await rm(dir, { recursive: true, force: true });
}
