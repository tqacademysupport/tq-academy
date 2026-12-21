-- LMS 3.0 G5-G10: Rubric, Assessment, Course completion, Analytics index, AI audit (PostgreSQL, chi cong don, chay lai duoc).
-- Rollback an toan: KHONG DROP tren production. Cot/bang moi deu nullable hoac co default nen code cu van chay.
-- Neu bat buoc go (chi khi chua co du lieu moi, sau khi sao luu): DROP TABLE "AiUsageLog","GradeHistory","SubmissionRubricScore","RubricCriterion","Rubric"; roi DROP COLUMN cac cot ADD o tren.

ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "rubricId" TEXT;
ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 10;
ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "weight" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "maxAttempts" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "submissionType" TEXT NOT NULL DEFAULT 'ANY';
ALTER TABLE "ClassAssignment" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PUBLISHED';
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "submissionHistory" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AssignmentSubmission" ADD COLUMN IF NOT EXISTS "isDraftGrade" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "courseId" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "tags" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "answerKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "rubricGuide" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "purpose" TEXT NOT NULL DEFAULT 'PRACTICE';
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "scheduleId" TEXT;
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "shuffleOptions" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "showExplanation" TEXT NOT NULL DEFAULT 'AFTER_SUBMIT';
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "releasePolicy" TEXT NOT NULL DEFAULT 'IMMEDIATE';
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "drawRule" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "snapshotJson" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "questionOrder" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "optionOrders" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "flaggedQuestionIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "gradingStatus" TEXT NOT NULL DEFAULT 'AUTO_GRADED';
ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "clientEvents" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AttemptAnswer" ADD COLUMN IF NOT EXISTS "selectedOptionIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AttemptAnswer" ADD COLUMN IF NOT EXISTS "manualScore" DOUBLE PRECISION;
ALTER TABLE "AttemptAnswer" ADD COLUMN IF NOT EXISTS "manualFeedback" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AttemptAnswer" ADD COLUMN IF NOT EXISTS "gradedById" TEXT;
ALTER TABLE "AttemptAnswer" ADD COLUMN IF NOT EXISTS "gradedAt" TIMESTAMP(3);
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "completionRule" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "Rubric" (
  "id" TEXT NOT NULL,
  "courseId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "maxPoints" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Rubric_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RubricCriterion" (
  "id" TEXT NOT NULL,
  "rubricId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "maxPoints" DOUBLE PRECISION NOT NULL,
  "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "orderNo" INTEGER NOT NULL,
  "levels" TEXT NOT NULL DEFAULT '[]',
  CONSTRAINT "RubricCriterion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SubmissionRubricScore" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "criterionId" TEXT NOT NULL,
  "points" DOUBLE PRECISION NOT NULL,
  "comment" TEXT NOT NULL DEFAULT '',
  "gradedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SubmissionRubricScore_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GradeHistory" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "previousScore" DOUBLE PRECISION,
  "newScore" DOUBLE PRECISION,
  "maxScore" DOUBLE PRECISION,
  "previousStatus" TEXT NOT NULL DEFAULT '',
  "newStatus" TEXT NOT NULL DEFAULT '',
  "reason" TEXT NOT NULL DEFAULT '',
  "changedById" TEXT,
  "changedByName" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GradeHistory_pkey" PRIMARY KEY ("id")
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
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiUsageLog_pkey" PRIMARY KEY ("id")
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

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rubric_courseId_fkey' AND conrelid = '"Rubric"'::regclass) THEN
    ALTER TABLE "Rubric" ADD CONSTRAINT "Rubric_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rubric_createdById_fkey' AND conrelid = '"Rubric"'::regclass) THEN
    ALTER TABLE "Rubric" ADD CONSTRAINT "Rubric_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RubricCriterion_rubricId_fkey' AND conrelid = '"RubricCriterion"'::regclass) THEN
    ALTER TABLE "RubricCriterion" ADD CONSTRAINT "RubricCriterion_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "Rubric"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SubmissionRubricScore_submissionId_fkey' AND conrelid = '"SubmissionRubricScore"'::regclass) THEN
    ALTER TABLE "SubmissionRubricScore" ADD CONSTRAINT "SubmissionRubricScore_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SubmissionRubricScore_criterionId_fkey' AND conrelid = '"SubmissionRubricScore"'::regclass) THEN
    ALTER TABLE "SubmissionRubricScore" ADD CONSTRAINT "SubmissionRubricScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GradeHistory_submissionId_fkey' AND conrelid = '"GradeHistory"'::regclass) THEN
    ALTER TABLE "GradeHistory" ADD CONSTRAINT "GradeHistory_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GradeHistory_changedById_fkey' AND conrelid = '"GradeHistory"'::regclass) THEN
    ALTER TABLE "GradeHistory" ADD CONSTRAINT "GradeHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AiUsageLog_actorId_fkey' AND conrelid = '"AiUsageLog"'::regclass) THEN
    ALTER TABLE "AiUsageLog" ADD CONSTRAINT "AiUsageLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClassAssignment_rubricId_fkey' AND conrelid = '"ClassAssignment"'::regclass) THEN
    ALTER TABLE "ClassAssignment" ADD CONSTRAINT "ClassAssignment_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "Rubric"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Question_courseId_fkey' AND conrelid = '"Question"'::regclass) THEN
    ALTER TABLE "Question" ADD CONSTRAINT "Question_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Exam_scheduleId_fkey' AND conrelid = '"Exam"'::regclass) THEN
    ALTER TABLE "Exam" ADD CONSTRAINT "Exam_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
