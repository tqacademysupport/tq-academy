-- LMS 3.3 Wave 3: Professional Exam Room (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "activeSessionId" TEXT NOT NULL DEFAULT '';

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "sessionHeartbeatAt" TIMESTAMP(3);

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "sessionClaimCount" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "ExamAttempt" ADD COLUMN IF NOT EXISTS "submitReason" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "ExamAttemptEvent" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL DEFAULT '',
    "detailJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamAttemptEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ExamAttemptEvent_attemptId_createdAt_idx" ON "ExamAttemptEvent"("attemptId", "createdAt");

CREATE INDEX IF NOT EXISTS "ExamAttemptEvent_attemptId_eventType_idx" ON "ExamAttemptEvent"("attemptId", "eventType");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamAttemptEvent_attemptId_fkey') THEN
    ALTER TABLE "ExamAttemptEvent" ADD CONSTRAINT "ExamAttemptEvent_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- RLS: bật cho bảng mới, thu quyền anon/authenticated (backend dùng role bỏ qua RLS, không tạo policy mở).

ALTER TABLE "ExamAttemptEvent" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "ExamAttemptEvent" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "ExamAttemptEvent" FROM authenticated;
  END IF;
END $$;
