import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

// Chạy từ backend/: npx tsx scripts/lms32-wave1-migration.test.ts
// Chỉ làm việc trên bản sao dev.db trong tmpdir(); không đụng dev.db gốc hay Supabase.
const backend = fileURLToPath(new URL('../', import.meta.url));
const name = '20261221183000_lms32_wave1_smart_learning_room';
const sqlitePath = join(backend, 'prisma', 'migrations', name, 'migration.sql');
const pgPath = join(backend, 'prisma', 'postgresql', `${name}.sql`);
const source = process.env.TQ_LMS32_TEST_SOURCE || join(backend, 'prisma', 'dev.db');

const dir = await mkdtemp(join(tmpdir(), 'tq-lms32-'));
const dbFile = join(dir, 'lms32.db');
await copyFile(source, dbFile);
const prisma = new PrismaClient({ datasourceUrl: `file:${dbFile.replace(/\\/g, '/')}` });

const strip = (sql: string) => sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const sqliteStatements = strip(await readFile(sqlitePath, 'utf8')).split(';').map((s) => s.trim()).filter(Boolean);
const run = (sql: string) => prisma.$executeRawUnsafe(sql);
const q = <T = Record<string, unknown>>(sql: string) => prisma.$queryRawUnsafe<T[]>(sql);
const cols = async (t: string) => (await q<{ name: string }>(`SELECT name FROM pragma_table_info('${t}')`)).map((c) => c.name);
const n = async (t: string) => Number((await q<{ n: number | bigint }>(`SELECT COUNT(*) AS n FROM "${t}"`))[0].n);

try {
  // 1. Tĩnh SQLite: 8 ALTER ADD COLUMN + 1 CREATE TABLE + 3 CREATE INDEX, 0 DROP.
  assert.equal(sqliteStatements.length, 12);
  assert.equal(sqliteStatements.filter((s) => /^ALTER TABLE "(Lesson|LessonProgress)" ADD COLUMN /.test(s)).length, 8);
  assert.equal(sqliteStatements.filter((s) => /^CREATE TABLE IF NOT EXISTS "LessonNote"/.test(s)).length, 1);
  assert.equal(sqliteStatements.filter((s) => /^CREATE INDEX IF NOT EXISTS "LessonNote_/.test(s)).length, 3);
  assert.ok(!sqliteStatements.some((s) => /\bDROP\b/i.test(s)), 'SQLite migration không được DROP');

  // 2. Tĩnh PostgreSQL: idempotent hoàn toàn.
  const pgBody = strip(await readFile(pgPath, 'utf8'));
  assert.ok(!/\bDROP\b/i.test(pgBody), 'PostgreSQL SQL không được DROP');
  assert.equal((pgBody.match(/ADD COLUMN IF NOT EXISTS/g) || []).length, 8);
  assert.equal((pgBody.match(/ADD COLUMN(?! IF NOT EXISTS)/g) || []).length, 0);
  assert.equal((pgBody.match(/CREATE TABLE IF NOT EXISTS "LessonNote"/g) || []).length, 1);
  assert.equal((pgBody.match(/CREATE INDEX IF NOT EXISTS/g) || []).length, 3);
  assert.equal((pgBody.match(/CREATE (UNIQUE )?INDEX(?! IF NOT EXISTS)/g) || []).length, 0);
  assert.equal((pgBody.match(/DO \$\$ BEGIN/g) || []).length, 5);
  assert.equal((pgBody.match(/IF NOT EXISTS \(SELECT 1 FROM pg_constraint/g) || []).length, 3);
  assert.equal((pgBody.match(/ADD CONSTRAINT "LessonNote_\w+_fkey"[^;]*ON DELETE CASCADE/g) || []).length, 3);
  assert.ok(/ALTER TABLE "LessonNote" ENABLE ROW LEVEL SECURITY;/i.test(pgBody), 'Phải bật RLS cho LessonNote');

  // 3. Hạ bản sao về trạng thái trước Wave 1 nếu đã có cột mới.
  if ((await cols('Lesson')).includes('chaptersJson') || (await cols('LessonNote')).length) {
    await run(`DROP TABLE IF EXISTS "LessonNote"`);
    for (const c of ['chaptersJson', 'subtitlesJson']) if ((await cols('Lesson')).includes(c)) await run(`ALTER TABLE "Lesson" DROP COLUMN "${c}"`);
    for (const c of ['watchedSeconds', 'watchedRangesJson', 'playbackRate', 'sessionRevision', 'lastHeartbeatAt', 'lastDeviceLabel'])
      if ((await cols('LessonProgress')).includes(c)) await run(`ALTER TABLE "LessonProgress" DROP COLUMN "${c}"`);
  }
  assert.ok(!(await cols('Lesson')).includes('chaptersJson'));
  assert.ok(!(await cols('LessonProgress')).includes('watchedSeconds'));

  // 4. Dữ liệu cũ.
  const s = Date.now().toString(36);
  const id = (p: string) => `${p}-${s}`;
  const now = Date.now();
  await run(`INSERT INTO "User"(id,name,email,password,updatedAt) VALUES ('${id('u')}','T','lms32-${s}@example.test','x',${now})`);
  await run(`INSERT INTO "Course"(id,title,instructor,type,tag,tagColor,originalPrice,salePrice,status,thumbnail,curriculum,updatedAt) VALUES ('${id('c')}','T','I','ONLINE','t','c',0,0,'PUBLISHED','','[]',${now})`);
  await run(`INSERT INTO "Enrollment"(id,courseId,userId,completedCurriculumIndexes,updatedAt) VALUES ('${id('e')}','${id('c')}','${id('u')}','[]',${now})`);
  await run(`INSERT INTO "Lesson"(id,courseId,title,orderNo,updatedAt) VALUES ('${id('l')}','${id('c')}','L',1,${now})`);
  await run(`INSERT INTO "LessonProgress"(id,enrollmentId,lessonId,progress,lastPositionSec,updatedAt) VALUES ('${id('lp')}','${id('e')}','${id('l')}',40,123,${now})`);
  const tables = ['User', 'Course', 'Enrollment', 'Lesson', 'LessonProgress'];
  const count = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, await n(t)])));
  const before = await count();

  // 5. Áp migration + chạy lại (ALTER chỉ được lỗi duplicate column).
  for (const stmt of sqliteStatements) await run(stmt);
  for (const stmt of sqliteStatements) {
    try { await run(stmt); } catch (e) { assert.match(String((e as Error).message), /duplicate column name/i); }
  }
  assert.deepEqual(await count(), before, 'Migration không được đổi số bản ghi');

  // 6. Giá trị mặc định cho bản ghi cũ.
  const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: id('l') } });
  assert.equal(lesson.chaptersJson, '[]');
  assert.equal(lesson.subtitlesJson, '[]');
  const lp = await prisma.lessonProgress.findUniqueOrThrow({ where: { id: id('lp') } });
  assert.equal(lp.progress, 40);
  assert.equal(lp.lastPositionSec, 123);
  assert.equal(lp.watchedSeconds, 0);
  assert.equal(lp.watchedRangesJson, '[]');
  assert.equal(lp.playbackRate, 1);
  assert.equal(lp.sessionRevision, 0);
  assert.equal(lp.lastHeartbeatAt, null);
  assert.equal(lp.lastDeviceLabel, '');

  // 7. Cột mới ghi/đọc được.
  const hb = new Date();
  await prisma.lessonProgress.update({ where: { id: id('lp') }, data: { watchedSeconds: 90, watchedRangesJson: '[[0,90]]', playbackRate: 1.5, sessionRevision: 2, lastHeartbeatAt: hb, lastDeviceLabel: 'Chrome/Windows' } });
  const lp2 = await prisma.lessonProgress.findUniqueOrThrow({ where: { id: id('lp') } });
  assert.equal(lp2.playbackRate, 1.5);
  assert.equal(lp2.lastHeartbeatAt?.getTime(), hb.getTime());
  await prisma.lesson.update({ where: { id: id('l') }, data: { chaptersJson: '[{"t":0,"title":"Mở đầu"}]' } });

  // 8. LessonNote CRUD + cascade.
  const note = await prisma.lessonNote.create({ data: { userId: id('u'), courseId: id('c'), lessonId: id('l'), timestampSec: 30, content: 'Ghi chú', isBookmark: true, tag: 'quan-trong' } });
  assert.equal(note.isBookmark, true);
  await prisma.lessonNote.update({ where: { id: note.id }, data: { content: 'Sửa' } });
  assert.equal((await prisma.lessonNote.findUniqueOrThrow({ where: { id: note.id } })).content, 'Sửa');
  const dflt = await prisma.lessonNote.create({ data: { userId: id('u'), courseId: id('c'), lessonId: id('l'), content: 'x' } });
  assert.equal(dflt.timestampSec, null);
  assert.equal(dflt.isBookmark, false);
  assert.equal(dflt.tag, '');
  assert.equal(await prisma.lessonNote.count({ where: { lessonId: id('l'), isBookmark: true } }), 1);
  await prisma.lessonNote.delete({ where: { id: dflt.id } });
  const fks = (await q<{ table: string; on_delete: string }>(`SELECT "table", on_delete FROM pragma_foreign_key_list('LessonNote')`));
  assert.equal(fks.length, 3);
  assert.ok(fks.every((f) => f.on_delete === 'CASCADE'));
  const idx = (await q<{ name: string }>(`SELECT name FROM pragma_index_list('LessonNote')`)).map((i) => i.name);
  for (const i of ['LessonNote_userId_lessonId_idx', 'LessonNote_userId_courseId_idx', 'LessonNote_lessonId_isBookmark_idx']) assert.ok(idx.includes(i), i);
  assert.deepEqual(await count(), before, 'Dữ liệu cũ phải được bảo toàn 100%');

  console.log('lms32-wave1-migration: OK');
} finally {
  await prisma.$disconnect();
  await rm(dir, { recursive: true, force: true });
}
