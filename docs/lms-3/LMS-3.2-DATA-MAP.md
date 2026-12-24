# LMS 3.2 — DATA MAP (Wave 1: Smart Learning Room LR01–LR05 · Wave 2: Interactive Lesson Builder LB01–LB05)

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

---

# Wave 2 — Interactive Lesson Builder (LB01–LB05)

Migration `20261221190000_lms32_wave2_lesson_builder`. **Chỉ cộng dồn, 0 DROP**; mọi cột mới có DEFAULT hoặc nullable; hai schema (`schema.prisma`, `schema.postgresql.prisma`) đồng bộ phần model.

## W2.1 Cột mới trên `Lesson`

| Cột | Kiểu (SQLite / PostgreSQL) | Mặc định | Mục đích |
|---|---|---|---|
| draftBlocksJson | TEXT | `'[]'` | Mảng khối bản nháp đang soạn |
| publishedBlocksJson | TEXT | `'[]'` | Mảng khối đã xuất bản, học viên chỉ đọc cột này |
| currentVersion | INTEGER | 1 | Số phiên bản của bản nháp hiện tại |
| publishedVersion | INTEGER | 0 | Phiên bản đang xuất bản (0 = chưa xuất bản bằng Builder) |
| builderUpdatedAt | DATETIME / TIMESTAMP(3) NULL | NULL | Lần sửa Builder gần nhất |

Quan hệ mới: `Lesson.versions`, `Lesson.quickCheckAttempts`; ngược: `User.lessonVersionsCreated`, `User.lessonTemplatesCreated`, `User.quickCheckAttempts`, `Course.lessonTemplates`.

## W2.2 Bảng mới

**LessonVersion** (lịch sử phiên bản; `@@unique([lessonId, versionNo])`, `@@index([lessonId, createdAt])`)
`id`, `lessonId` (FK Lesson, CASCADE), `versionNo`, `title`, `summary?`, `blocksJson` (`'[]'`), `status` (`DRAFT|PUBLISHED|RESTORED`, mặc định `PUBLISHED`), `changeNote` (`''`), `createdById?` (FK User, SET NULL), `createdAt`.

**LessonTemplate** (mẫu bài giảng; `@@index([courseId, createdAt])`, `@@index([isSystem, category])`)
`id`, `courseId?` (FK Course, SET NULL; NULL = mẫu dùng chung), `title`, `description` (`''`), `category` (`GENERAL`), `blocksJson` (`'[]'`), `isSystem` (false), `createdById?` (FK User, SET NULL), `createdAt`, `updatedAt`.

**LessonQuickCheckAttempt** (câu hỏi nhanh trong bài; `@@unique([userId, lessonId, blockId, attemptNo])`, `@@index([userId, lessonId, blockId])`, `@@index([lessonId, blockId])`)
`id`, `lessonId` (FK, CASCADE), `blockId`, `userId` (FK, CASCADE), `attemptNo` (1), `answerJson` (`'{}'`), `isCorrect` (false), `score` (0), `maxScore` (1), `answeredAt`.

**Tách biệt hoàn toàn khỏi `ExamAttempt` / `AttemptAnswer` / `Gradebook`**: quick-check không có FK tới các bảng này, không tạo bản ghi điểm sổ điểm, không ảnh hưởng chứng chỉ, tính điểm khóa học hay thống kê bài thi. Kết quả chỉ phục vụ phản hồi tức thì và phân tích bài học.

## W2.3 JSON block spec (`draftBlocksJson` / `publishedBlocksJson` / `blocksJson`)

Mỗi phần tử: `{ "id": string (duy nhất trong bài, ổn định giữa các phiên bản), "type": <loại>, "order": number, "data": { ... } }`. Backend phải kiểm tra `type`, giới hạn kích thước và làm sạch HTML/URL.

| # | `type` | `data` |
|---|---|---|
| 1 | `TEXT` | `{ html }` (đã sanitize) |
| 2 | `VIDEO` | `{ url, provider?, startSec?, endSec?, caption? }` |
| 3 | `IMAGE` | `{ url, alt, caption? }` |
| 4 | `FILE` | `{ url, name, sizeBytes?, mime? }` |
| 5 | `CODE` | `{ language, code, caption? }` |
| 6 | `CALLOUT` | `{ tone: "INFO\|WARNING\|TIP\|DANGER", title?, html }` |
| 7 | `QUICK_CHECK` | `{ question, kind: "SINGLE\|MULTI\|TRUE_FALSE\|SHORT", options?: [{id,label}], correct: string[] \| string, explanation?, points (mặc định 1), maxAttempts? }` — `correct` không trả cho học viên trước khi trả lời |
| 8 | `ACCORDION` | `{ items: [{ title, html }] }` |
| 9 | `EMBED` | `{ url, provider, height? }` (chỉ domain trong allowlist) |
| 10 | `DIVIDER` | `{ style?: "LINE\|SPACE" }` |

Id khối `QUICK_CHECK` chính là `LessonQuickCheckAttempt.blockId`.

## W2.4 Luồng dữ liệu (cho BE)
- Soạn: ghi `draftBlocksJson`, cập nhật `builderUpdatedAt`.
- Xuất bản: copy draft → `publishedBlocksJson`, `publishedVersion = currentVersion`, tạo `LessonVersion(status=PUBLISHED, versionNo=currentVersion)` rồi tăng `currentVersion` (trong một transaction).
- Khôi phục: ghi `blocksJson` của phiên bản cũ vào bản nháp, tạo `LessonVersion(status=RESTORED)`.
- Học viên đọc: nếu `publishedVersion = 0` hoặc `publishedBlocksJson = '[]'` thì **dùng `Lesson.content` / `videoUrl` như cũ** (fallback 3.1).

## W2.5 Tệp
- SQLite: `backend/prisma/migrations/20261221190000_lms32_wave2_lesson_builder/migration.sql`
- PostgreSQL (idempotent, có RLS): `backend/prisma/postgresql/20261221190000_lms32_wave2_lesson_builder.sql`
- Kiểm thử: `backend/scripts/lms32-wave2-migration.test.ts`; harness `backend/scripts/lms3-harness.ts` tự áp Wave 2 lên bản sao tạm nếu thiếu `draftBlocksJson`.

## W2.6 Tác động dữ liệu hiện có & tương thích ngược
- `Lesson.content`, `Lesson.videoUrl`, `LessonProgress`, `AssignmentSubmission`, `ExamAttempt` không bị đổi; bài giảng cũ nhận default (`[]`, version 1/0). Không backfill.
- Ba bảng mới bắt đầu rỗng. Xóa Lesson cascade `LessonVersion` và `LessonQuickCheckAttempt`; xóa Course/User chỉ SET NULL cho `LessonTemplate`/`LessonVersion.createdById`; xóa User cascade quick-check của họ.
- Thu hồi mềm 3.1 không xóa gì nên lịch sử quick-check được giữ.
- Chưa áp lên Supabase staging/production.

## W2.7 PostgreSQL & bảo mật
- Chạy file `.sql` PostgreSQL trước khi triển khai mã dùng cột/bảng mới. File bật RLS cho `"LessonVersion"`, `"LessonTemplate"`, `"LessonQuickCheckAttempt"` và `REVOKE ALL ... FROM anon, authenticated` (chỉ khi role tồn tại, an toàn trên PG chuẩn lẫn Supabase). Không tạo policy mở.
- Chưa chạy trên PG thật (chỉ kiểm tĩnh + `prisma validate`).

## W2.8 Rollback
- Ưu tiên rollback mã: mã 3.1/Wave 1 vẫn chạy vì cột mới có default và bảng mới độc lập; bài giảng vẫn hiển thị bằng `content`/`videoUrl`.
- **Không** DROP trên production. Chỉ khi bắt buộc và đã sao lưu: `DROP TABLE` ba bảng mới rồi bỏ 5 cột — mất lịch sử phiên bản, mẫu và kết quả quick-check; cần người dùng duyệt riêng.



---

# Wave 3 — Live Teaching Cockpit (TC01–TC05)

Migration `20261221200000_lms32_wave3_teaching_cockpit`. **Chỉ cộng dồn, 0 DROP**; giữ nguyên `SessionAttendance`, `Schedule`, `Enrollment`, `Rubric`, `AssignmentSubmission`, `GradeHistory` và toàn bộ quy tắc Trung tâm xếp lớp. Hai schema SQLite/PostgreSQL đồng bộ 100%.

## W3.1 5 Bảng mới
- **`AttendanceAuditLog`** (`TC02`): lưu mọi thay đổi trạng thái (`PRESENT | LATE | EXCUSED | ABSENT`) và ghi chú điểm danh thủ công kèm người sửa & thời điểm. **Nguyên tắc trung thực:** không giả lập tự động điểm danh từ Google Meet; mọi cập nhật đều ghi rõ do giảng viên/học vụ thực hiện.
- **`LiveSessionNote`** (`TC01`, `TC05`, `@@unique([scheduleId, sessionDate])`): giáo án buổi dạy (`lessonPlanNotes`), ghi chú trực tiếp trong lớp (`teachingNotes`), ghi chú tổng kết (`summaryNotes`), danh sách chủ đề đã hoàn thành (`completedTopicIdsJson`), cờ chia sẻ đúng quyền cho học viên lớp (`sharedWithStudents`) và mốc lưu trữ (`archivedAt`).
- **`LiveSessionPoll`** (`TC03`): câu hỏi nhanh (`QUICK_QUESTION`), khảo sát (`POLL`), kiểm tra kiến thức trong buổi (`KNOWLEDGE_CHECK`), phản hồi (`FEEDBACK`), trạng thái `OPEN | CLOSED`.
- **`LiveSessionPollResponse`** (`TC03`, `@@unique([pollId, userId])`): câu trả lời của từng học viên đang hoạt động trong đúng lớp đó; xóa poll tự động `CASCADE`.
- **`RubricCommentBank`** (`TC04`): kho nhận xét mẫu tái sử dụng theo khóa học hoặc dùng chung (`courseId = NULL`), gắn nhãn `tag` và đếm tần suất sử dụng `usageCount`, tích hợp trực tiếp với `GradingWorkspace` & thư viện `Rubric` 3.0.

## W3.2 PostgreSQL, RLS & Rollback
- Tệp SQL: `backend/prisma/postgresql/20261221200000_lms32_wave3_teaching_cockpit.sql` (idempotent, 0 DROP, bật `ENABLE ROW LEVEL SECURITY` và `REVOKE ALL ... FROM anon, authenticated` cho cả 5 bảng mới).
- Đã kiểm chứng trên PostgreSQL thật (`PGlite` chạy lặp 2 lần cả Wave 1 + 2 + 3 + chặn `anon`/`authenticated` `42501` trên đủ 9 bảng mới) và SQLite (`lms32-wave3-migration.test.ts`).
- Rollback an toàn: ưu tiên rollback mã; bảng mới độc lập, không đụng dữ liệu điểm danh hay sổ điểm cũ.
