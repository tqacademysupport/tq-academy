-- LMS 3.2 Wave 3: Live Teaching Cockpit (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).
CREATE TABLE IF NOT EXISTS "AttendanceAuditLog" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "previousStatus" TEXT NOT NULL DEFAULT '',
    "newStatus" TEXT NOT NULL,
    "previousNote" TEXT NOT NULL DEFAULT '',
    "newNote" TEXT NOT NULL DEFAULT '',
    "changedById" TEXT,
    "changedByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LiveSessionNote" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "teacherId" TEXT,
    "lessonPlanNotes" TEXT NOT NULL DEFAULT '',
    "teachingNotes" TEXT NOT NULL DEFAULT '',
    "summaryNotes" TEXT NOT NULL DEFAULT '',
    "completedTopicIdsJson" TEXT NOT NULL DEFAULT '[]',
    "sharedWithStudents" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LiveSessionNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LiveSessionPoll" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "createdById" TEXT,
    "type" TEXT NOT NULL DEFAULT 'POLL',
    "prompt" TEXT NOT NULL,
    "optionsJson" TEXT NOT NULL DEFAULT '[]',
    "correctOptionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "allowMultiple" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    CONSTRAINT "LiveSessionPoll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LiveSessionPollResponse" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "selectedJson" TEXT NOT NULL DEFAULT '[]',
    "textResponse" TEXT NOT NULL DEFAULT '',
    "isCorrect" BOOLEAN,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LiveSessionPollResponse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RubricCommentBank" (
    "id" TEXT NOT NULL,
    "courseId" TEXT,
    "createdById" TEXT,
    "tag" TEXT NOT NULL DEFAULT 'Chung',
    "content" TEXT NOT NULL,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RubricCommentBank_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AttendanceAuditLog_scheduleId_sessionDate_createdAt_idx" ON "AttendanceAuditLog"("scheduleId", "sessionDate", "createdAt");
CREATE INDEX IF NOT EXISTS "AttendanceAuditLog_userId_sessionDate_idx" ON "AttendanceAuditLog"("userId", "sessionDate");
CREATE UNIQUE INDEX IF NOT EXISTS "LiveSessionNote_scheduleId_sessionDate_key" ON "LiveSessionNote"("scheduleId", "sessionDate");
CREATE INDEX IF NOT EXISTS "LiveSessionNote_scheduleId_archivedAt_idx" ON "LiveSessionNote"("scheduleId", "archivedAt");
CREATE INDEX IF NOT EXISTS "LiveSessionPoll_scheduleId_sessionDate_status_idx" ON "LiveSessionPoll"("scheduleId", "sessionDate", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "LiveSessionPollResponse_pollId_userId_key" ON "LiveSessionPollResponse"("pollId", "userId");
CREATE INDEX IF NOT EXISTS "LiveSessionPollResponse_pollId_submittedAt_idx" ON "LiveSessionPollResponse"("pollId", "submittedAt");
CREATE INDEX IF NOT EXISTS "LiveSessionPollResponse_userId_submittedAt_idx" ON "LiveSessionPollResponse"("userId", "submittedAt");
CREATE INDEX IF NOT EXISTS "RubricCommentBank_courseId_usageCount_idx" ON "RubricCommentBank"("courseId", "usageCount");
CREATE INDEX IF NOT EXISTS "RubricCommentBank_createdById_updatedAt_idx" ON "RubricCommentBank"("createdById", "updatedAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceAuditLog_scheduleId_fkey') THEN
    ALTER TABLE "AttendanceAuditLog" ADD CONSTRAINT "AttendanceAuditLog_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceAuditLog_userId_fkey') THEN
    ALTER TABLE "AttendanceAuditLog" ADD CONSTRAINT "AttendanceAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceAuditLog_changedById_fkey') THEN
    ALTER TABLE "AttendanceAuditLog" ADD CONSTRAINT "AttendanceAuditLog_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionNote_scheduleId_fkey') THEN
    ALTER TABLE "LiveSessionNote" ADD CONSTRAINT "LiveSessionNote_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionNote_teacherId_fkey') THEN
    ALTER TABLE "LiveSessionNote" ADD CONSTRAINT "LiveSessionNote_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionPoll_scheduleId_fkey') THEN
    ALTER TABLE "LiveSessionPoll" ADD CONSTRAINT "LiveSessionPoll_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionPoll_createdById_fkey') THEN
    ALTER TABLE "LiveSessionPoll" ADD CONSTRAINT "LiveSessionPoll_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionPollResponse_pollId_fkey') THEN
    ALTER TABLE "LiveSessionPollResponse" ADD CONSTRAINT "LiveSessionPollResponse_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "LiveSessionPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LiveSessionPollResponse_userId_fkey') THEN
    ALTER TABLE "LiveSessionPollResponse" ADD CONSTRAINT "LiveSessionPollResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RubricCommentBank_courseId_fkey') THEN
    ALTER TABLE "RubricCommentBank" ADD CONSTRAINT "RubricCommentBank_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RubricCommentBank_createdById_fkey') THEN
    ALTER TABLE "RubricCommentBank" ADD CONSTRAINT "RubricCommentBank_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- RLS: bật cho 5 bảng mới, thu quyền anon/authenticated (backend dùng role bỏ qua RLS, không tạo policy mở).
ALTER TABLE "AttendanceAuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LiveSessionNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LiveSessionPoll" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LiveSessionPollResponse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RubricCommentBank" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "AttendanceAuditLog", "LiveSessionNote", "LiveSessionPoll", "LiveSessionPollResponse", "RubricCommentBank" FROM anon;
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "AttendanceAuditLog", "LiveSessionNote", "LiveSessionPoll", "LiveSessionPollResponse", "RubricCommentBank" FROM authenticated;
  END IF;
END $$;
