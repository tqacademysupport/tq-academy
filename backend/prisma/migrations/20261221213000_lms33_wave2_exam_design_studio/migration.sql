-- LMS 3.3 Wave 2: Exam Design Studio. Chỉ bổ sung, 0 DROP.
ALTER TABLE "Exam" ADD COLUMN "weight" REAL NOT NULL DEFAULT 1;
ALTER TABLE "Exam" ADD COLUMN "publishedVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Exam" ADD COLUMN "variantCount" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Exam" ADD COLUMN "matrixConfigJson" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Exam" ADD COLUMN "frozenAt" DATETIME;

CREATE TABLE "ExamVariant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "examId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "totalPoints" REAL NOT NULL DEFAULT 0,
    "snapshotJson" TEXT NOT NULL,
    "matrixSummaryJson" TEXT NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamVariant_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ExamVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "examId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "passingScore" REAL NOT NULL,
    "maxAttempts" INTEGER NOT NULL,
    "weight" REAL NOT NULL DEFAULT 1,
    "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
    "shuffleOptions" BOOLEAN NOT NULL DEFAULT false,
    "availableFrom" DATETIME,
    "availableUntil" DATETIME,
    "matrixConfigJson" TEXT NOT NULL DEFAULT '',
    "snapshotJson" TEXT NOT NULL,
    "variantCount" INTEGER NOT NULL DEFAULT 0,
    "totalPoints" REAL NOT NULL DEFAULT 0,
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "publishedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExamVersion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ExamAccommodation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "examId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "extraMinutes" INTEGER NOT NULL DEFAULT 0,
    "extraAttempts" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExamAccommodation_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamAccommodation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "ExamAttempt" ADD COLUMN "variantId" TEXT REFERENCES "ExamVariant" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ExamAttempt" ADD COLUMN "variantCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ExamAttempt" ADD COLUMN "extraMinutesApplied" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ExamAttempt" ADD COLUMN "examVersion" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "ExamVariant_examId_version_code_key" ON "ExamVariant"("examId", "version", "code");
CREATE INDEX "ExamVariant_examId_isActive_idx" ON "ExamVariant"("examId", "isActive");
CREATE INDEX "ExamVariant_examId_version_idx" ON "ExamVariant"("examId", "version");
CREATE UNIQUE INDEX "ExamVersion_examId_version_key" ON "ExamVersion"("examId", "version");
CREATE INDEX "ExamVersion_examId_createdAt_idx" ON "ExamVersion"("examId", "createdAt");
CREATE UNIQUE INDEX "ExamAccommodation_examId_userId_key" ON "ExamAccommodation"("examId", "userId");
CREATE INDEX "ExamAccommodation_userId_idx" ON "ExamAccommodation"("userId");
CREATE INDEX "ExamAttempt_variantId_idx" ON "ExamAttempt"("variantId");
