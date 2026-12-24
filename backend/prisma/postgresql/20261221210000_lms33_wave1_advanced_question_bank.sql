-- LMS 3.3 Wave 1: Advanced Question Bank (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).
ALTER TABLE "QuestionCategory" ADD COLUMN IF NOT EXISTS "courseId" TEXT;
ALTER TABLE "QuestionCategory" ADD COLUMN IF NOT EXISTS "parentId" TEXT;

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "chapterId" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "topic" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "learningObjective" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "bloomLevel" TEXT NOT NULL DEFAULT 'UNDERSTAND';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "defaultPoints" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "normalizedPromptHash" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "reviewedById" TEXT;
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3);
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "reviewNote" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "QuestionVersion" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "bloomLevel" TEXT NOT NULL DEFAULT 'UNDERSTAND',
    "topic" TEXT NOT NULL DEFAULT '',
    "learningObjective" TEXT NOT NULL DEFAULT '',
    "defaultPoints" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "explanation" TEXT,
    "answerKey" TEXT NOT NULL DEFAULT '',
    "rubricGuide" TEXT NOT NULL DEFAULT '',
    "optionsJson" TEXT NOT NULL DEFAULT '[]',
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "QuestionAuditLog" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "QuestionCategory_courseId_idx" ON "QuestionCategory"("courseId");
CREATE INDEX IF NOT EXISTS "QuestionCategory_parentId_idx" ON "QuestionCategory"("parentId");
CREATE INDEX IF NOT EXISTS "Question_chapterId_status_idx" ON "Question"("chapterId", "status");
CREATE INDEX IF NOT EXISTS "Question_bloomLevel_difficulty_idx" ON "Question"("bloomLevel", "difficulty");
CREATE INDEX IF NOT EXISTS "Question_normalizedPromptHash_idx" ON "Question"("normalizedPromptHash");
CREATE INDEX IF NOT EXISTS "Question_createdById_status_idx" ON "Question"("createdById", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "QuestionVersion_questionId_version_key" ON "QuestionVersion"("questionId", "version");
CREATE INDEX IF NOT EXISTS "QuestionVersion_questionId_createdAt_idx" ON "QuestionVersion"("questionId", "createdAt");
CREATE INDEX IF NOT EXISTS "QuestionAuditLog_questionId_createdAt_idx" ON "QuestionAuditLog"("questionId", "createdAt");
CREATE INDEX IF NOT EXISTS "QuestionAuditLog_action_createdAt_idx" ON "QuestionAuditLog"("action", "createdAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionCategory_courseId_fkey') THEN
    ALTER TABLE "QuestionCategory" ADD CONSTRAINT "QuestionCategory_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionCategory_parentId_fkey') THEN
    ALTER TABLE "QuestionCategory" ADD CONSTRAINT "QuestionCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "QuestionCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Question_chapterId_fkey') THEN
    ALTER TABLE "Question" ADD CONSTRAINT "Question_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionVersion_questionId_fkey') THEN
    ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionAuditLog_questionId_fkey') THEN
    ALTER TABLE "QuestionAuditLog" ADD CONSTRAINT "QuestionAuditLog_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- RLS: bật cho 2 bảng mới, thu quyền anon/authenticated (backend dùng role bỏ qua RLS, không tạo policy mở).
ALTER TABLE "QuestionVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "QuestionAuditLog" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "QuestionVersion", "QuestionAuditLog" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "QuestionVersion", "QuestionAuditLog" FROM authenticated;
  END IF;
END $$;
