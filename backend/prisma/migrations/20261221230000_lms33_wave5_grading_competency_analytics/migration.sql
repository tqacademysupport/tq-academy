-- Wave 5: additive migration. Prisma migrate deploy records successful application.
-- SQLite has no ADD COLUMN IF NOT EXISTS: manual replay MUST guard each ALTER
-- with PRAGMA table_info(Exam); see scripts/lms33-wave5-migration.test.mjs.
ALTER TABLE "Exam" ADD COLUMN "rubricId" TEXT REFERENCES "Rubric"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD COLUMN "assessmentStage" TEXT NOT NULL DEFAULT 'REGULAR';
-- CreateTable
CREATE TABLE IF NOT EXISTS "ExamAppeal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "attemptId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "previousScore" REAL,
    "revisedScore" REAL,
    "resolutionNote" TEXT NOT NULL DEFAULT '',
    "resolvedById" TEXT,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExamAppeal_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamAppeal_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamAppeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamAppeal_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExamAnswerRubricScore" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "attemptAnswerId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "points" REAL NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "gradedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExamAnswerRubricScore_attemptAnswerId_fkey" FOREIGN KEY ("attemptAnswerId") REFERENCES "AttemptAnswer" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamAnswerRubricScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Exam_rubricId_idx" ON "Exam"("rubricId");
CREATE INDEX IF NOT EXISTS "Exam_courseId_assessmentStage_idx" ON "Exam"("courseId", "assessmentStage");
CREATE INDEX IF NOT EXISTS "ExamAppeal_examId_status_createdAt_idx" ON "ExamAppeal"("examId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "ExamAppeal_attemptId_createdAt_idx" ON "ExamAppeal"("attemptId", "createdAt");
CREATE INDEX IF NOT EXISTS "ExamAppeal_userId_status_idx" ON "ExamAppeal"("userId", "status");
CREATE INDEX IF NOT EXISTS "ExamAnswerRubricScore_criterionId_idx" ON "ExamAnswerRubricScore"("criterionId");
CREATE UNIQUE INDEX IF NOT EXISTS "ExamAnswerRubricScore_attemptAnswerId_criterionId_key" ON "ExamAnswerRubricScore"("attemptAnswerId", "criterionId");
