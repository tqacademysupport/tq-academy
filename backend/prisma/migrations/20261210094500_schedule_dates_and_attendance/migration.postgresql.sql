BEGIN;

ALTER TABLE "Schedule" ADD COLUMN "startDate" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Schedule" ADD COLUMN "endDate" TEXT NOT NULL DEFAULT '';

CREATE TABLE "SessionAttendance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "sessionDate" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "note" TEXT NOT NULL DEFAULT '',
    "markedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SessionAttendance_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SessionAttendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SessionAttendance_scheduleId_sessionDate_userId_key" ON "SessionAttendance" ("scheduleId", "sessionDate", "userId");
CREATE INDEX "SessionAttendance_scheduleId_sessionDate_idx" ON "SessionAttendance" ("scheduleId", "sessionDate");
CREATE INDEX "SessionAttendance_userId_sessionDate_idx" ON "SessionAttendance" ("userId", "sessionDate");

COMMIT;
