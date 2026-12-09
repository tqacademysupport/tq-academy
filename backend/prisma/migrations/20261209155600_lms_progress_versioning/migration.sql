-- CreateTable
CREATE TABLE "LessonProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "enrollmentId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LessonProgress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Question" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "categoryId" TEXT,
    "bankKey" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "explanation" TEXT,
    "difficulty" TEXT NOT NULL DEFAULT 'MEDIUM',
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Question_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "QuestionCategory" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Question" ("categoryId", "createdAt", "difficulty", "explanation", "id", "prompt", "status", "type", "updatedAt", "version") SELECT "categoryId", "createdAt", "difficulty", "explanation", "id", "prompt", "status", "type", "updatedAt", "version" FROM "Question";
DROP TABLE "Question";
ALTER TABLE "new_Question" RENAME TO "Question";
CREATE INDEX "Question_categoryId_status_idx" ON "Question"("categoryId", "status");
CREATE INDEX "Question_type_difficulty_idx" ON "Question"("type", "difficulty");
CREATE UNIQUE INDEX "Question_bankKey_version_key" ON "Question"("bankKey", "version");
CREATE TABLE "new_StudyDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Giáo trình',
    "courseId" TEXT,
    "courseTitle" TEXT,
    "lessonId" TEXT,
    "uploadedFileId" TEXT,
    "documentKey" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "replacesId" TEXT,
    "description" TEXT,
    "fileUrl" TEXT NOT NULL,
    "fileType" TEXT NOT NULL DEFAULT 'PDF',
    "accessLevel" TEXT NOT NULL DEFAULT 'PUBLIC',
    "authorId" TEXT,
    "authorName" TEXT NOT NULL DEFAULT 'Phòng Đào tạo',
    "downloads" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudyDocument_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StudyDocument_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StudyDocument_uploadedFileId_fkey" FOREIGN KEY ("uploadedFileId") REFERENCES "UploadedFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StudyDocument_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StudyDocument_replacesId_fkey" FOREIGN KEY ("replacesId") REFERENCES "StudyDocument" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_StudyDocument" ("accessLevel", "authorId", "authorName", "category", "courseId", "courseTitle", "createdAt", "description", "downloads", "fileType", "fileUrl", "id", "lessonId", "title", "updatedAt", "uploadedFileId") SELECT "accessLevel", "authorId", "authorName", "category", "courseId", "courseTitle", "createdAt", "description", "downloads", "fileType", "fileUrl", "id", "lessonId", "title", "updatedAt", "uploadedFileId" FROM "StudyDocument";
DROP TABLE "StudyDocument";
ALTER TABLE "new_StudyDocument" RENAME TO "StudyDocument";
CREATE UNIQUE INDEX "StudyDocument_replacesId_key" ON "StudyDocument"("replacesId");
CREATE INDEX "StudyDocument_courseId_category_idx" ON "StudyDocument"("courseId", "category");
CREATE INDEX "StudyDocument_lessonId_idx" ON "StudyDocument"("lessonId");
CREATE INDEX "StudyDocument_accessLevel_createdAt_idx" ON "StudyDocument"("accessLevel", "createdAt");
CREATE INDEX "StudyDocument_authorId_idx" ON "StudyDocument"("authorId");
CREATE INDEX "StudyDocument_documentKey_status_idx" ON "StudyDocument"("documentKey", "status");
CREATE UNIQUE INDEX "StudyDocument_documentKey_version_key" ON "StudyDocument"("documentKey", "version");
CREATE TABLE "new_VocabularyItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "topicId" TEXT NOT NULL,
    "itemKey" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "pronunciation" TEXT,
    "meaning" TEXT NOT NULL,
    "example" TEXT,
    "audioUrl" TEXT,
    "imageUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VocabularyItem_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "VocabularyTopic" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_VocabularyItem" ("audioUrl", "createdAt", "example", "id", "imageUrl", "meaning", "pronunciation", "status", "term", "topicId", "updatedAt") SELECT "audioUrl", "createdAt", "example", "id", "imageUrl", "meaning", "pronunciation", "status", "term", "topicId", "updatedAt" FROM "VocabularyItem";
DROP TABLE "VocabularyItem";
ALTER TABLE "new_VocabularyItem" RENAME TO "VocabularyItem";
CREATE INDEX "VocabularyItem_term_idx" ON "VocabularyItem"("term");
CREATE INDEX "VocabularyItem_topicId_status_idx" ON "VocabularyItem"("topicId", "status");
CREATE UNIQUE INDEX "VocabularyItem_topicId_term_key" ON "VocabularyItem"("topicId", "term");
CREATE UNIQUE INDEX "VocabularyItem_itemKey_version_key" ON "VocabularyItem"("itemKey", "version");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "LessonProgress_lessonId_status_idx" ON "LessonProgress"("lessonId", "status");

-- CreateIndex
CREATE INDEX "LessonProgress_enrollmentId_status_idx" ON "LessonProgress"("enrollmentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LessonProgress_enrollmentId_lessonId_key" ON "LessonProgress"("enrollmentId", "lessonId");
