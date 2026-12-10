BEGIN;

CREATE TABLE IF NOT EXISTS "SessionCompletion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "enrollmentId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "sessionNumber" INTEGER,
    "sessionDate" TEXT NOT NULL,
    "curriculumIndex" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "verifiedById" TEXT NOT NULL,
    "verifiedByName" TEXT NOT NULL DEFAULT '',
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SessionCompletion_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SessionCompletion_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SessionCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "SessionCompletion_enrollmentId_scheduleId_sessionDate_key"
    ON "SessionCompletion" ("enrollmentId", "scheduleId", "sessionDate");
CREATE INDEX IF NOT EXISTS "SessionCompletion_scheduleId_sessionDate_idx"
    ON "SessionCompletion" ("scheduleId", "sessionDate");
CREATE INDEX IF NOT EXISTS "SessionCompletion_userId_courseId_status_idx"
    ON "SessionCompletion" ("userId", "courseId", "status");

COMMIT;
