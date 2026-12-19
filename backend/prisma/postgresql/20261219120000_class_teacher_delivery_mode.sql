-- PostgreSQL: chỉ thêm cột, chỉ mục và khóa ngoại. Chạy lại được nhiều lần.
-- Phải áp TRƯỚC khi deploy mã đã sinh Prisma Client từ lược đồ mới. Sao lưu DB trước (backend/SCHEMA.md).
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f prisma/postgresql/20261219120000_class_teacher_delivery_mode.sql
-- Lùi (mất giá trị hai cột mới, chỉ chạy sau khi đã lùi mã):
--   ALTER TABLE "Schedule" DROP COLUMN "teacherId"; ALTER TABLE "Course" DROP COLUMN "deliveryMode";
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "deliveryMode" TEXT NOT NULL DEFAULT 'LIVE';
ALTER TABLE "Schedule" ADD COLUMN IF NOT EXISTS "teacherId" TEXT;
CREATE INDEX IF NOT EXISTS "Schedule_teacherId_idx" ON "Schedule"("teacherId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Schedule_teacherId_fkey' AND conrelid = '"Schedule"'::regclass
  ) THEN
    ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_teacherId_fkey"
      FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
