import assert from 'node:assert/strict';
import { copyFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const ROOT = resolve(process.cwd());
const sqlitePath = join(ROOT, 'prisma', 'migrations', '20261221200000_lms32_wave3_teaching_cockpit', 'migration.sql');
const pgPath = join(ROOT, 'prisma', 'postgresql', '20261221200000_lms32_wave3_teaching_cockpit.sql');
const strip = (s: string) => s.replace(/--[^\n]*/g, '');
const splitSql = (sql: string) =>
  strip(sql)
    .split(/;\s*(?:\r?\n|$)/)
    .map((x) => x.trim())
    .filter(Boolean);

const TABLES = ['AttendanceAuditLog', 'LiveSessionNote', 'LiveSessionPoll', 'LiveSessionPollResponse', 'RubricCommentBank'];

async function main() {
  // 1. Schema parity (SQLite vs PostgreSQL)
  const norm = (s: string) =>
    s
      .replace(/generator\s+client\s*\{[\s\S]*?\}/, '')
      .replace(/datasource\s+db\s*\{[\s\S]*?\}/, '')
      .replace(/\r\n/g, '\n')
      .trim();
  const s1 = await readFile(join(ROOT, 'prisma', 'schema.prisma'), 'utf8');
  const s2 = await readFile(join(ROOT, 'prisma', 'schema.postgresql.prisma'), 'utf8');
  assert.equal(norm(s1), norm(s2), 'schema.prisma và schema.postgresql.prisma phải khớp 100%');

  // 2. Static checks: 0 DROP, idempotent PG + RLS on all 5 tables
  const sqliteSql = await readFile(sqlitePath, 'utf8');
  const pgSql = await readFile(pgPath, 'utf8');
  assert.ok(!/\bDROP\b/i.test(strip(sqliteSql)), 'SQLite migration không được có DROP');
  assert.ok(!/\bDROP\b/i.test(strip(pgSql)), 'PostgreSQL migration không được có DROP');
  for (const t of TABLES) {
    assert.ok(pgSql.includes(`CREATE TABLE IF NOT EXISTS "${t}"`), `PG thiếu CREATE TABLE IF NOT EXISTS "${t}"`);
    assert.ok(pgSql.includes(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`), `PG thiếu ENABLE ROW LEVEL SECURITY cho "${t}"`);
  }
  assert.ok(pgSql.includes('REVOKE ALL ON TABLE'), 'PG thiếu REVOKE ALL cho anon/authenticated');

  // 3. Apply SQLite migration on isolated copy of dev.db
  const copy = join(tmpdir(), `tq-w3-mig-${Date.now()}.db`);
  await copyFile(join(ROOT, 'prisma', 'dev.db'), copy);
  const db = new PrismaClient({ datasourceUrl: `file:${copy.replaceAll('\\', '/')}` });
  try {
    const attendBefore = await db.sessionAttendance.count();
    const rubricsBefore = await db.rubric.count();

    // Ensure clean pre-Wave 3 state then apply twice (idempotent)
    for (const t of [...TABLES].reverse()) await db.$executeRawUnsafe(`DROP TABLE IF EXISTS "${t}"`);
    for (const pass of [1, 2]) {
      for (const stmt of splitSql(sqliteSql)) await db.$executeRawUnsafe(stmt);
      assert.ok(pass <= 2);
    }

    assert.equal(await db.sessionAttendance.count(), attendBefore, 'SessionAttendance cũ phải giữ nguyên');
    assert.equal(await db.rubric.count(), rubricsBefore, 'Rubric cũ phải giữ nguyên');

    // Verify CRUD + unique constraints + cascade on all 5 tables
    const user = await db.user.findFirst();
    const schedule = await db.schedule.findFirst();
    assert.ok(user && schedule, 'Cần có User và Schedule trong dev.db');

    const audit = await db.attendanceAuditLog.create({
      data: {
        scheduleId: schedule.id,
        sessionDate: '2026-12-21',
        userId: user.id,
        previousStatus: '',
        newStatus: 'PRESENT',
        newNote: 'Vào lớp đúng giờ',
        changedById: user.id,
        changedByName: user.name,
      },
    });
    assert.equal(audit.newStatus, 'PRESENT');

    const note = await db.liveSessionNote.create({
      data: {
        scheduleId: schedule.id,
        sessionDate: '2026-12-21',
        teacherId: user.id,
        lessonPlanNotes: 'Giáo án buổi 1',
        teachingNotes: 'Ghi chú trong giờ',
        summaryNotes: 'Tổng kết buổi',
        completedTopicIdsJson: '["topic-1"]',
        sharedWithStudents: true,
      },
    });
    await assert.rejects(() =>
      db.liveSessionNote.create({
        data: { scheduleId: schedule.id, sessionDate: '2026-12-21', teacherId: user.id },
      }),
    );

    const poll = await db.liveSessionPoll.create({
      data: {
        scheduleId: schedule.id,
        sessionDate: '2026-12-21',
        createdById: user.id,
        type: 'POLL',
        prompt: 'Bạn hiểu phần ROAS chưa?',
        optionsJson: '[{"id":"o1","label":"Đã hiểu"},{"id":"o2","label":"Cần xem lại"}]',
      },
    });
    const resp = await db.liveSessionPollResponse.create({
      data: { pollId: poll.id, userId: user.id, selectedJson: '["o1"]' },
    });
    assert.equal(resp.pollId, poll.id);
    await assert.rejects(() =>
      db.liveSessionPollResponse.create({ data: { pollId: poll.id, userId: user.id, selectedJson: '["o2"]' } }),
    );
    await db.liveSessionPoll.delete({ where: { id: poll.id } });
    assert.equal(await db.liveSessionPollResponse.count({ where: { pollId: poll.id } }), 0, 'Xóa Poll phải cascade Response');

    const cb = await db.rubricCommentBank.create({
      data: { courseId: schedule.courseId, createdById: user.id, tag: 'Tốt', content: 'Phân tích số liệu rõ ràng, đúng trọng tâm.' },
    });
    assert.equal(cb.usageCount, 0);
    await db.liveSessionNote.delete({ where: { id: note.id } });

    console.log('lms32-wave3-migration: OK');
  } finally {
    await db.$disconnect();
    await rm(copy, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
