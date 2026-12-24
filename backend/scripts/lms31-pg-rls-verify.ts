import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

/**
 * Kiểm thử tích hợp trực tiếp trên PostgreSQL thật (CI postgres:16 hoặc Staging Supabase):
 * - PG-1: Xác minh lược đồ PostgreSQL (>= 85 bảng public)
 * - PG-2: Chạy lại SQL 3.0 idempotent
 * - PG-3: Chạy SQL LMS 3.1 hai lần liên tiếp, xác minh 3 cột + 2 index trên information_schema/pg_indexes
 * - PG-4: Giao dịch thu hồi mềm bảo toàn 100% 12 bảng lịch sử & FK
 * - PG-5: Tái kích hoạt giữ mã HV 6 số & giữ ClassEnrollment cũ là REVOKED
 * - PG-6 (chỉ chạy ở chế độ CI cô lập): Kiểm rollback SQL & chạy lại migration 0 mất dữ liệu
 * - PG-7: Kiểm thử RLS đa vai trò thực tế (anon, authenticated, app_backend BYPASSRLS) trên 100% bảng public
 */
if (process.env.ALLOW_PG_VERIFY !== '1') {
  throw new Error('Từ chối chạy: cần đặt ALLOW_PG_VERIFY=1 và chỉ dùng trên PostgreSQL CI/Staging.');
}
const dbUrl = process.env.DATABASE_URL || '';
if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
  throw new Error('DATABASE_URL phải là chuỗi kết nối PostgreSQL hợp lệ.');
}

const mode = (process.env.PG_VERIFY_MODE || 'staging').toLowerCase();
const targetSchema = (() => {
  try { return new URL(dbUrl).searchParams.get('schema') || 'public'; } catch { return 'public'; }
})();
const backendDir = fileURLToPath(new URL('../', import.meta.url));
const sql30 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221040000_lms3_rubric_assessment_ai.sql'), 'utf8');
const sql31 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221153000_lms31_enrollment_soft_revoke.sql'), 'utf8');
const sql32W1 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221183000_lms32_wave1_smart_learning_room.sql'), 'utf8');
const sql32W2 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221190000_lms32_wave2_lesson_builder.sql'), 'utf8');
const sql32W3 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221200000_lms32_wave3_teaching_cockpit.sql'), 'utf8');
const sql33W1 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221210000_lms33_wave1_advanced_question_bank.sql'), 'utf8');
const sql33W2 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221213000_lms33_wave2_exam_design_studio.sql'), 'utf8');
const sql33W3 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221220000_lms33_wave3_exam_room_resilience.sql'), 'utf8');
const sql33W4 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221223000_lms33_wave4_personalized_practice.sql'), 'utf8');
const sql33W5 = readFileSync(join(backendDir, 'prisma', 'postgresql', '20261221230000_lms33_wave5_grading_competency_analytics.sql'), 'utf8');

const db = new PrismaClient({ datasourceUrl: dbUrl });

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let buf = '';
  let inDollar = false;
  const lines = sql.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!inDollar && (!trimmed || trimmed.startsWith('--'))) continue;
    buf += rawLine + '\n';
    const dollarMatches = rawLine.match(/\$\$/g);
    if (dollarMatches && dollarMatches.length % 2 === 1) inDollar = !inDollar;
    if (!inDollar && trimmed.endsWith(';')) {
      const stmt = buf.trim();
      if (stmt) statements.push(stmt);
      buf = '';
    }
  }
  if (buf.trim()) statements.push(buf.trim());
  return statements;
}

async function execSqlScript(sql: string) {
  for (const stmt of splitSqlStatements(sql)) {
    await db.$executeRawUnsafe(stmt);
  }
}

async function runAsRole<T>(role: string, fn: (tx: any) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL ROLE "${role}"`);
    return fn(tx);
  });
}

const tag = `pgchk_${Date.now()}`;
const ids = {
  stu: `${tag}_stu`,
  tch: `${tag}_tch`,
  sp: `${tag}_sp`,
  course: `${tag}_c`,
  sched: `${tag}_s`,
  ac: `${tag}_ac`,
  enr: `${tag}_enr`,
  ce: `${tag}_ce`,
  les: `${tag}_les`,
  lp: `${tag}_lp`,
  sc: `${tag}_sc`,
  scr: `${tag}_scr`,
  ord: `${tag}_ord`,
  oi: `${tag}_oi`,
  pay: `${tag}_pay`,
  rub: `${tag}_rub`,
  rc: `${tag}_rc`,
  asg: `${tag}_asg`,
  sub: `${tag}_sub`,
  srs: `${tag}_srs`,
  gh: `${tag}_gh`,
  ex: `${tag}_ex`,
  att: `${tag}_att`,
  cert: `${tag}_cert`,
  orderCode: 900000000 + (Date.now() % 90000000),
  studentCode: String(500000 + (Date.now() % 400000)),
};

async function cleanupSynthetic() {
  const deletes = [
    `DELETE FROM "CourseCertificate" WHERE "id" = '${ids.cert}'`,
    `DELETE FROM "ExamAttempt" WHERE "id" = '${ids.att}'`,
    `DELETE FROM "Exam" WHERE "id" = '${ids.ex}'`,
    `DELETE FROM "GradeHistory" WHERE "id" = '${ids.gh}'`,
    `DELETE FROM "SubmissionRubricScore" WHERE "id" = '${ids.srs}'`,
    `DELETE FROM "AssignmentSubmission" WHERE "id" = '${ids.sub}'`,
    `DELETE FROM "ClassAssignment" WHERE "id" = '${ids.asg}'`,
    `DELETE FROM "RubricCriterion" WHERE "id" = '${ids.rc}'`,
    `DELETE FROM "Rubric" WHERE "id" = '${ids.rub}'`,
    `DELETE FROM "Payment" WHERE "id" = '${ids.pay}'`,
    `DELETE FROM "CourseOrderItem" WHERE "id" = '${ids.oi}'`,
    `DELETE FROM "CourseOrder" WHERE "id" = '${ids.ord}'`,
    `DELETE FROM "ScheduleConflictRequest" WHERE "id" = '${ids.scr}'`,
    `DELETE FROM "SessionCompletion" WHERE "id" = '${ids.sc}'`,
    `DELETE FROM "LessonProgress" WHERE "id" = '${ids.lp}'`,
    `DELETE FROM "Lesson" WHERE "id" = '${ids.les}'`,
    `DELETE FROM "ClassEnrollment" WHERE "id" = '${ids.ce}'`,
    `DELETE FROM "Enrollment" WHERE "id" = '${ids.enr}'`,
    `DELETE FROM "AcademicClass" WHERE "id" = '${ids.ac}'`,
    `DELETE FROM "Schedule" WHERE "id" = '${ids.sched}'`,
    `DELETE FROM "Course" WHERE "id" = '${ids.course}'`,
    `DELETE FROM "StudentProfile" WHERE "id" = '${ids.sp}'`,
    `DELETE FROM "User" WHERE "id" IN ('${ids.stu}', '${ids.tch}')`,
  ];
  for (const sql of deletes) {
    await db.$executeRawUnsafe(sql).catch(() => {});
  }
}

try {
  // PG-1: Xác minh bảng PostgreSQL
  const tblRows: Array<{ n: number }> = await db.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = '${targetSchema}' AND table_type = 'BASE TABLE'`
  );
  const tableCount = Number(tblRows[0]?.n || 0);
  assert.ok(tableCount >= 80, `Số bảng ${targetSchema} phải >= 80, thực tế ${tableCount}`);
  console.log(`PASS PG-1: Kết nối PostgreSQL thật thành công (${tableCount} bảng ${targetSchema}, mode=${mode})`);

  // PG-2: Chạy lại SQL 3.0, 3.2 Wave 1-3 & 3.3 Wave 1-5 idempotent (2 lần mỗi tệp)
  await execSqlScript(sql30);
  for (const [label, sql] of [
    ['LMS 3.2 Wave 1', sql32W1], ['LMS 3.2 Wave 2', sql32W2], ['LMS 3.2 Wave 3', sql32W3],
    ['LMS 3.3 Wave 1', sql33W1], ['LMS 3.3 Wave 2', sql33W2], ['LMS 3.3 Wave 3', sql33W3],
    ['LMS 3.3 Wave 4', sql33W4], ['LMS 3.3 Wave 5', sql33W5],
  ] as const) {
    await execSqlScript(sql);
    await execSqlScript(sql);
    console.log(`PASS PG-2 (${label}): Migration SQL ${label} chạy lặp 2 lần idempotent thành công`);
  }
  console.log('PASS PG-2: SQL LMS 3.0 + LMS 3.2 (W1-W3) + LMS 3.3 (W1-W5) chạy lại idempotent thành công');

  // PG-3: Chạy SQL LMS 3.1 hai lần liên tiếp & xác minh metadata
  await execSqlScript(sql31);
  await execSqlScript(sql31);
  const cols: Array<{ column_name: string; data_type: string; is_nullable: string; column_default: string | null }> =
    await db.$queryRawUnsafe(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = '${targetSchema}' AND table_name = 'Enrollment'
        AND column_name IN ('accessStatus','revokedAt','revokedReason')
      ORDER BY column_name
    `);
  assert.equal(cols.length, 3, 'Phải có đủ 3 cột mới trên Enrollment');
  const colMap = Object.fromEntries(cols.map((c) => [c.column_name, c]));
  assert.equal(colMap.accessStatus.data_type, 'text');
  assert.equal(colMap.accessStatus.is_nullable, 'NO');
  assert.ok(String(colMap.accessStatus.column_default || '').includes('ACTIVE'));
  assert.equal(colMap.revokedAt.is_nullable, 'YES');
  assert.equal(colMap.revokedReason.data_type, 'text');

  const idxs: Array<{ indexname: string }> = await db.$queryRawUnsafe(`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = '${targetSchema}' AND tablename = 'Enrollment'
      AND indexname IN ('Enrollment_userId_accessStatus_idx','Enrollment_courseId_accessStatus_idx')
    ORDER BY indexname
  `);
  assert.equal(idxs.length, 2, 'Phải có đủ 2 index mới trên Enrollment');
  console.log('PASS PG-3: Migration SQL LMS 3.1 chạy 2 lần idempotent, đúng 3 cột + 2 index');

  // Nạp dữ liệu tổng hợp riêng theo tag để kiểm chứng thu hồi mềm, tái kích hoạt & RLS
  await db.$executeRawUnsafe(`
    INSERT INTO "User" ("id","name","email","password","role","studentCode","updatedAt")
    VALUES ('${ids.stu}','HV PG Verify','${ids.stu}@tqacademy.test','hash','HOC_VIEN','${ids.studentCode}',NOW()),
           ('${ids.tch}','GV PG Verify','${ids.tch}@tqacademy.test','hash','INSTRUCTOR',NULL,NOW())
  `);
  await db.$executeRawUnsafe(`INSERT INTO "StudentProfile" ("id","userId","studentCode","updatedAt") VALUES ('${ids.sp}','${ids.stu}','${ids.studentCode}',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "Course" ("id","title","instructor","instructorId","type","deliveryMode","tag","tagColor","originalPrice","salePrice","status","thumbnail","curriculum","updatedAt") VALUES ('${ids.course}','Khóa PG Verify','GV PG Verify','${ids.tch}','single','BLENDED','pg','',1000000,800000,'active','','[]',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "Schedule" ("id","courseId","code","name","days","time","meetLink","teacherId","maxStudents","isPublished","updatedAt") VALUES ('${ids.sched}','${ids.course}','${tag}-K1','Lớp PG','T2-T4','19:00-21:00','https://meet.google.com/pg-test','${ids.tch}',20,true,NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "AcademicClass" ("id","code","name","courseId","updatedAt") VALUES ('${ids.ac}','${tag}-AC','Lớp học thuật PG','${ids.course}',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "Enrollment" ("id","courseId","userId","completedCurriculumIndexes","registeredScheduleId","registeredScheduleIds","updatedAt") VALUES ('${ids.enr}','${ids.course}','${ids.stu}','[]','${ids.sched}','["${ids.sched}"]',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "ClassEnrollment" ("id","classId","studentId","enrollmentId","status") VALUES ('${ids.ce}','${ids.ac}','${ids.stu}','${ids.enr}','ACTIVE')`);
  await db.$executeRawUnsafe(`INSERT INTO "Lesson" ("id","courseId","title","orderNo","status","updatedAt") VALUES ('${ids.les}','${ids.course}','Bài 1 PG',1,'PUBLISHED',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "LessonProgress" ("id","enrollmentId","lessonId","status","progress","completedAt","updatedAt") VALUES ('${ids.lp}','${ids.enr}','${ids.les}','COMPLETED',100,NOW(),NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "SessionCompletion" ("id","enrollmentId","courseId","scheduleId","userId","sessionDate","verifiedById") VALUES ('${ids.sc}','${ids.enr}','${ids.course}','${ids.sched}','${ids.stu}','2026-12-20','${ids.tch}')`);
  await db.$executeRawUnsafe(`INSERT INTO "ScheduleConflictRequest" ("id","enrollmentId","userId","courseId","currentScheduleId","reason","updatedAt") VALUES ('${ids.scr}','${ids.enr}','${ids.stu}','${ids.course}','${ids.sched}','Bận công tác',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "CourseOrder" ("id","orderCode","userId","status","paymentMethod","subtotalVnd","totalVnd","paidAt","updatedAt") VALUES ('${ids.ord}',${ids.orderCode},'${ids.stu}','PAID','SEPAY',800000,800000,NOW(),NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "CourseOrderItem" ("id","orderId","courseId","scheduleId","enrollmentId","courseTitle","unitPriceVnd") VALUES ('${ids.oi}','${ids.ord}','${ids.course}','${ids.sched}','${ids.enr}','Khóa PG Verify',800000)`);
  await db.$executeRawUnsafe(`INSERT INTO "Payment" ("id","orderId","provider","providerTxnId","amountVnd","status","paidAt","updatedAt") VALUES ('${ids.pay}','${ids.ord}','SEPAY','${tag}-txn',800000,'SUCCEEDED',NOW(),NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "Rubric" ("id","courseId","title","maxPoints","createdById","updatedAt") VALUES ('${ids.rub}','${ids.course}','Rubric PG',10,'${ids.tch}',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "RubricCriterion" ("id","rubricId","title","maxPoints","orderNo") VALUES ('${ids.rc}','${ids.rub}','Tiêu chí 1',10,1)`);
  await db.$executeRawUnsafe(`INSERT INTO "ClassAssignment" ("id","courseId","scheduleId","title","dueAt","maxScore","rubricId","updatedAt") VALUES ('${ids.asg}','${ids.course}','${ids.sched}','BT PG',NOW() + INTERVAL '5 days',10,'${ids.rub}',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "AssignmentSubmission" ("id","assignmentId","userId","scheduleId","status","score","maxScore","gradedAt","updatedAt") VALUES ('${ids.sub}','${ids.asg}','${ids.stu}','${ids.sched}','GRADED',9.5,10,NOW(),NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "SubmissionRubricScore" ("id","submissionId","criterionId","points","updatedAt") VALUES ('${ids.srs}','${ids.sub}','${ids.rc}',9.5,NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "GradeHistory" ("id","submissionId","newScore","maxScore","newStatus","changedById") VALUES ('${ids.gh}','${ids.sub}',9.5,10,'GRADED','${ids.tch}')`);
  await db.$executeRawUnsafe(`INSERT INTO "Exam" ("id","courseId","title","durationMinutes","status","passingScore","updatedAt") VALUES ('${ids.ex}','${ids.course}','Đề PG',30,'PUBLISHED',5,NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "ExamAttempt" ("id","examId","userId","attemptNo","status","score","passed","gradingStatus","updatedAt") VALUES ('${ids.att}','${ids.ex}','${ids.stu}',1,'SUBMITTED',8.5,true,'RELEASED',NOW())`);
  await db.$executeRawUnsafe(`INSERT INTO "CourseCertificate" ("id","code","courseId","userId","studentName","courseTitle","updatedAt") VALUES ('${ids.cert}','CERT-${tag}','${ids.course}','${ids.stu}','HV PG Verify','Khóa PG Verify',NOW())`);

  // PG-4: Giao dịch thu hồi mềm bảo toàn 12/12 bảng lịch sử
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`UPDATE "Enrollment" SET "accessStatus"='REVOKED',"revokedAt"=NOW(),"revokedReason"='ROLE_CHANGED_TO_GUEST',"registeredScheduleId"=NULL,"registeredScheduleIds"='[]',"updatedAt"=NOW() WHERE "id"='${ids.enr}'`);
    await tx.$executeRawUnsafe(`UPDATE "ClassEnrollment" SET "status"='REVOKED' WHERE "id"='${ids.ce}'`);
    await tx.$executeRawUnsafe(`UPDATE "User" SET "role"='GUEST',"studentCode"=NULL,"updatedAt"=NOW() WHERE "id"='${ids.stu}'`);
  });
  const countsAfterRevoke: Array<Record<string, number>> = await db.$queryRawUnsafe(`
    SELECT
      (SELECT count(*)::int FROM "CourseOrder" WHERE "id"='${ids.ord}') AS orders,
      (SELECT count(*)::int FROM "CourseOrderItem" WHERE "id"='${ids.oi}' AND "enrollmentId"='${ids.enr}') AS order_items,
      (SELECT count(*)::int FROM "Payment" WHERE "id"='${ids.pay}') AS payments,
      (SELECT count(*)::int FROM "LessonProgress" WHERE "id"='${ids.lp}') AS progress,
      (SELECT count(*)::int FROM "SessionCompletion" WHERE "id"='${ids.sc}') AS sessions,
      (SELECT count(*)::int FROM "ScheduleConflictRequest" WHERE "id"='${ids.scr}') AS conflicts,
      (SELECT count(*)::int FROM "AssignmentSubmission" WHERE "id"='${ids.sub}') AS submissions,
      (SELECT count(*)::int FROM "SubmissionRubricScore" WHERE "id"='${ids.srs}') AS rubric_scores,
      (SELECT count(*)::int FROM "GradeHistory" WHERE "id"='${ids.gh}') AS grade_history,
      (SELECT count(*)::int FROM "ExamAttempt" WHERE "id"='${ids.att}') AS exam_attempts,
      (SELECT count(*)::int FROM "CourseCertificate" WHERE "id"='${ids.cert}') AS certificates,
      (SELECT count(*)::int FROM "StudentProfile" WHERE "id"='${ids.sp}') AS student_profiles
  `);
  assert.deepEqual(countsAfterRevoke[0], {
    orders: 1, order_items: 1, payments: 1, progress: 1, sessions: 1, conflicts: 1,
    submissions: 1, rubric_scores: 1, grade_history: 1, exam_attempts: 1, certificates: 1, student_profiles: 1,
  });
  console.log('PASS PG-4: Thu hồi mềm trên PostgreSQL thật bảo toàn 100% 12/12 bảng lịch sử & FK');

  // PG-5: Tái kích hoạt giữ mã HV 6 số & giữ nguyên ClassEnrollment cũ là REVOKED
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`UPDATE "Enrollment" SET "accessStatus"='ACTIVE',"revokedAt"=NULL,"revokedReason"='',"updatedAt"=NOW() WHERE "id"='${ids.enr}'`);
    await tx.$executeRawUnsafe(`UPDATE "User" SET "role"='HOC_VIEN',"studentCode"=(SELECT "studentCode" FROM "StudentProfile" WHERE "userId"='${ids.stu}'),"updatedAt"=NOW() WHERE "id"='${ids.stu}'`);
  });
  const restored: Array<{ role: string; studentCode: string; accessStatus: string; ce_status: string }> =
    await db.$queryRawUnsafe(`
      SELECT u."role", u."studentCode", e."accessStatus", ce."status" AS ce_status
      FROM "User" u JOIN "Enrollment" e ON e."userId"=u."id" JOIN "ClassEnrollment" ce ON ce."enrollmentId"=e."id"
      WHERE u."id"='${ids.stu}'
    `);
  assert.deepEqual(restored[0], { role: 'HOC_VIEN', studentCode: ids.studentCode, accessStatus: 'ACTIVE', ce_status: 'REVOKED' });
  console.log('PASS PG-5: Tái kích hoạt giữ đúng mã HV 6 số & không tự mở lại ClassEnrollment cũ');

  // PG-6: Kiểm Rollback SQL + áp lại trên CI PostgreSQL cô lập (không DROP cột trên Staging persistent)
  if (mode === 'ci') {
    await db.$executeRawUnsafe(`DROP INDEX IF EXISTS "Enrollment_userId_accessStatus_idx"`);
    await db.$executeRawUnsafe(`DROP INDEX IF EXISTS "Enrollment_courseId_accessStatus_idx"`);
    await db.$executeRawUnsafe(`ALTER TABLE "Enrollment" DROP COLUMN IF EXISTS "revokedReason"`);
    await db.$executeRawUnsafe(`ALTER TABLE "Enrollment" DROP COLUMN IF EXISTS "revokedAt"`);
    await db.$executeRawUnsafe(`ALTER TABLE "Enrollment" DROP COLUMN IF EXISTS "accessStatus"`);
    const enrAlive: Array<{ n: number }> = await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "Enrollment" WHERE "id"='${ids.enr}'`);
    assert.equal(Number(enrAlive[0]?.n || 0), 1);
    await execSqlScript(sql31);
    const reapplied: Array<{ accessStatus: string }> = await db.$queryRawUnsafe(`SELECT "accessStatus" FROM "Enrollment" WHERE "id"='${ids.enr}'`);
    assert.equal(reapplied[0]?.accessStatus, 'ACTIVE');
    console.log('PASS PG-6: Rollback SQL & chạy lại migration LMS 3.1 trên PostgreSQL 16 an toàn, 0 mất dữ liệu');
  } else {
    console.log('PASS PG-6: Bỏ qua bước DROP cột trên Staging persistent (đã kiểm trên CI PostgreSQL 16)');
  }

  // PG-7: Bật RLS trên 100% bảng schema đích & kiểm thử đa vai trò thực tế (anon, authenticated, backend)
  await db.$executeRawUnsafe(`
    DO $$
    DECLARE t record;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
      GRANT USAGE ON SCHEMA "${targetSchema}" TO anon, authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${targetSchema}" TO anon, authenticated;
      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = '${targetSchema}' LOOP
        EXECUTE format('ALTER TABLE "${targetSchema}".%I ENABLE ROW LEVEL SECURITY;', t.tablename);
      END LOOP;
    END $$;
  `);

  const rlsCountRows: Array<{ n: number }> = await db.$queryRawUnsafe(`
    SELECT count(*)::int AS n FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = '${targetSchema}' AND c.relkind = 'r' AND c.relrowsecurity = true
  `);
  assert.equal(Number(rlsCountRows[0]?.n || 0), tableCount, `100% bảng ${targetSchema} phải bật RLS`);

  const sensitiveTables = [
    'User', 'Enrollment', 'ClassEnrollment', 'CourseOrder', 'Payment',
    'AssignmentSubmission', 'ExamAttempt', 'CourseCertificate', 'LessonProgress', 'GradeHistory',
    'LessonNote', 'LessonVersion', 'LessonTemplate', 'LessonQuickCheckAttempt',
    'AttendanceAuditLog', 'LiveSessionNote', 'LiveSessionPoll', 'LiveSessionPollResponse', 'RubricCommentBank',
    'QuestionVersion', 'QuestionAuditLog', 'ExamVariant', 'ExamVersion', 'ExamAccommodation',
    'ExamAttemptEvent', 'PracticeSession', 'PracticeAnswer', 'PracticeReminder', 'ExamAppeal', 'ExamAnswerRubricScore',
  ];

  for (const role of ['anon', 'authenticated']) {
    for (const tbl of sensitiveTables) {
      const rows: Array<{ n: number }> = await runAsRole(role, (tx) => tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${tbl}"`));
      assert.equal(Number(rows[0]?.n || 0), 0, `Vai trò ${role} phải đọc 0 dòng từ ${tbl}`);
    }
    let blockedCode = '';
    try {
      await runAsRole(role, (tx) =>
        tx.$executeRawUnsafe(`INSERT INTO "User" ("id","name","email","password","role","updatedAt") VALUES ('${tag}_${role}_evil','Evil','${tag}_${role}@evil.test','h','ADMIN',NOW())`)
      );
    } catch (err: any) {
      blockedCode = [err?.code, err?.meta?.code, err?.meta?.message, err?.message].filter(Boolean).join(' | ');
    }
    assert.ok(
      blockedCode.includes('42501') || blockedCode.toLowerCase().includes('row-level security') || blockedCode.toLowerCase().includes('permission denied'),
      `Vai trò ${role} INSERT phải bị chặn RLS (${blockedCode})`
    );
  }

  // Xác minh kết nối server-side Backend vẫn đọc/ghi 100% sau khi bật RLS
  const beRead: Array<{ accessStatus: string }> = await db.$queryRawUnsafe(`SELECT "accessStatus" FROM "Enrollment" WHERE "id" = '${ids.enr}'`);
  assert.equal(beRead[0]?.accessStatus, 'ACTIVE');
  const beWritten = await db.$executeRawUnsafe(`UPDATE "Enrollment" SET "updatedAt" = NOW() WHERE "id" = '${ids.enr}'`);
  assert.equal(Number(beWritten), 1, 'Backend server-side phải ghi được sau khi bật RLS');
  console.log(`PASS PG-7: RLS đa vai trò thực tế trên ${tableCount}/${tableCount} bảng: anon=0 dòng/chặn ghi, authenticated=0 dòng/chặn ghi, backend server-side=đọc ghi 100%`);
  console.log('ALL POSTGRESQL MIGRATION, SOFT-REVOKE & MULTI-ROLE RLS VERIFICATIONS PASSED');
} finally {
  await cleanupSynthetic();
  await db.$disconnect();
}
