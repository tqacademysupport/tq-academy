CREATE TABLE IF NOT EXISTS "Chapter" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "orderNo" INTEGER NOT NULL,
  "isPublished" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Chapter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Chapter_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Chapter_courseId_orderNo_key" ON "Chapter"("courseId", "orderNo");
CREATE INDEX IF NOT EXISTS "Chapter_courseId_isPublished_orderNo_idx" ON "Chapter"("courseId", "isPublished", "orderNo");

ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "chapterId" TEXT;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "videoDurationSec" INTEGER;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "isPreview" BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Lesson_chapterId_fkey') THEN
    ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_chapterId_fkey"
      FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "Lesson_chapterId_orderNo_idx" ON "Lesson"("chapterId", "orderNo");

ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "lastPositionSec" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "StudyDocument" ADD COLUMN IF NOT EXISTS "scheduleId" TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StudyDocument_scheduleId_fkey') THEN
    ALTER TABLE "StudyDocument" ADD CONSTRAINT "StudyDocument_scheduleId_fkey"
      FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "StudyDocument_courseId_scheduleId_idx" ON "StudyDocument"("courseId", "scheduleId");

ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "score" DOUBLE PRECISION;
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION;
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "gradedById" TEXT;
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "gradedAt" TIMESTAMP(3);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AssignmentSubmission_gradedById_fkey') THEN
    ALTER TABLE "AssignmentSubmission" ADD CONSTRAINT "AssignmentSubmission_gradedById_fkey"
      FOREIGN KEY ("gradedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_gradedById_idx" ON "AssignmentSubmission"("gradedById");
