-- LMS 3.3 Wave 4: isolated personalized practice, additive only.
-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'TOPIC_DRILL',
    "title" TEXT NOT NULL DEFAULT '',
    "configJson" TEXT NOT NULL DEFAULT '{}',
    "snapshotJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "totalQuestions" INTEGER NOT NULL DEFAULT 0,
    "answeredCount" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "accuracyPercent" REAL,
    "durationMinutes" INTEGER,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PracticeSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeSession_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeAnswer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "orderNo" INTEGER NOT NULL DEFAULT 0,
    "topic" TEXT NOT NULL DEFAULT '',
    "chapterId" TEXT,
    "selectedOptionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "textAnswer" TEXT NOT NULL DEFAULT '',
    "isCorrect" BOOLEAN,
    "answeredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PracticeAnswer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PracticeSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeAnswer_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeReminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "topic" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "scheduledAt" DATETIME NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'ONCE',
    "targetQuestions" INTEGER NOT NULL DEFAULT 10,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT NOT NULL DEFAULT '',
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PracticeReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeReminder_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeSession_userId_courseId_startedAt_idx" ON "PracticeSession"("userId", "courseId", "startedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeSession_userId_status_startedAt_idx" ON "PracticeSession"("userId", "status", "startedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeSession_courseId_mode_idx" ON "PracticeSession"("courseId", "mode");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeAnswer_userId_courseId_isCorrect_idx" ON "PracticeAnswer"("userId", "courseId", "isCorrect");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeAnswer_userId_questionId_answeredAt_idx" ON "PracticeAnswer"("userId", "questionId", "answeredAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeAnswer_sessionId_orderNo_idx" ON "PracticeAnswer"("sessionId", "orderNo");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PracticeAnswer_sessionId_questionId_key" ON "PracticeAnswer"("sessionId", "questionId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeReminder_userId_status_scheduledAt_idx" ON "PracticeReminder"("userId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PracticeReminder_userId_courseId_idx" ON "PracticeReminder"("userId", "courseId");
