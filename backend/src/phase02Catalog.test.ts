import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Explicit isolated database only; never use the application's default URL.
const db = new PrismaClient({
  datasources: {
    db: { url: `file:${resolve('.student-code-test/isolated.db').replaceAll('\\', '/')}` },
  },
});

let categoryId: string | undefined;
let courseId: string | undefined;

try {
  const ts = Date.now();
  const slug = `phase02-cat-${ts}`;

  // 1. Create CourseCategory and verify unique slug enforcement
  const category = await db.courseCategory.create({
    data: { name: 'Lập trình Web', slug, sortOrder: 1, isActive: true },
  });
  categoryId = category.id;

  await assert.rejects(
    db.courseCategory.create({
      data: { name: 'Trùng slug', slug, sortOrder: 2 },
    })
  );

  // 2. Create Course with deliveryMode = HYBRID and categoryId
  const course = await db.course.create({
    data: {
      title: 'SWE201c Fullstack',
      instructor: 'GV A',
      type: 'single',
      deliveryMode: 'HYBRID',
      categoryId: category.id,
      tag: 'HOT',
      tagColor: '#000',
      originalPrice: 2000000,
      salePrice: 1500000,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
    include: { category: true },
  });
  courseId = course.id;
  assert.equal(course.deliveryMode, 'HYBRID');
  assert.equal(course.category?.slug, slug);

  // 3. Create CourseChapter and Lessons (1 preview, 1 paid)
  const chapter = await db.courseChapter.create({
    data: { courseId: course.id, title: 'Chương 1: Nhập môn', sortOrder: 1 },
  });

  const previewLesson = await db.lesson.create({
    data: {
      courseId: course.id,
      chapterId: chapter.id,
      title: 'Bài 1: Giới thiệu (Học thử)',
      orderNo: 1,
      videoUrl: 'https://example.invalid/preview.mp4',
      isPreview: true,
      status: 'PUBLISHED',
    },
  });
  const paidLesson = await db.lesson.create({
    data: {
      courseId: course.id,
      chapterId: chapter.id,
      title: 'Bài 2: Kiến trúc hệ thống',
      orderNo: 2,
      videoUrl: 'https://example.invalid/paid.mp4',
      isPreview: false,
      status: 'PUBLISHED',
    },
  });

  const loaded = await db.courseChapter.findMany({
    where: { courseId: course.id },
    include: { lessons: { orderBy: { orderNo: 'asc' } } },
  });
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].lessons.length, 2);
  assert.equal(loaded[0].lessons[0].id, previewLesson.id);
  assert.equal(loaded[0].lessons[0].isPreview, true);
  assert.equal(loaded[0].lessons[1].id, paidLesson.id);
  assert.equal(loaded[0].lessons[1].isPreview, false);

  // 4. Deleting category sets course.categoryId to null without deleting course
  await db.courseCategory.delete({ where: { id: category.id } });
  categoryId = undefined;
  const afterCatDelete = await db.course.findUnique({ where: { id: course.id } });
  assert.ok(afterCatDelete);
  assert.equal(afterCatDelete.categoryId, null);

  console.log('PASS: phase 02 category unique slug, deliveryMode, chapter/lesson preview, safe SetNull on category delete');
} finally {
  if (courseId) await db.course.delete({ where: { id: courseId } });
  if (categoryId) await db.courseCategory.delete({ where: { id: categoryId } });
  await db.$disconnect();
}
