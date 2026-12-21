-- LMS 3.3 Wave 4: isolated personalized practice, additive and rerunnable.
-- No public policies: access is reserved for the trusted backend role.
-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeSession" (
    "id" TEXT NOT NULL,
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
    "accuracyPercent" DOUBLE PRECISION,
    "durationMinutes" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeAnswer" (
    "id" TEXT NOT NULL,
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
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PracticeReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "topic" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'ONCE',
    "targetQuestions" INTEGER NOT NULL DEFAULT 10,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT NOT NULL DEFAULT '',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeReminder_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeSession_userId_fkey' AND conrelid = '"PracticeSession"'::regclass) THEN
    ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeSession_courseId_fkey' AND conrelid = '"PracticeSession"'::regclass) THEN
    ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeAnswer_sessionId_fkey' AND conrelid = '"PracticeAnswer"'::regclass) THEN
    ALTER TABLE "PracticeAnswer" ADD CONSTRAINT "PracticeAnswer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PracticeSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeAnswer_userId_fkey' AND conrelid = '"PracticeAnswer"'::regclass) THEN
    ALTER TABLE "PracticeAnswer" ADD CONSTRAINT "PracticeAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeAnswer_courseId_fkey' AND conrelid = '"PracticeAnswer"'::regclass) THEN
    ALTER TABLE "PracticeAnswer" ADD CONSTRAINT "PracticeAnswer_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeAnswer_questionId_fkey' AND conrelid = '"PracticeAnswer"'::regclass) THEN
    ALTER TABLE "PracticeAnswer" ADD CONSTRAINT "PracticeAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeReminder_userId_fkey' AND conrelid = '"PracticeReminder"'::regclass) THEN
    ALTER TABLE "PracticeReminder" ADD CONSTRAINT "PracticeReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PracticeReminder_courseId_fkey' AND conrelid = '"PracticeReminder"'::regclass) THEN
    ALTER TABLE "PracticeReminder" ADD CONSTRAINT "PracticeReminder_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "PracticeSession" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "PracticeSession" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "PracticeSession" FROM authenticated;
  END IF;
END $$;

ALTER TABLE "PracticeAnswer" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "PracticeAnswer" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "PracticeAnswer" FROM authenticated;
  END IF;
END $$;

ALTER TABLE "PracticeReminder" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "PracticeReminder" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "PracticeReminder" FROM authenticated;
  END IF;
END $$;
