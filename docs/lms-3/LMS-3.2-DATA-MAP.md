# LMS 3.2 — DATA MAP (Wave 1: Smart Learning Room LR01–LR05)

Nhánh `feat/lms-3.2-advanced-learning`. Migration **chỉ cộng dồn, 0 DROP**, tương thích ngược 3.1: mọi cột mới có DEFAULT hoặc nullable.

## 1. Cột mới

| Bảng | Cột | Kiểu (SQLite / PostgreSQL) | Mặc định | Mục đích |
|---|---|---|---|---|
| Lesson | chaptersJson | TEXT | `'[]'` | Mốc nội dung theo thời gian video (LR01) |
| Lesson | subtitlesJson | TEXT | `'[]'` | Danh sách phụ đề .vtt |
| LessonProgress | watchedSeconds | INTEGER | 0 | Tổng giây xem duy nhất, chống cộng trùng nhiều tab |
| LessonProgress | watchedRangesJson | TEXT | `'[]'` | Đoạn đã xem `[[start,end],...]` |
| LessonProgress | playbackRate | REAL / DOUBLE PRECISION | 1 | Tốc độ phát đồng bộ thiết bị |
| LessonProgress | sessionRevision | INTEGER | 0 | Bộ đếm phiên bản đồng bộ đa thiết bị / mất mạng |
| LessonProgress | lastHeartbeatAt | DATETIME / TIMESTAMP(3) | NULL | Mốc cập nhật tiến độ gần nhất |
| LessonProgress | lastDeviceLabel | TEXT | `''` | Nhãn thiết bị cuối |

## 2. Bảng mới `LessonNote` (LR03)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| id | TEXT PK | uuid |
| userId | TEXT | FK User, ON DELETE CASCADE |
| courseId | TEXT | FK Course, ON DELETE CASCADE |
| lessonId | TEXT | FK Lesson, ON DELETE CASCADE |
| timestampSec | INTEGER NULL | mốc video |
| content | TEXT | nội dung ghi chú |
| isBookmark | BOOLEAN | mặc định false |
| tag | TEXT | mặc định `''` |
| createdAt / updatedAt | DATETIME / TIMESTAMP(3) | |

Index: `LessonNote_userId_lessonId_idx`, `LessonNote_userId_courseId_idx`, `LessonNote_lessonId_isBookmark_idx`.
Quan hệ ngược: `User.lessonNotes`, `Course.lessonNotes`, `Lesson.notes`.

## 3. Tệp
- Schema: `backend/prisma/schema.prisma`, `schema.postgresql.prisma` (chỉ khác datasource/binaryTargets).
- SQLite: `backend/prisma/migrations/20261221183000_lms32_wave1_smart_learning_room/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221183000_lms32_wave1_smart_learning_room.sql`
- Kiểm thử: `backend/scripts/lms32-wave1-migration.test.ts` (bản sao `dev.db` trong tmpdir).

## 4. Tác động dữ liệu hiện có
- Bản ghi Lesson/LessonProgress cũ giữ nguyên 100%, tự nhận giá trị mặc định. Không backfill.
- `LessonNote` bắt đầu rỗng. Ghi chú bị xóa theo khi xóa User/Course/Lesson (CASCADE); thu hồi mềm 3.1 (`Enrollment.accessStatus=REVOKED`) không xóa gì nên ghi chú và tiến độ được giữ.
- Chưa áp dụng lên Supabase staging/production.

## 5. Yêu cầu khi áp lên PostgreSQL
- Chạy file `.sql` PostgreSQL trước khi triển khai mã dùng cột mới.
- **Bật RLS cho `LessonNote`** (`ALTER TABLE "LessonNote" ENABLE ROW LEVEL SECURITY;`) giống các bảng hiện có; backend dùng role bỏ qua RLS, không tạo policy mở cho anon/authenticated.
- Chưa chạy được SQL PostgreSQL trên PG thật trong lần này (chỉ kiểm tĩnh + validate schema).

## 6. Rollback an toàn
- Ưu tiên rollback mã (cột mới có default nên mã 3.1 vẫn chạy bình thường); **không** DROP cột/bảng trên production.
- Chỉ khi bắt buộc và đã sao lưu: `DROP TABLE "LessonNote"` rồi bỏ cột — cần người dùng duyệt riêng, mất ghi chú/tiến độ xem chi tiết.
