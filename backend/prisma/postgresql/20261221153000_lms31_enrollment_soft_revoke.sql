-- LMS 3.1: thu hồi quyền học mềm (PostgreSQL, chỉ bổ sung, chạy lại được, 0 DROP).
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "accessStatus" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMP(3);
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "revokedReason" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "Enrollment_userId_accessStatus_idx" ON "Enrollment"("userId", "accessStatus");
CREATE INDEX IF NOT EXISTS "Enrollment_courseId_accessStatus_idx" ON "Enrollment"("courseId", "accessStatus");
