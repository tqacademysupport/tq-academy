-- LMS 3.2 Wave 3: Live Teaching Cockpit (TC01-TC05). Chỉ bổ sung, 0 DROP.
CREATE TABLE IF NOT EXISTS "AttendanceAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "previousStatus" TEXT NOT NULL DEFAULT '',
    "newStatus" TEXT NOT NULL,
    "previousNote" TEXT NOT NULL DEFAULT '',
    "newNote" TEXT NOT NULL DEFAULT '',
    "changedById" TEXT,
    "changedByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceAuditLog_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AttendanceAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AttendanceAuditLog_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "LiveSessionNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "teacherId" TEXT,
    "lessonPlanNotes" TEXT NOT NULL DEFAULT '',
    "teachingNotes" TEXT NOT NULL DEFAULT '',
    "summaryNotes" TEXT NOT NULL DEFAULT '',
    "completedTopicIdsJson" TEXT NOT NULL DEFAULT '[]',
    "sharedWithStudents" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LiveSessionNote_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LiveSessionNote_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "LiveSessionPoll" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "createdById" TEXT,
    "type" TEXT NOT NULL DEFAULT 'POLL',
    "prompt" TEXT NOT NULL,
    "optionsJson" TEXT NOT NULL DEFAULT '[]',
    "correctOptionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "allowMultiple" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    CONSTRAINT "LiveSessionPoll_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LiveSessionPoll_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "LiveSessionPollResponse" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "selectedJson" TEXT NOT NULL DEFAULT '[]',
    "textResponse" TEXT NOT NULL DEFAULT '',
    "isCorrect" BOOLEAN,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LiveSessionPollResponse_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "LiveSessionPoll" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LiveSessionPollResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "RubricCommentBank" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT,
    "createdById" TEXT,
    "tag" TEXT NOT NULL DEFAULT 'Chung',
    "content" TEXT NOT NULL,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RubricCommentBank_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RubricCommentBank_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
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
