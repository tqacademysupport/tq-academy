-- Step 6: Course categories and optional course slug (PostgreSQL, additive & idempotent)

CREATE TABLE IF NOT EXISTS "CourseCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "orderNo" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseCategory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CourseCategory_slug_key" ON "CourseCategory"("slug");
CREATE INDEX IF NOT EXISTS "CourseCategory_isActive_orderNo_idx" ON "CourseCategory"("isActive", "orderNo");

ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "categoryId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Course_slug_key" ON "Course"("slug");
CREATE INDEX IF NOT EXISTS "Course_categoryId_status_idx" ON "Course"("categoryId", "status");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Course_categoryId_fkey'
    ) THEN
        ALTER TABLE "Course"
            ADD CONSTRAINT "Course_categoryId_fkey"
            FOREIGN KEY ("categoryId") REFERENCES "CourseCategory"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
