import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { backfillStudentCodes } from '../scripts/backfill-student-codes.js';

// Explicit isolated database only; never use the application's default URL.
const db = new PrismaClient({
  datasources: {
    db: { url: `file:${resolve('.student-code-test/isolated.db').replaceAll('\\', '/')}` },
  },
});

const userIds: string[] = [];
let courseId: string | undefined;

try {
  const ts = Date.now();
  const enrolledNoCode = await db.user.create({
    data: { name: 'Enrolled No Code', email: `bf-1-${ts}@example.invalid`, password: 'unused' },
  });
  const enrolledWithCode = await db.user.create({
    data: { name: 'Enrolled With Code', email: `bf-2-${ts}@example.invalid`, password: 'unused' },
  });
  const notEnrolled = await db.user.create({
    data: { name: 'Not Enrolled', email: `bf-3-${ts}@example.invalid`, password: 'unused' },
  });
  userIds.push(enrolledNoCode.id, enrolledWithCode.id, notEnrolled.id);

  const course = await db.course.create({
    data: {
      title: 'Backfill Test Course',
      instructor: 'Test',
      type: 'single',
      tag: '',
      tagColor: '',
      originalPrice: 0,
      salePrice: 0,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
  });
  courseId = course.id;

  const legacyCode = `HV-LEGACY-${enrolledWithCode.id}`;
  await db.studentProfile.create({
    data: { userId: enrolledWithCode.id, studentCode: legacyCode },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: enrolledNoCode.id, completedCurriculumIndexes: '[]' },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: enrolledWithCode.id, completedCurriculumIndexes: '[]' },
  });

  // 1. Dry-run must not write anything
  const dryRun = await backfillStudentCodes(db, { apply: false });
  assert.equal(dryRun.applied, false);
  assert.equal(dryRun.missingBefore, 1);
  assert.equal(dryRun.created, 0);
  assert.equal(await db.studentProfile.count({ where: { userId: enrolledNoCode.id } }), 0);

  // 2. Apply must create exactly 1 code for enrolledNoCode and leave others untouched
  const applied = await backfillStudentCodes(db, { apply: true });
  assert.equal(applied.applied, true);
  assert.equal(applied.missingBefore, 1);
  assert.equal(applied.created, 1);

  const createdProfile = await db.studentProfile.findUnique({
    where: { userId: enrolledNoCode.id },
  });
  assert.ok(createdProfile);
  assert.match(createdProfile.studentCode, /^\d{6}$/);

  const keptProfile = await db.studentProfile.findUnique({
    where: { userId: enrolledWithCode.id },
  });
  assert.equal(keptProfile?.studentCode, legacyCode);

  assert.equal(await db.studentProfile.count({ where: { userId: notEnrolled.id } }), 0);

  // 3. Re-running apply must be idempotent (0 created, same code)
  const rerun = await backfillStudentCodes(db, { apply: true });
  assert.equal(rerun.missingBefore, 0);
  assert.equal(rerun.created, 0);
  const afterRerun = await db.studentProfile.findUnique({
    where: { userId: enrolledNoCode.id },
  });
  assert.equal(afterRerun?.studentCode, createdProfile.studentCode);

  console.log('PASS: backfill dry-run, apply, legacy preservation, non-enrolled skipped, idempotent rerun');
} finally {
  if (courseId) await db.course.delete({ where: { id: courseId } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.$disconnect();
}
