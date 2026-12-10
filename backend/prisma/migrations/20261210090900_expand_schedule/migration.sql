BEGIN IMMEDIATE;

CREATE TABLE "new_Schedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "days" TEXT NOT NULL DEFAULT '',
    "time" TEXT NOT NULL,
    "meetLink" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "semester" TEXT NOT NULL DEFAULT 'HK1-2026',
    "shiftType" TEXT NOT NULL DEFAULT 'TOI',
    "room" TEXT NOT NULL DEFAULT 'Online · Google Meet',
    "instructorName" TEXT NOT NULL DEFAULT '',
    "maxStudents" INTEGER NOT NULL DEFAULT 30,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Schedule_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Assign stable codes to existing shifts using their primary keys.
INSERT INTO "new_Schedule" ("id", "courseId", "name", "days", "time", "meetLink", "code")
SELECT "id", "courseId", "name", "days", "time", "meetLink",
       printf('CA-%02d', row_number() OVER (ORDER BY "id"))
FROM "Schedule";

DROP TABLE "Schedule";
ALTER TABLE "new_Schedule" RENAME TO "Schedule";

CREATE INDEX "Schedule_courseId_idx" ON "Schedule" ("courseId");
CREATE INDEX "Schedule_courseId_status_idx" ON "Schedule" ("courseId", "status");
CREATE INDEX "Schedule_semester_idx" ON "Schedule" ("semester");
CREATE INDEX "Schedule_shiftType_idx" ON "Schedule" ("shiftType");

COMMIT;
