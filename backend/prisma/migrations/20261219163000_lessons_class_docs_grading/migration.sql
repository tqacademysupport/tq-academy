CREATE TABLE IF NOT EXISTS "Chapter" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "courseId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "orderNo" INTEGER NOT NULL,
  "isPublished" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Chapter_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Chapter_courseId_orderNo_key" ON "Chapter"("courseId", "orderNo");
CREATE INDEX IF NOT EXISTS "Chapter_courseId_isPublished_orderNo_idx" ON "Chapter"("courseId", "isPublished", "orderNo");

ALTER TABLE "Lesson" ADD COLUMN "chapterId" TEXT REFERENCES "Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Lesson" ADD COLUMN "videoUrl" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "videoDurationSec" INTEGER;
ALTER TABLE "Lesson" ADD COLUMN "isPreview" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "Lesson_chapterId_orderNo_idx" ON "Lesson"("chapterId", "orderNo");

ALTER TABLE "LessonProgress" ADD COLUMN "lastPositionSec" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "StudyDocument" ADD COLUMN "scheduleId" TEXT REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "StudyDocument_courseId_scheduleId_idx" ON "StudyDocument"("courseId", "scheduleId");

ALTER TABLE "AssignmentSubmission" ADD COLUMN "score" REAL;
ALTER TABLE "AssignmentSubmission" ADD COLUMN "maxScore" REAL;
ALTER TABLE "AssignmentSubmission" ADD COLUMN "gradedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssignmentSubmission" ADD COLUMN "gradedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_gradedById_idx" ON "AssignmentSubmission"("gradedById");
