-- LMS 3.3 Wave 3: Professional Exam Room. Chỉ bổ sung, 0 DROP.
ALTER TABLE "ExamAttempt" ADD COLUMN "activeSessionId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ExamAttempt" ADD COLUMN "sessionHeartbeatAt" DATETIME;
ALTER TABLE "ExamAttempt" ADD COLUMN "sessionClaimCount" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ExamAttempt" ADD COLUMN "submitReason" TEXT NOT NULL DEFAULT '';

CREATE TABLE "ExamAttemptEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "attemptId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL DEFAULT '',
    "detailJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamAttemptEvent_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ExamAttemptEvent_attemptId_createdAt_idx" ON "ExamAttemptEvent"("attemptId", "createdAt");
CREATE INDEX "ExamAttemptEvent_attemptId_eventType_idx" ON "ExamAttemptEvent"("attemptId", "eventType");
