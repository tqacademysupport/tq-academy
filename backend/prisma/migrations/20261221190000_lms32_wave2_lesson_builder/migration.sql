-- LMS 3.2 Wave 2: Interactive Lesson Builder (LB01-LB05). Chỉ bổ sung, 0 DROP.
ALTER TABLE "Lesson" ADD COLUMN "draftBlocksJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN "publishedBlocksJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN "currentVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Lesson" ADD COLUMN "publishedVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Lesson" ADD COLUMN "builderUpdatedAt" DATETIME;

CREATE TABLE IF NOT EXISTS "LessonVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "blocksJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "changeNote" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonVersion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "LessonTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "blocksJson" TEXT NOT NULL DEFAULT '[]',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LessonTemplate_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LessonTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "LessonQuickCheckAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptNo" INTEGER NOT NULL DEFAULT 1,
    "answerJson" TEXT NOT NULL DEFAULT '{}',
    "isCorrect" BOOLEAN NOT NULL DEFAULT false,
    "score" REAL NOT NULL DEFAULT 0,
    "maxScore" REAL NOT NULL DEFAULT 1,
    "answeredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonQuickCheckAttempt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonQuickCheckAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "LessonVersion_lessonId_versionNo_key" ON "LessonVersion"("lessonId", "versionNo");
CREATE INDEX IF NOT EXISTS "LessonVersion_lessonId_createdAt_idx" ON "LessonVersion"("lessonId", "createdAt");
CREATE INDEX IF NOT EXISTS "LessonTemplate_courseId_createdAt_idx" ON "LessonTemplate"("courseId", "createdAt");
CREATE INDEX IF NOT EXISTS "LessonTemplate_isSystem_category_idx" ON "LessonTemplate"("isSystem", "category");
CREATE UNIQUE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_userId_lessonId_blockId_attemptNo_key" ON "LessonQuickCheckAttempt"("userId", "lessonId", "blockId", "attemptNo");
CREATE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_userId_lessonId_blockId_idx" ON "LessonQuickCheckAttempt"("userId", "lessonId", "blockId");
CREATE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_lessonId_blockId_idx" ON "LessonQuickCheckAttempt"("lessonId", "blockId");
