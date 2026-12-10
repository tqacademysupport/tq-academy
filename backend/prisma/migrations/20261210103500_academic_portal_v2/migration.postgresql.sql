-- Duplicate non-empty schedule codes cause the transaction to roll back.
BEGIN;

ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "codePrefix" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "studentCode" TEXT;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "totalSessions" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "scheduleConfig" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "ClassSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "sessionNumber" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL DEFAULT '',
    "sessionDate" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "meetLink" TEXT NOT NULL DEFAULT '',
    "room" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "originalDate" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "isCustomEdited" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassSession_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ClassTransferLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "enrollmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "fromScheduleId" TEXT,
    "toScheduleId" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "transferredBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ClassAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "sessionId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "attachmentUrl" TEXT NOT NULL DEFAULT '',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "allowLate" BOOLEAN NOT NULL DEFAULT true,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassAssignment_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AssignmentSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assignmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "contentText" TEXT NOT NULL DEFAULT '',
    "submissionUrl" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "grade" TEXT NOT NULL DEFAULT '',
    "feedback" TEXT NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AssignmentSubmission_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClassAssignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentSubmission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClassSession_scheduleId_sessionDate_idx" ON "ClassSession"("scheduleId", "sessionDate");
CREATE INDEX IF NOT EXISTS "ClassSession_sessionDate_idx" ON "ClassSession"("sessionDate");
CREATE INDEX IF NOT EXISTS "ClassTransferLog_userId_createdAt_idx" ON "ClassTransferLog"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClassTransferLog_enrollmentId_createdAt_idx" ON "ClassTransferLog"("enrollmentId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClassAssignment_scheduleId_dueAt_idx" ON "ClassAssignment"("scheduleId", "dueAt");
CREATE INDEX IF NOT EXISTS "ClassAssignment_courseId_dueAt_idx" ON "ClassAssignment"("courseId", "dueAt");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_userId_submittedAt_idx" ON "AssignmentSubmission"("userId", "submittedAt");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_assignmentId_status_idx" ON "AssignmentSubmission"("assignmentId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "AssignmentSubmission_assignmentId_userId_key" ON "AssignmentSubmission"("assignmentId", "userId");
CREATE INDEX IF NOT EXISTS "Schedule_courseId_code_idx" ON "Schedule"("courseId", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "Schedule_code_nonempty_key" ON "Schedule"("code") WHERE "code" <> '';

-- Backfill academic codes
LOCK TABLE "Course", "User" IN SHARE ROW EXCLUSIVE MODE;

WITH known_courses("id", "title", "prefix") AS (
    VALUES
        ('d6a1df35-c19d-4a50-b5fc-70f981687aae', 'Combo  Ads Tiktok, Facebook t?ng k?m ( d?ch v? mxh )', 'COMBO'),
        ('f405009c-6686-4fb0-ac23-bcd53d8fc279', 'Kh?a H?c ADS Facebook', 'FBADS'),
        ('adfb0a59-d8ac-4721-a76e-1143b9b5a090', 'Reup Live Tik Tok', 'REUP')
),
matched_courses AS (
    SELECT
        course."id",
        COALESCE(by_id."prefix", by_title."prefix") AS "prefix"
    FROM "Course" AS course
    LEFT JOIN known_courses AS by_id ON by_id."id" = course."id"
    LEFT JOIN known_courses AS by_title ON by_title."title" = course."title"
    WHERE by_id."prefix" IS NOT NULL OR by_title."prefix" IS NOT NULL
)
UPDATE "Course" AS course
SET "codePrefix" = matched_courses."prefix"
FROM matched_courses
WHERE course."id" = matched_courses."id" AND course."codePrefix" = '';

WITH missing_codes AS (
    SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS position
    FROM "User"
    WHERE "studentCode" IS NULL OR "studentCode" = ''
),
candidate_numbers AS (
    SELECT ROW_NUMBER() OVER () AS number FROM "User"
),
candidate_codes AS (
    SELECT number, 'HV-' || CASE WHEN number < 10000 THEN LPAD(CAST(number AS TEXT), 4, '0') ELSE CAST(number AS TEXT) END AS code
    FROM candidate_numbers
),
available_codes AS (
    SELECT candidate.code, ROW_NUMBER() OVER (ORDER BY candidate.number) AS position
    FROM candidate_codes AS candidate
    WHERE candidate.code NOT IN (
        SELECT "studentCode" FROM "User" WHERE "studentCode" IS NOT NULL
    )
)
UPDATE "User" AS student
SET "studentCode" = available_codes.code
FROM missing_codes
JOIN available_codes ON available_codes.position = missing_codes.position
WHERE student."id" = missing_codes."id"
    AND (student."studentCode" IS NULL OR student."studentCode" = '');
-- End backfill academic codes

CREATE UNIQUE INDEX IF NOT EXISTS "User_studentCode_key" ON "User"("studentCode");

COMMIT;
