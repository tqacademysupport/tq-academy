BEGIN IMMEDIATE;

ALTER TABLE "Schedule" ADD COLUMN "isPublished" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Schedule" ADD COLUMN "publishedAt" DATETIME;

CREATE TABLE "ScheduleSessionOverride" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'RESCHEDULED',
    "originalDate" TEXT NOT NULL DEFAULT '',
    "sessionDate" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "room" TEXT NOT NULL DEFAULT '',
    "meetLink" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScheduleSessionOverride_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Schedule_isPublished_idx" ON "Schedule" ("isPublished");
CREATE INDEX "ScheduleSessionOverride_scheduleId_sessionDate_idx" ON "ScheduleSessionOverride" ("scheduleId", "sessionDate");
CREATE INDEX "ScheduleSessionOverride_sessionDate_idx" ON "ScheduleSessionOverride" ("sessionDate");

COMMIT;
