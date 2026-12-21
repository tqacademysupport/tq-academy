import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

// Chạy từ backend/: npx tsx scripts/lms32-wave2-migration.test.ts
// Chỉ làm việc trên bản sao dev.db trong tmpdir(); không đụng dev.db gốc hay Supabase.
const backend = fileURLToPath(new URL('../', import.meta.url));
const name = '20261221190000_lms32_wave2_lesson_builder';
const w1 = '20261221183000_lms32_wave1_smart_learning_room';
const sqlitePath = join(backend, 'prisma', 'migrations', name, 'migration.sql');
const pgPath = join(backend, 'prisma', 'postgresql', `${name}.sql`);
const source = process.env.TQ_LMS32_TEST_SOURCE || join(backend, 'prisma', 'dev.db');

const dir = await mkdtemp(join(tmpdir(), 'tq-lms32w2-'));
const dbFile = join(dir, 'lms32w2.db');
await copyFile(source, dbFile);
const prisma = new PrismaClient({ datasourceUrl: `file:${dbFile.replace(/\\/g, '/')}` });

const strip = (sql: string) => sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const split = (sql: string) => strip(sql).split(';').map((s) => s.trim()).filter(Boolean);
const run = (sql: string) => prisma.$executeRawUnsafe(sql);
const q = <T = Record<string, unknown>>(sql: string) => prisma.$queryRawUnsafe<T[]>(sql);
const cols = async (t: string) => (await q<{ name: string }>(`SELECT name FROM pragma_table_info('${t}')`)).map((c) => c.name);
const n = async (t: string) => Number((await q<{ n: number | bigint }>(`SELECT COUNT(*) AS n FROM "${t}"`))[0].n);
const rejects = async (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: Error) => re.test(String(e.message)));
const norm = (s: string) => s.replace(/\r\n/g, '\n');

try {
  // 1. Parity 2 schema: chỉ khác generator/datasource.
  const [a, b] = await Promise.all(['schema.prisma', 'schema.postgresql.prisma'].map(async (f) => norm(await readFile(join(backend, 'prisma', f), 'utf8'))));
  const body = (s: string) => s.slice(s.indexOf('model ') >= 0 ? s.search(/^(model|enum) /m) : 0);
  assert.equal(body(a), body(b), 'schema.prisma và schema.postgresql.prisma phải đồng bộ phần model');
  for (const s of [a, b]) {
    for (const c of ['draftBlocksJson', 'publishedBlocksJson', 'currentVersion', 'publishedVersion', 'builderUpdatedAt']) assert.ok(s.includes(c), c);
    for (const m of ['LessonVersion', 'LessonTemplate', 'LessonQuickCheckAttempt']) assert.ok(new RegExp(`^model ${m} \\{`, 'm').test(s), m);
  }

  // 2. Tĩnh SQLite: 5 ALTER + 3 CREATE TABLE + 7 CREATE INDEX (2 unique), 0 DROP.
  const sqliteStatements = split(await readFile(sqlitePath, 'utf8'));
  assert.equal(sqliteStatements.length, 15);
  assert.equal(sqliteStatements.filter((s) => /^ALTER TABLE "Lesson" ADD COLUMN /.test(s)).length, 5);
  assert.equal(sqliteStatements.filter((s) => /^CREATE TABLE IF NOT EXISTS "(LessonVersion|LessonTemplate|LessonQuickCheckAttempt)"/.test(s)).length, 3);
  assert.equal(sqliteStatements.filter((s) => /^CREATE (UNIQUE )?INDEX IF NOT EXISTS/.test(s)).length, 7);
  assert.equal(sqliteStatements.filter((s) => /^CREATE UNIQUE INDEX/.test(s)).length, 2);
  assert.ok(!sqliteStatements.some((s) => /\bDROP\b/i.test(s)), 'SQLite migration không được DROP');

  // 3. Tĩnh PostgreSQL: idempotent hoàn toàn + RLS.
  const pg = strip(await readFile(pgPath, 'utf8'));
  assert.ok(!/\bDROP\b/i.test(pg), 'PostgreSQL SQL không được DROP');
  assert.equal((pg.match(/ADD COLUMN IF NOT EXISTS/g) || []).length, 5);
  assert.equal((pg.match(/ADD COLUMN(?! IF NOT EXISTS)/g) || []).length, 0);
  assert.equal((pg.match(/CREATE TABLE IF NOT EXISTS/g) || []).length, 3);
  assert.equal((pg.match(/CREATE TABLE(?! IF NOT EXISTS)/g) || []).length, 0);
  assert.equal((pg.match(/CREATE (UNIQUE )?INDEX IF NOT EXISTS/g) || []).length, 7);
  assert.equal((pg.match(/CREATE (UNIQUE )?INDEX(?! IF NOT EXISTS)/g) || []).length, 0);
  assert.equal((pg.match(/IF NOT EXISTS \(SELECT 1 FROM pg_constraint/g) || []).length, 6);
  assert.equal((pg.match(/ADD CONSTRAINT "\w+_fkey"/g) || []).length, 6);
  assert.equal((pg.match(/ENABLE ROW LEVEL SECURITY/g) || []).length, 3);
  for (const t of ['LessonVersion', 'LessonTemplate', 'LessonQuickCheckAttempt']) assert.ok(pg.includes(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`), t);
  assert.equal((pg.match(/IF EXISTS \(SELECT 1 FROM pg_roles WHERE rolname = '(anon|authenticated)'\)/g) || []).length, 2);
  assert.equal((pg.match(/REVOKE ALL ON TABLE "LessonVersion", "LessonTemplate", "LessonQuickCheckAttempt" FROM (anon|authenticated)/g) || []).length, 2);
  assert.equal((pg.match(/DO \$\$ BEGIN/g) || []).length, (pg.match(/END \$\$;/g) || []).length);

  // 4. Đảm bảo bản sao đã có Wave 1, rồi hạ về trạng thái trước Wave 2.
  if (!(await cols('Lesson')).includes('chaptersJson')) for (const stmt of split(await readFile(join(backend, 'prisma', 'migrations', w1, 'migration.sql'), 'utf8'))) await run(stmt);
  await run(`DROP TABLE IF EXISTS "LessonQuickCheckAttempt"`);
  await run(`DROP TABLE IF EXISTS "LessonTemplate"`);
  await run(`DROP TABLE IF EXISTS "LessonVersion"`);
  for (const c of ['draftBlocksJson', 'publishedBlocksJson', 'currentVersion', 'publishedVersion', 'builderUpdatedAt'])
    if ((await cols('Lesson')).includes(c)) await run(`ALTER TABLE "Lesson" DROP COLUMN "${c}"`);
  assert.ok(!(await cols('Lesson')).includes('draftBlocksJson'));

  // 5. Dữ liệu cũ: bài giảng có content/videoUrl + tiến độ.
  const s = Date.now().toString(36);
  const id = (p: string) => `${p}-${s}`;
  const now = Date.now();
  await run(`INSERT INTO "User"(id,name,email,password,updatedAt) VALUES ('${id('u')}','T','lms32w2-${s}@example.test','x',${now})`);
  await run(`INSERT INTO "User"(id,name,email,password,updatedAt) VALUES ('${id('u2')}','T2','lms32w2b-${s}@example.test','x',${now})`);
  await run(`INSERT INTO "Course"(id,title,instructor,type,tag,tagColor,originalPrice,salePrice,status,thumbnail,curriculum,updatedAt) VALUES ('${id('c')}','T','I','ONLINE','t','c',0,0,'PUBLISHED','','[]',${now})`);
  await run(`INSERT INTO "Enrollment"(id,courseId,userId,completedCurriculumIndexes,updatedAt) VALUES ('${id('e')}','${id('c')}','${id('u')}','[]',${now})`);
  await run(`INSERT INTO "Lesson"(id,courseId,title,orderNo,content,videoUrl,updatedAt) VALUES ('${id('l')}','${id('c')}','L',1,'Nội dung cũ','https://example.test/v.mp4',${now})`);
  await run(`INSERT INTO "LessonProgress"(id,enrollmentId,lessonId,progress,lastPositionSec,updatedAt) VALUES ('${id('lp')}','${id('e')}','${id('l')}',40,123,${now})`);
  const tables = ['User', 'Course', 'Enrollment', 'Lesson', 'LessonProgress', 'AssignmentSubmission', 'ExamAttempt'];
  const count = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await n(t)])));
  const before = await count();

  // 6. Áp migration + chạy lại (ALTER chỉ được lỗi duplicate column).
  for (const stmt of sqliteStatements) await run(stmt);
  for (const stmt of sqliteStatements) {
    try { await run(stmt); } catch (e) { assert.match(String((e as Error).message), /duplicate column name/i); }
  }
  assert.deepEqual(await count(), before, 'Migration không được đổi số bản ghi');

  // 7. Bản ghi cũ giữ nguyên + nhận default.
  const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: id('l') } });
  assert.equal(lesson.content, 'Nội dung cũ');
  assert.equal(lesson.videoUrl, 'https://example.test/v.mp4');
  assert.equal(lesson.draftBlocksJson, '[]');
  assert.equal(lesson.publishedBlocksJson, '[]');
  assert.equal(lesson.currentVersion, 1);
  assert.equal(lesson.publishedVersion, 0);
  assert.equal(lesson.builderUpdatedAt, null);
  const lp = await prisma.lessonProgress.findUniqueOrThrow({ where: { id: id('lp') } });
  assert.equal(lp.progress, 40);
  assert.equal(lp.lastPositionSec, 123);

  // 8. Cột mới ghi/đọc được.
  const blocks = JSON.stringify([{ id: 'b1', type: 'TEXT', data: { html: '<p>Xin chào</p>' } }]);
  const stamp = new Date();
  await prisma.lesson.update({ where: { id: id('l') }, data: { draftBlocksJson: blocks, currentVersion: 2, builderUpdatedAt: stamp } });
  const l2 = await prisma.lesson.findUniqueOrThrow({ where: { id: id('l') } });
  assert.equal(l2.draftBlocksJson, blocks);
  assert.equal(l2.builderUpdatedAt?.getTime(), stamp.getTime());

  // 9. LessonVersion: default, unique, cascade, SetNull.
  const v1 = await prisma.lessonVersion.create({ data: { lessonId: id('l'), versionNo: 1, title: 'L', blocksJson: blocks, createdById: id('u') } });
  assert.equal(v1.status, 'PUBLISHED');
  assert.equal(v1.changeNote, '');
  assert.equal(v1.summary, null);
  await rejects(prisma.lessonVersion.create({ data: { lessonId: id('l'), versionNo: 1, title: 'dup' } }), /Unique constraint/i);
  await prisma.lessonVersion.create({ data: { lessonId: id('l'), versionNo: 2, title: 'L2', status: 'DRAFT' } });
  assert.equal(await prisma.lessonVersion.count({ where: { lessonId: id('l') } }), 2);

  // 10. LessonTemplate: default + SetNull theo Course.
  const tpl = await prisma.lessonTemplate.create({ data: { courseId: id('c'), title: 'Mẫu', createdById: id('u') } });
  assert.equal(tpl.category, 'GENERAL');
  assert.equal(tpl.isSystem, false);
  assert.equal(tpl.blocksJson, '[]');
  const sys = await prisma.lessonTemplate.create({ data: { title: 'Hệ thống', isSystem: true } });
  assert.equal(sys.courseId, null);

  // 11. LessonQuickCheckAttempt: tách biệt ExamAttempt, unique theo lần làm.
  const qa = await prisma.lessonQuickCheckAttempt.create({ data: { lessonId: id('l'), blockId: 'b2', userId: id('u'), answerJson: '{"choice":"A"}', isCorrect: true, score: 1 } });
  assert.equal(qa.attemptNo, 1);
  assert.equal(qa.maxScore, 1);
  await rejects(prisma.lessonQuickCheckAttempt.create({ data: { lessonId: id('l'), blockId: 'b2', userId: id('u'), attemptNo: 1 } }), /Unique constraint/i);
  await prisma.lessonQuickCheckAttempt.create({ data: { lessonId: id('l'), blockId: 'b2', userId: id('u'), attemptNo: 2 } });
  await prisma.lessonQuickCheckAttempt.create({ data: { lessonId: id('l'), blockId: 'b2', userId: id('u2'), attemptNo: 1 } });
  assert.equal((await q<{ n: number | bigint }>(`SELECT COUNT(*) AS n FROM "ExamAttempt"`)).map((r) => Number(r.n))[0], before.ExamAttempt, 'Không được ghi vào ExamAttempt');
  const pdef = await prisma.lessonQuickCheckAttempt.findFirstOrThrow({ where: { userId: id('u2') } });
  assert.equal(pdef.answerJson, '{}');
  assert.equal(pdef.isCorrect, false);

  // 12. FK / index trong SQLite.
  const fk = async (t: string) => q<{ table: string; from: string; on_delete: string }>(`SELECT "table", "from", on_delete FROM pragma_foreign_key_list('${t}')`);
  const fv = await fk('LessonVersion');
  assert.equal(fv.length, 2);
  assert.equal(fv.find((f) => f.from === 'lessonId')?.on_delete, 'CASCADE');
  assert.equal(fv.find((f) => f.from === 'createdById')?.on_delete, 'SET NULL');
  const ft = await fk('LessonTemplate');
  assert.equal(ft.length, 2);
  assert.ok(ft.every((f) => f.on_delete === 'SET NULL'));
  const fq = await fk('LessonQuickCheckAttempt');
  assert.equal(fq.length, 2);
  assert.ok(fq.every((f) => f.on_delete === 'CASCADE'));
  const idx = async (t: string) => (await q<{ name: string }>(`SELECT name FROM pragma_index_list('${t}')`)).map((i) => i.name);
  for (const i of ['LessonVersion_lessonId_versionNo_key', 'LessonVersion_lessonId_createdAt_idx']) assert.ok((await idx('LessonVersion')).includes(i), i);
  for (const i of ['LessonTemplate_courseId_createdAt_idx', 'LessonTemplate_isSystem_category_idx']) assert.ok((await idx('LessonTemplate')).includes(i), i);
  for (const i of ['LessonQuickCheckAttempt_userId_lessonId_blockId_attemptNo_key', 'LessonQuickCheckAttempt_userId_lessonId_blockId_idx', 'LessonQuickCheckAttempt_lessonId_blockId_idx']) assert.ok((await idx('LessonQuickCheckAttempt')).includes(i), i);

  // 13. Cascade / SetNull thực tế (bật FK cho phiên).
  await run('PRAGMA foreign_keys = ON');
  await run(`DELETE FROM "User" WHERE id = '${id('u2')}'`);
  assert.equal(await prisma.lessonQuickCheckAttempt.count({ where: { userId: id('u2') } }), 0, 'Xóa User phải cascade QuickCheck');
  await run(`DELETE FROM "Course" WHERE id = '${id('c')}'`);
  assert.equal(await prisma.lessonTemplate.count({ where: { id: tpl.id } }), 1, 'Xóa Course chỉ SetNull template');
  assert.equal((await prisma.lessonTemplate.findUniqueOrThrow({ where: { id: tpl.id } })).courseId, null);
  assert.equal(await prisma.lessonVersion.count({ where: { lessonId: id('l') } }), 0, 'Xóa Lesson (qua Course) phải cascade LessonVersion');
  assert.equal(await prisma.lessonQuickCheckAttempt.count({ where: { lessonId: id('l') } }), 0, 'Xóa Lesson phải cascade QuickCheck');
  await run(`DELETE FROM "LessonTemplate" WHERE id IN ('${tpl.id}','${sys.id}')`);
  await run(`DELETE FROM "User" WHERE id = '${id('u')}'`);

  console.log('lms32-wave2-migration: OK');
} finally {
  await prisma.$disconnect();
  await rm(dir, { recursive: true, force: true });
}
