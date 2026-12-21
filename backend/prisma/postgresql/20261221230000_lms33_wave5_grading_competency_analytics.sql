-- Wave 5: additive, rerunnable; trusted backend only.
-- AlterTable
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "assessmentStage" TEXT NOT NULL DEFAULT 'REGULAR',
ADD COLUMN IF NOT EXISTS "rubricId" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExamAppeal" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "previousScore" DOUBLE PRECISION,
    "revisedScore" DOUBLE PRECISION,
    "resolutionNote" TEXT NOT NULL DEFAULT '',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamAppeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExamAnswerRubricScore" (
    "id" TEXT NOT NULL,
    "attemptAnswerId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "points" DOUBLE PRECISION NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "gradedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamAnswerRubricScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ExamAppeal_examId_status_createdAt_idx" ON "ExamAppeal"("examId", "status", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ExamAppeal_attemptId_createdAt_idx" ON "ExamAppeal"("attemptId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ExamAppeal_userId_status_idx" ON "ExamAppeal"("userId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ExamAnswerRubricScore_criterionId_idx" ON "ExamAnswerRubricScore"("criterionId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExamAnswerRubricScore_attemptAnswerId_criterionId_key" ON "ExamAnswerRubricScore"("attemptAnswerId", "criterionId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Exam_rubricId_idx" ON "Exam"("rubricId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Exam_courseId_assessmentStage_idx" ON "Exam"("courseId", "assessmentStage");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Exam_rubricId_fkey' AND conrelid = '"Exam"'::regclass) THEN
    ALTER TABLE "Exam" ADD CONSTRAINT "Exam_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "Rubric"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAppeal_attemptId_fkey' AND conrelid = '"ExamAppeal"'::regclass) THEN
    ALTER TABLE "ExamAppeal" ADD CONSTRAINT "ExamAppeal_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAppeal_examId_fkey' AND conrelid = '"ExamAppeal"'::regclass) THEN
    ALTER TABLE "ExamAppeal" ADD CONSTRAINT "ExamAppeal_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAppeal_userId_fkey' AND conrelid = '"ExamAppeal"'::regclass) THEN
    ALTER TABLE "ExamAppeal" ADD CONSTRAINT "ExamAppeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAppeal_resolvedById_fkey' AND conrelid = '"ExamAppeal"'::regclass) THEN
    ALTER TABLE "ExamAppeal" ADD CONSTRAINT "ExamAppeal_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAnswerRubricScore_attemptAnswerId_fkey' AND conrelid = '"ExamAnswerRubricScore"'::regclass) THEN
    ALTER TABLE "ExamAnswerRubricScore" ADD CONSTRAINT "ExamAnswerRubricScore_attemptAnswerId_fkey" FOREIGN KEY ("attemptAnswerId") REFERENCES "AttemptAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAnswerRubricScore_criterionId_fkey' AND conrelid = '"ExamAnswerRubricScore"'::regclass) THEN
    ALTER TABLE "ExamAnswerRubricScore" ADD CONSTRAINT "ExamAnswerRubricScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "ExamAppeal" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ExamAppeal" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "ExamAppeal" FROM anon;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "ExamAppeal" FROM authenticated;
  END IF;
END $$;

ALTER TABLE "ExamAnswerRubricScore" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ExamAnswerRubricScore" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "ExamAnswerRubricScore" FROM anon;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "ExamAnswerRubricScore" FROM authenticated;
  END IF;
END $$;
