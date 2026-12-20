import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { ensureStudentProfile } from './studentProfile.js';

// Explicit isolated database only; never use the application's default URL.
const db = new PrismaClient({ datasources: { db: { url: `file:${resolve('.student-code-test/isolated.db').replaceAll('\\', '/')}` } } });
const userIds: string[] = [];
const extraCourseIds: string[] = [];
let courseId: string | undefined;
try {
  for (let i = 0; i < 3; i++) {
    const u = await db.user.create({ data: { name: 'Test', email: `student-code-${Date.now()}-${i}@example.invalid`, password: 'unused' } });
    userIds.push(u.id);
  }
  const course = await db.course.create({ data: { title: 'Test', instructor: 'Test', type: 'single', tag: '', tagColor: '', originalPrice: 0, salePrice: 0, status: 'active', thumbnail: '', curriculum: '[]' } });
  courseId = course.id;
  const grant = (userId: string) => db.$transaction(async tx => {
    const profile = await ensureStudentProfile(tx, userId);
    await tx.enrollment.upsert({ where: { courseId_userId: { courseId: course.id, userId } }, update: {}, create: { courseId: course.id, userId, completedCurriculumIndexes: '[]' } });
    return profile;
  });
  assert.equal(await db.studentProfile.count({ where: { userId: userIds[0] } }), 0);
  const first = await grant(userIds[0]);
  const { id: unusedId, createdAt: unusedCreatedAt, updatedAt: unusedUpdatedAt, ...secondData } = course;
  const secondCourse = await db.course.create({ data: { ...secondData, title: 'Second course' } });
  extraCourseIds.push(secondCourse.id);
  await db.$transaction(async tx => {
    const same = await ensureStudentProfile(tx, userIds[0]);
    await tx.enrollment.create({ data: { courseId: secondCourse.id, userId: userIds[0], completedCurriculumIndexes: '[]' } });
    assert.equal(same.studentCode, first.studentCode);
  });
  await assert.rejects(db.$transaction(async tx => {
    await ensureStudentProfile(tx, userIds[1]);
    await tx.enrollment.create({ data: { courseId: 'missing-course', userId: userIds[1], completedCurriculumIndexes: '[]' } });
  }));
  assert.equal(await db.studentProfile.count({ where: { userId: userIds[1] } }), 0);
  assert.match(first.studentCode, /^\d{6}$/);
  assert.equal((await grant(userIds[0])).studentCode, first.studentCode);
  const concurrent = await Promise.all([grant(userIds[0]), grant(userIds[0])]);
  assert.ok(concurrent.every(p => p.studentCode === first.studentCode));
  assert.equal(await db.studentProfile.count({ where: { userId: userIds[0] } }), 1);
  assert.equal(await db.enrollment.count({ where: { userId: userIds[0] } }), 2);
  await assert.rejects(db.$transaction(async tx => {
    await ensureStudentProfile(tx, userIds[1]);
    throw new Error('payment failure');
  }));
  assert.equal(await db.studentProfile.count({ where: { userId: userIds[1] } }), 0);
  await db.studentProfile.create({ data: { userId: userIds[2], studentCode: `HV-LEGACY-${userIds[2]}` } });
  assert.equal((await grant(userIds[2])).studentCode, `HV-LEGACY-${userIds[2]}`);
  const freshConcurrent = await Promise.all([grant(userIds[1]), grant(userIds[1])]);
  assert.equal(freshConcurrent[0].studentCode, freshConcurrent[1].studentCode);
  assert.notEqual(freshConcurrent[0].studentCode, first.studentCode);
  console.log('PASS: first grant, second course, repeat, concurrency, FK failure rollback, simulated failure rollback, legacy code, distinct users');
} finally {
  await db.course.deleteMany({ where: { id: { in: extraCourseIds } } });
  if (courseId) await db.course.delete({ where: { id: courseId } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.$disconnect();
}
