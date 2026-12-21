-- LMS 3.2 Wave 1: Smart Learning Room (LR01-LR05). Chỉ bổ sung, 0 DROP.
ALTER TABLE "Lesson" ADD COLUMN "chaptersJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN "subtitlesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "LessonProgress" ADD COLUMN "watchedSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonProgress" ADD COLUMN "watchedRangesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "LessonProgress" ADD COLUMN "playbackRate" REAL NOT NULL DEFAULT 1;
ALTER TABLE "LessonProgress" ADD COLUMN "sessionRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonProgress" ADD COLUMN "lastHeartbeatAt" DATETIME;
ALTER TABLE "LessonProgress" ADD COLUMN "lastDeviceLabel" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "LessonNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "timestampSec" INTEGER,
    "content" TEXT NOT NULL,
    "isBookmark" BOOLEAN NOT NULL DEFAULT false,
    "tag" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LessonNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonNote_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonNote_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "LessonNote_userId_lessonId_idx" ON "LessonNote"("userId", "lessonId");
CREATE INDEX IF NOT EXISTS "LessonNote_userId_courseId_idx" ON "LessonNote"("userId", "courseId");
CREATE INDEX IF NOT EXISTS "LessonNote_lessonId_isBookmark_idx" ON "LessonNote"("lessonId", "isBookmark");
