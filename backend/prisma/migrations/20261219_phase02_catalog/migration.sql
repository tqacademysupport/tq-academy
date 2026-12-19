-- Phase 02: CourseCategory, CourseChapter, Course.deliveryMode/categoryId, Lesson.chapterId/videoUrl/isPreview
-- Idempotent PostgreSQL migration (safe to re-run, 100% backwards-compatible)

CREATE TABLE IF NOT EXISTS "CourseCategory" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CourseCategory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CourseCategory_slug_key" ON "CourseCategory"("slug");
CREATE INDEX IF NOT EXISTS "CourseCategory_isActive_sortOrder_idx" ON "CourseCategory"("isActive", "sortOrder");

ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "deliveryMode" TEXT NOT NULL DEFAULT 'LIVE_COHORT';
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "categoryId" TEXT;

CREATE INDEX IF NOT EXISTS "Course_categoryId_status_idx" ON "Course"("categoryId", "status");
CREATE INDEX IF NOT EXISTS "Course_deliveryMode_status_idx" ON "Course"("deliveryMode", "status");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Course_categoryId_fkey'
    ) THEN
        ALTER TABLE "Course"
            ADD CONSTRAINT "Course_categoryId_fkey"
            FOREIGN KEY ("categoryId") REFERENCES "CourseCategory"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CourseChapter" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CourseChapter_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CourseChapter_courseId_sortOrder_idx" ON "CourseChapter"("courseId", "sortOrder");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'CourseChapter_courseId_fkey'
    ) THEN
        ALTER TABLE "CourseChapter"
            ADD CONSTRAINT "CourseChapter_courseId_fkey"
            FOREIGN KEY ("courseId") REFERENCES "Course"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "chapterId" TEXT;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "isPreview" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Lesson_chapterId_orderNo_idx" ON "Lesson"("chapterId", "orderNo");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Lesson_chapterId_fkey'
    ) THEN
        ALTER TABLE "Lesson"
            ADD CONSTRAINT "Lesson_chapterId_fkey"
            FOREIGN KEY ("chapterId") REFERENCES "CourseChapter"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
