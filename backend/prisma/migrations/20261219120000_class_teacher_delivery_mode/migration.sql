-- SQLite (dev). Chỉ thêm cột/chỉ mục; không sửa hay xóa dữ liệu cũ.
BEGIN;

ALTER TABLE "Course" ADD COLUMN "deliveryMode" TEXT NOT NULL DEFAULT 'LIVE';
ALTER TABLE "Schedule" ADD COLUMN "teacherId" TEXT REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Schedule_teacherId_idx" ON "Schedule"("teacherId");

COMMIT;
