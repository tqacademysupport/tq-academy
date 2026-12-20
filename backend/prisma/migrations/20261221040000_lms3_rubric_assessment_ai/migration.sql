-- LMS 3.0 G5-G10: Rubric, Assessment, Course completion, Analytics index, AI audit (SQLite, chi cong don).
-- SQLite khong co ADD COLUMN IF NOT EXISTS: cac ALTER chi chay mot lan (prisma migrate quan ly).
-- Rollback an toan: khong DROP tren ban dang chay; cot/bang moi deu nullable hoac co default nen code cu van chay. Khoi phuc tu ban sao dev.db truoc migration neu can.

ALTER TABLE "ClassAssignment" ADD COLUMN "rubricId" TEXT REFERENCES "Rubric" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClassAssignment" ADD COLUMN "maxScore" REAL NOT NULL DEFAULT 10;
ALTER TABLE "ClassAssignment" ADD COLUMN "weight" REAL NOT NULL DEFAULT 1;
ALTER TABLE "ClassAssignment" ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ClassAssignment" ADD COLUMN "submissionType" TEXT NOT NULL DEFAULT 'ANY';
ALTER TABLE "ClassAssignment" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PUBLISHED';
ALTER TABLE "AssignmentSubmission" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "AssignmentSubmission" ADD COLUMN "submissionHistory" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AssignmentSubmission" ADD COLUMN "isDraftGrade" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Question" ADD COLUMN "courseId" TEXT REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Question" ADD COLUMN "tags" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Question" ADD COLUMN "answerKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN "rubricGuide" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN "archivedAt" DATETIME;
ALTER TABLE "Question" ADD COLUMN "createdById" TEXT;
ALTER TABLE "Question" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Exam" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'PRACTICE';
ALTER TABLE "Exam" ADD COLUMN "scheduleId" TEXT REFERENCES "Schedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD COLUMN "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "shuffleOptions" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "showExplanation" TEXT NOT NULL DEFAULT 'AFTER_SUBMIT';
ALTER TABLE "Exam" ADD COLUMN "releasePolicy" TEXT NOT NULL DEFAULT 'IMMEDIATE';
ALTER TABLE "Exam" ADD COLUMN "drawRule" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Exam" ADD COLUMN "snapshotJson" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ExamAttempt" ADD COLUMN "questionOrder" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExamAttempt" ADD COLUMN "optionOrders" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "ExamAttempt" ADD COLUMN "flaggedQuestionIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExamAttempt" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExamAttempt" ADD COLUMN "gradingStatus" TEXT NOT NULL DEFAULT 'AUTO_GRADED';
ALTER TABLE "ExamAttempt" ADD COLUMN "clientEvents" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AttemptAnswer" ADD COLUMN "selectedOptionIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AttemptAnswer" ADD COLUMN "manualScore" REAL;
ALTER TABLE "AttemptAnswer" ADD COLUMN "manualFeedback" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AttemptAnswer" ADD COLUMN "gradedById" TEXT;
ALTER TABLE "AttemptAnswer" ADD COLUMN "gradedAt" DATETIME;
ALTER TABLE "Course" ADD COLUMN "completionRule" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "Rubric" (
  "id" TEXT NOT NULL,
  "courseId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "maxPoints" REAL NOT NULL DEFAULT 10,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "Rubric_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Rubric_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "RubricCriterion" (
  "id" TEXT NOT NULL,
  "rubricId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "maxPoints" REAL NOT NULL,
  "weight" REAL NOT NULL DEFAULT 1,
  "orderNo" INTEGER NOT NULL,
  "levels" TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY ("id"),
  CONSTRAINT "RubricCriterion_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "Rubric" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "SubmissionRubricScore" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "criterionId" TEXT NOT NULL,
  "points" REAL NOT NULL,
  "comment" TEXT NOT NULL DEFAULT '',
  "gradedById" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "SubmissionRubricScore_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SubmissionRubricScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GradeHistory" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "previousScore" REAL,
  "newScore" REAL,
  "maxScore" REAL,
  "previousStatus" TEXT NOT NULL DEFAULT '',
  "newStatus" TEXT NOT NULL DEFAULT '',
  "reason" TEXT NOT NULL DEFAULT '',
  "changedById" TEXT,
  "changedByName" TEXT NOT NULL DEFAULT '',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "GradeHistory_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "GradeHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AiUsageLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT '',
  "feature" TEXT NOT NULL,
  "courseId" TEXT,
  "model" TEXT NOT NULL DEFAULT '',
  "tokensIn" INTEGER NOT NULL DEFAULT 0,
  "tokensOut" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'SUCCESS',
  "errorCode" TEXT NOT NULL DEFAULT '',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  CONSTRAINT "AiUsageLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Rubric_courseId_isArchived_idx" ON "Rubric"("courseId", "isArchived");
CREATE INDEX IF NOT EXISTS "Rubric_createdById_idx" ON "Rubric"("createdById");
CREATE UNIQUE INDEX IF NOT EXISTS "RubricCriterion_rubricId_orderNo_key" ON "RubricCriterion"("rubricId", "orderNo");
CREATE UNIQUE INDEX IF NOT EXISTS "SubmissionRubricScore_submissionId_criterionId_key" ON "SubmissionRubricScore"("submissionId", "criterionId");
CREATE INDEX IF NOT EXISTS "SubmissionRubricScore_criterionId_idx" ON "SubmissionRubricScore"("criterionId");
CREATE INDEX IF NOT EXISTS "GradeHistory_submissionId_createdAt_idx" ON "GradeHistory"("submissionId", "createdAt");
CREATE INDEX IF NOT EXISTS "GradeHistory_changedById_idx" ON "GradeHistory"("changedById");
CREATE INDEX IF NOT EXISTS "AiUsageLog_actorId_createdAt_idx" ON "AiUsageLog"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AiUsageLog_feature_createdAt_idx" ON "AiUsageLog"("feature", "createdAt");
CREATE INDEX IF NOT EXISTS "AiUsageLog_status_createdAt_idx" ON "AiUsageLog"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ClassAssignment_rubricId_idx" ON "ClassAssignment"("rubricId");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_scheduleId_status_idx" ON "AssignmentSubmission"("scheduleId", "status");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_userId_status_idx" ON "AssignmentSubmission"("userId", "status");
CREATE INDEX IF NOT EXISTS "Question_courseId_status_idx" ON "Question"("courseId", "status");
CREATE INDEX IF NOT EXISTS "Exam_scheduleId_idx" ON "Exam"("scheduleId");
CREATE INDEX IF NOT EXISTS "ExamAttempt_userId_status_idx" ON "ExamAttempt"("userId", "status");
CREATE INDEX IF NOT EXISTS "SessionAttendance_userId_status_idx" ON "SessionAttendance"("userId", "status");
