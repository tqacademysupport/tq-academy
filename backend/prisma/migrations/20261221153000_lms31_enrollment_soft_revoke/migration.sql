-- LMS 3.1: thu hồi quyền học mềm (SQLite, chỉ bổ sung, 0 DROP).
-- Lượt học cũ tự có accessStatus = 'ACTIVE'. SQLite không có ADD COLUMN IF NOT EXISTS: ALTER chỉ chạy một lần.
ALTER TABLE "Enrollment" ADD COLUMN "accessStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Enrollment" ADD COLUMN "revokedAt" DATETIME;
ALTER TABLE "Enrollment" ADD COLUMN "revokedReason" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "Enrollment_userId_accessStatus_idx" ON "Enrollment"("userId", "accessStatus");
CREATE INDEX IF NOT EXISTS "Enrollment_courseId_accessStatus_idx" ON "Enrollment"("courseId", "accessStatus");
