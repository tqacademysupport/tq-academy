-- LMS 3.3 Wave 2: Exam Design Studio (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).

ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "weight" DOUBLE PRECISION NOT NULL DEFAULT 1;

ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "publishedVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "variantCount" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "matrixConfigJson" TEXT NOT NULL DEFAULT '';

ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "frozenAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "ExamVariant" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "totalPoints" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "snapshotJson" TEXT NOT NULL,
    "matrixSummaryJson" TEXT NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamVariant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ExamVersion" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "passingScore" DOUBLE PRECISION NOT NULL,
    "maxAttempts" INTEGER NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
    "shuffleOptions" BOOLEAN NOT NULL DEFAULT false,
    "availableFrom" TIMESTAMP(3),
    "availableUntil" TIMESTAMP(3),
    "matrixConfigJson" TEXT NOT NULL DEFAULT '',
    "snapshotJson" TEXT NOT NULL,
    "variantCount" INTEGER NOT NULL DEFAULT 0,
    "totalPoints" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "publishedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ExamAccommodation" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "extraMinutes" INTEGER NOT NULL DEFAULT 0,
    "extraAttempts" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExamAccommodation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "variantId" TEXT;

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "variantCode" TEXT NOT NULL DEFAULT '';

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "extraMinutesApplied" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "examVersion" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "ExamVariant_examId_version_code_key" ON "ExamVariant"("examId", "version", "code");

CREATE INDEX IF NOT EXISTS "ExamVariant_examId_isActive_idx" ON "ExamVariant"("examId", "isActive");

CREATE INDEX IF NOT EXISTS "ExamVariant_examId_version_idx" ON "ExamVariant"("examId", "version");

CREATE UNIQUE INDEX IF NOT EXISTS "ExamVersion_examId_version_key" ON "ExamVersion"("examId", "version");

CREATE INDEX IF NOT EXISTS "ExamVersion_examId_createdAt_idx" ON "ExamVersion"("examId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "ExamAccommodation_examId_userId_key" ON "ExamAccommodation"("examId", "userId");

CREATE INDEX IF NOT EXISTS "ExamAccommodation_userId_idx" ON "ExamAccommodation"("userId");

CREATE INDEX IF NOT EXISTS "ExamAttempt_variantId_idx" ON "ExamAttempt"("variantId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamVariant_examId_fkey') THEN
    ALTER TABLE "ExamVariant" ADD CONSTRAINT "ExamVariant_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamVersion_examId_fkey') THEN
    ALTER TABLE "ExamVersion" ADD CONSTRAINT "ExamVersion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAccommodation_examId_fkey') THEN
    ALTER TABLE "ExamAccommodation" ADD CONSTRAINT "ExamAccommodation_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAccommodation_userId_fkey') THEN
    ALTER TABLE "ExamAccommodation" ADD CONSTRAINT "ExamAccommodation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAttempt_variantId_fkey') THEN
    ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ExamVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- RLS: bật cho 3 bảng mới, thu quyền anon/authenticated (backend dùng role bỏ qua RLS, không tạo policy mở).

ALTER TABLE "ExamVariant" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "ExamVersion" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "ExamAccommodation" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "ExamVariant", "ExamVersion", "ExamAccommodation" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "ExamVariant", "ExamVersion", "ExamAccommodation" FROM authenticated;
  END IF;
END $$;
