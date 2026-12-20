-- Yêu cầu trùng lịch + ngày hiệu lực chuyển lớp (PostgreSQL, chỉ bổ sung, chạy lại được).

ALTER TABLE "ClassTransferLog" ADD COLUMN IF NOT EXISTS "effectiveDate" TEXT;

CREATE TABLE IF NOT EXISTS "ScheduleConflictRequest" (
  "id" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "currentScheduleId" TEXT,
  "reason" TEXT NOT NULL,
  "followUpNote" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "staffNote" TEXT NOT NULL DEFAULT '',
  "targetScheduleId" TEXT,
  "effectiveDate" TEXT,
  "resolvedById" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ScheduleConflictRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ScheduleConflictRequest_enrollmentId_status_idx" ON "ScheduleConflictRequest"("enrollmentId", "status");
CREATE INDEX IF NOT EXISTS "ScheduleConflictRequest_userId_status_idx" ON "ScheduleConflictRequest"("userId", "status");
CREATE INDEX IF NOT EXISTS "ScheduleConflictRequest_status_createdAt_idx" ON "ScheduleConflictRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ScheduleConflictRequest_courseId_status_idx" ON "ScheduleConflictRequest"("courseId", "status");

-- X03: chỉ tối đa 1 yêu cầu OPEN cho mỗi lượt học.
CREATE UNIQUE INDEX IF NOT EXISTS "ScheduleConflictRequest_open_enrollment_uq" ON "ScheduleConflictRequest"("enrollmentId") WHERE "status" = 'OPEN';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ScheduleConflictRequest_enrollmentId_fkey' AND conrelid = '"ScheduleConflictRequest"'::regclass
  ) THEN
    ALTER TABLE "ScheduleConflictRequest" ADD CONSTRAINT "ScheduleConflictRequest_enrollmentId_fkey"
      FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ScheduleConflictRequest_userId_fkey' AND conrelid = '"ScheduleConflictRequest"'::regclass
  ) THEN
    ALTER TABLE "ScheduleConflictRequest" ADD CONSTRAINT "ScheduleConflictRequest_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ScheduleConflictRequest_courseId_fkey' AND conrelid = '"ScheduleConflictRequest"'::regclass
  ) THEN
    ALTER TABLE "ScheduleConflictRequest" ADD CONSTRAINT "ScheduleConflictRequest_courseId_fkey"
      FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ScheduleConflictRequest_currentScheduleId_fkey' AND conrelid = '"ScheduleConflictRequest"'::regclass
  ) THEN
    ALTER TABLE "ScheduleConflictRequest" ADD CONSTRAINT "ScheduleConflictRequest_currentScheduleId_fkey"
      FOREIGN KEY ("currentScheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ScheduleConflictRequest_targetScheduleId_fkey' AND conrelid = '"ScheduleConflictRequest"'::regclass
  ) THEN
    ALTER TABLE "ScheduleConflictRequest" ADD CONSTRAINT "ScheduleConflictRequest_targetScheduleId_fkey"
      FOREIGN KEY ("targetScheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
