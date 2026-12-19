-- Step 7: Course completion certificates & public verification (PostgreSQL, additive & idempotent)

CREATE TABLE IF NOT EXISTS "CourseCertificate" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "studentName" TEXT NOT NULL,
  "courseTitle" TEXT NOT NULL,
  "instructorName" TEXT NOT NULL DEFAULT 'TQ Academy',
  "status" TEXT NOT NULL DEFAULT 'ISSUED',
  "issuedById" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CourseCertificate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CourseCertificate_code_key" ON "CourseCertificate"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "CourseCertificate_courseId_userId_key" ON "CourseCertificate"("courseId", "userId");
CREATE INDEX IF NOT EXISTS "CourseCertificate_userId_issuedAt_idx" ON "CourseCertificate"("userId", "issuedAt");
CREATE INDEX IF NOT EXISTS "CourseCertificate_courseId_status_idx" ON "CourseCertificate"("courseId", "status");
