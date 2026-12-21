-- LMS 3.2 Wave 1: Smart Learning Room (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "chaptersJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Lesson" ADD COLUMN IF NOT EXISTS "subtitlesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "watchedSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "watchedRangesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "playbackRate" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "sessionRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "lastHeartbeatAt" TIMESTAMP(3);
ALTER TABLE "LessonProgress" ADD COLUMN IF NOT EXISTS "lastDeviceLabel" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "LessonNote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "timestampSec" INTEGER,
    "content" TEXT NOT NULL,
    "isBookmark" BOOLEAN NOT NULL DEFAULT false,
    "tag" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LessonNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LessonNote_userId_lessonId_idx" ON "LessonNote"("userId", "lessonId");
CREATE INDEX IF NOT EXISTS "LessonNote_userId_courseId_idx" ON "LessonNote"("userId", "courseId");
CREATE INDEX IF NOT EXISTS "LessonNote_lessonId_isBookmark_idx" ON "LessonNote"("lessonId", "isBookmark");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonNote_userId_fkey') THEN
    ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonNote_courseId_fkey') THEN
    ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LessonNote_lessonId_fkey') THEN
    ALTER TABLE "LessonNote" ADD CONSTRAINT "LessonNote_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "LessonNote" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "LessonNote" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "LessonNote" FROM authenticated;
  END IF;
END $$;
