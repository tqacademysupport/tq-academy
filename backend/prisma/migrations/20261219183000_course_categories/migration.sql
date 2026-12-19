-- Step 6: Course categories and optional course slug (SQLite)

CREATE TABLE IF NOT EXISTS "CourseCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "orderNo" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "CourseCategory_slug_key" ON "CourseCategory"("slug");
CREATE INDEX IF NOT EXISTS "CourseCategory_isActive_orderNo_idx" ON "CourseCategory"("isActive", "orderNo");

ALTER TABLE "Course" ADD COLUMN "slug" TEXT;
ALTER TABLE "Course" ADD COLUMN "categoryId" TEXT REFERENCES "CourseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS "Course_slug_key" ON "Course"("slug");
CREATE INDEX IF NOT EXISTS "Course_categoryId_status_idx" ON "Course"("categoryId", "status");
