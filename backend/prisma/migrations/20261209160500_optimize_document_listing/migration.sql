-- DropIndex
DROP INDEX "StudyDocument_courseId_category_idx";

-- CreateIndex
CREATE INDEX "StudyDocument_courseId_category_createdAt_idx" ON "StudyDocument"("courseId", "category", "createdAt");
