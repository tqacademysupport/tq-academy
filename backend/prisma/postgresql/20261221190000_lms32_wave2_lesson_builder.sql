-- LMS 3.2 Wave 2: Interactive Lesson Builder (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "draftBlocksJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "publishedBlocksJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "currentVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "publishedVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "builderUpdatedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "LessonVersion" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "blocksJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "changeNote" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LessonTemplate" (
    "id" TEXT NOT NULL,
    "courseId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "blocksJson" TEXT NOT NULL DEFAULT '[]',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LessonTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LessonQuickCheckAttempt" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptNo" INTEGER NOT NULL DEFAULT 1,
    "answerJson" TEXT NOT NULL DEFAULT '{}',
    "isCorrect" BOOLEAN NOT NULL DEFAULT false,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonQuickCheckAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LessonVersion_lessonId_versionNo_key" ON "LessonVersion"("lessonId", "versionNo");
CREATE INDEX IF NOT EXISTS "LessonVersion_lessonId_createdAt_idx" ON "LessonVersion"("lessonId", "createdAt");
CREATE INDEX IF NOT EXISTS "LessonTemplate_courseId_createdAt_idx" ON "LessonTemplate"("courseId", "createdAt");
CREATE INDEX IF NOT EXISTS "LessonTemplate_isSystem_category_idx" ON "LessonTemplate"("isSystem", "category");
CREATE UNIQUE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_userId_lessonId_blockId_attemptNo_key" ON "LessonQuickCheckAttempt"("userId", "lessonId", "blockId", "attemptNo");
CREATE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_userId_lessonId_blockId_idx" ON "LessonQuickCheckAttempt"("userId", "lessonId", "blockId");
CREATE INDEX IF NOT EXISTS "LessonQuickCheckAttempt_lessonId_blockId_idx" ON "LessonQuickCheckAttempt"("lessonId", "blockId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonVersion_lessonId_fkey') THEN
    ALTER TABLE "LessonVersion" ADD CONSTRAINT "LessonVersion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonVersion_createdById_fkey') THEN
    ALTER TABLE "LessonVersion" ADD CONSTRAINT "LessonVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonTemplate_courseId_fkey') THEN
    ALTER TABLE "LessonTemplate" ADD CONSTRAINT "LessonTemplate_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonTemplate_createdById_fkey') THEN
    ALTER TABLE "LessonTemplate" ADD CONSTRAINT "LessonTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonQuickCheckAttempt_lessonId_fkey') THEN
    ALTER TABLE "LessonQuickCheckAttempt" ADD CONSTRAINT "LessonQuickCheckAttempt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonQuickCheckAttempt_userId_fkey') THEN
    ALTER TABLE "LessonQuickCheckAttempt" ADD CONSTRAINT "LessonQuickCheckAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- RLS: bật cho 3 bảng mới, thu quyền anon/authenticated (backend dùng role bỏ qua RLS, không tạo policy mở).
ALTER TABLE "LessonVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LessonTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LessonQuickCheckAttempt" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "LessonVersion", "LessonTemplate", "LessonQuickCheckAttempt" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "LessonVersion", "LessonTemplate", "LessonQuickCheckAttempt" FROM authenticated;
  END IF;
END $$;
