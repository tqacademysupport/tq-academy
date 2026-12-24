-- LMS 3.3 Wave 1: Advanced Question Bank. Chỉ bổ sung, 0 DROP.
ALTER TABLE "QuestionCategory" ADD COLUMN "courseId" TEXT REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "QuestionCategory" ADD COLUMN "parentId" TEXT REFERENCES "QuestionCategory" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Question" ADD COLUMN "chapterId" TEXT REFERENCES "Chapter" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Question" ADD COLUMN "topic" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN "learningObjective" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN "bloomLevel" TEXT NOT NULL DEFAULT 'UNDERSTAND';
ALTER TABLE "Question" ADD COLUMN "defaultPoints" REAL NOT NULL DEFAULT 1;
ALTER TABLE "Question" ADD COLUMN "normalizedPromptHash" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Question" ADD COLUMN "reviewedById" TEXT;
ALTER TABLE "Question" ADD COLUMN "reviewedAt" DATETIME;
ALTER TABLE "Question" ADD COLUMN "reviewNote" TEXT NOT NULL DEFAULT '';

CREATE TABLE "QuestionVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "questionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "bloomLevel" TEXT NOT NULL DEFAULT 'UNDERSTAND',
    "topic" TEXT NOT NULL DEFAULT '',
    "learningObjective" TEXT NOT NULL DEFAULT '',
    "defaultPoints" REAL NOT NULL DEFAULT 1,
    "explanation" TEXT,
    "answerKey" TEXT NOT NULL DEFAULT '',
    "rubricGuide" TEXT NOT NULL DEFAULT '',
    "optionsJson" TEXT NOT NULL DEFAULT '[]',
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "changedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionVersion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "QuestionAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "questionId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionAuditLog_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "QuestionCategory_courseId_idx" ON "QuestionCategory"("courseId");
CREATE INDEX "QuestionCategory_parentId_idx" ON "QuestionCategory"("parentId");
CREATE INDEX "Question_chapterId_status_idx" ON "Question"("chapterId", "status");
CREATE INDEX "Question_bloomLevel_difficulty_idx" ON "Question"("bloomLevel", "difficulty");
CREATE INDEX "Question_normalizedPromptHash_idx" ON "Question"("normalizedPromptHash");
CREATE INDEX "Question_createdById_status_idx" ON "Question"("createdById", "status");
CREATE UNIQUE INDEX "QuestionVersion_questionId_version_key" ON "QuestionVersion"("questionId", "version");
CREATE INDEX "QuestionVersion_questionId_createdAt_idx" ON "QuestionVersion"("questionId", "createdAt");
CREATE INDEX "QuestionAuditLog_questionId_createdAt_idx" ON "QuestionAuditLog"("questionId", "createdAt");
CREATE INDEX "QuestionAuditLog_action_createdAt_idx" ON "QuestionAuditLog"("action", "createdAt");
