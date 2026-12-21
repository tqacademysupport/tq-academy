# TQ Academy LMS 3.0 — Data Map & Additive Schema Plan

> Cơ sở đối soát: 85 model hiện có trong `backend/prisma/schema.prisma` và `backend/prisma/schema.postgresql.prisma` (chi tiết kiểm toán của nhóm Data tại `tq-3.0-phase2-data-spec.md`).

## 1. Nguyên tắc dữ liệu 3.0
- **Chỉ cộng dồn (Additive-only):** 0 `DROP TABLE`, 0 `DROP COLUMN`, 0 sửa kiểu phá vỡ 85 model hiện hành.
- **Đồng bộ 2 schema:** Mọi thay đổi bắt buộc áp dụng song song trên `schema.prisma` (SQLite test/local) và `schema.postgresql.prisma` + SQL idempotent `prisma/postgresql/<timestamp>_<name>.sql` (PostgreSQL Supabase).
- **Chốt thiết kế từ kiểm toán Data:** Không thêm cột boolean `Question.isArchived` trùng với `Question.status`; dùng `status = 'ARCHIVED'` + `archivedAt DateTime?`.

## 2. Các bảng & trường cộng dồn trong đợt migration thống nhất (`20261221040000_lms3_rubric_assessment_ai`)

### G5 — Rubric & Lịch sử sửa điểm
- **Bảng mới `Rubric`**: `id`, `courseId?` (FK `Course`, `SetNull`), `title`, `description`, `maxPoints` (Float, default 10), `isArchived` (Boolean, default false), `createdById?` (FK `User`, `SetNull`), `createdAt`, `updatedAt`.
- **Bảng mới `RubricCriterion`**: `id`, `rubricId` (FK `Rubric`, `Cascade`), `title`, `description`, `maxPoints` (Float), `weight` (Float, default 1), `orderNo` (Int), `levels` (String JSON `[{label,points,desc}]`), `@@unique([rubricId, orderNo])`.
- **Bảng mới `SubmissionRubricScore`**: `id`, `submissionId` (FK `AssignmentSubmission`, `Cascade`), `criterionId` (FK `RubricCriterion`, `Restrict`), `points` (Float), `comment` (String), `gradedById?`, `createdAt`, `updatedAt`, `@@unique([submissionId, criterionId])`.
- **Bảng mới `GradeHistory`**: `id`, `submissionId` (FK `AssignmentSubmission`, `Cascade`), `previousScore?`, `newScore?`, `maxScore?`, `previousStatus`, `newStatus`, `reason`, `changedById?` (FK `User`, `SetNull`), `changedByName`, `createdAt`.
- **Mở rộng `ClassAssignment`**: `rubricId String?` (FK `Rubric`, `SetNull`), `maxScore Float @default(10)`, `weight Float @default(1)`, `maxAttempts Int @default(1)`, `submissionType String @default("ANY")`, `status String @default("PUBLISHED")` (`DRAFT | PUBLISHED | CLOSED`).
- **Mở rộng `AssignmentSubmission`**: `version Int @default(1)`, `submissionHistory String @default("[]")` (JSON lịch sử các lần nộp lại trước khi chấm), `isDraftGrade Boolean @default(false)` (bổ trợ phân biệt điểm nháp và điểm công bố cùng `status`).

### G6 & G7 — Assessment Center & Phòng thi
- **Mở rộng `Question`**: `courseId String?` (FK `Course`, `SetNull`), `tags String @default("[]")`, `answerKey String @default("")` (cho `SHORT_ANSWER` / `FILL_BLANK`), `rubricGuide String @default("")` (cho `ESSAY` / `PRACTICAL`), `archivedAt DateTime?`, `createdById String?`, `source String @default("MANUAL")` (`MANUAL | AI_DRAFT`). (Giữ nguyên `questionType`: `SINGLE_CHOICE`, `MULTI_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `ESSAY`, `PRACTICAL` và `difficulty`: `EASY | MEDIUM | HARD`).
- **Mở rộng `Exam`**: `purpose String @default("PRACTICE")` (`PLACEMENT | PRACTICE | MIDTERM | FINAL`), `scheduleId String?` (FK `Schedule`, `SetNull` — giới hạn đề theo lớp nếu có), `shuffleQuestions Boolean @default(false)`, `shuffleOptions Boolean @default(false)`, `showExplanation String @default("AFTER_SUBMIT")` (`NEVER | AFTER_SUBMIT | AFTER_RELEASE`), `releasePolicy String @default("IMMEDIATE")` (`IMMEDIATE | MANUAL`), `drawRule String @default("")` (JSON cấu hình rút ngẫu nhiên theo chủ đề/độ khó), `snapshotJson String @default("")` (đóng băng phiên bản câu hỏi khi công bố/có lượt thi).
- **Mở rộng `ExamAttempt`**: `questionOrder String @default("[]")` (JSON thứ tự câu cố định của lượt thi), `optionOrders String @default("{}")` (JSON thứ tự đáp án theo câu), `flaggedQuestionIds String @default("[]")`, `revision Int @default(0)` (kiểm soát phiên bản khi autosave/reconnect), `gradingStatus String @default("AUTO_GRADED")` (`AUTO_GRADED | PENDING_MANUAL | GRADED | RELEASED`), `clientEvents String @default("[]")` (nhật ký rời tab/mất mạng minh bạch, không tự trừ điểm).
- **Mở rộng `AttemptAnswer`**: `selectedOptionIds String @default("[]")` (hỗ trợ `MULTI_CHOICE`), `textAnswer String @default("")` (hỗ trợ `SHORT_ANSWER` / `ESSAY`), `manualScore Float?`, `manualFeedback String @default("")`, `gradedById String?`, `gradedAt DateTime?`.

### G8 — Điều kiện hoàn thành khóa học
- **Mở rộng `Course`**: `completionRule String @default("")` (JSON điều kiện hoàn thành khóa: `{ minLessonPercent?, minAttendancePercent?, minAverageScore?, requiredExamIds? }` — rỗng nghĩa là dùng quy tắc hiện hành 100% bài học đã chốt ở Step 8 hoặc báo chưa cấu hình khi yêu cầu đặc thù).

### G9 — Index phục vụ Learning Analytics & Gradebook
- `AssignmentSubmission`: `@@index([scheduleId, status])`, `@@index([userId, status])`
- `SessionAttendance`: `@@index([userId, status])`
- `ExamAttempt`: `@@index([examId, status])`, `@@index([userId, status])`
- `LessonProgress`: `@@index([enrollmentId, status])`

### G10 — AI Copilot Audit & Quota
- **Bảng mới `AiUsageLog`**: `id`, `actorId` (FK `User`, `Cascade`), `role`, `feature` (`STUDENT_TUTOR | TEACHER_QUESTIONS | TEACHER_RUBRIC | TEACHER_LESSON`), `courseId?`, `model`, `tokensIn Int @default(0)`, `tokensOut Int @default(0)`, `status` (`SUCCESS | BLOCKED | QUOTA_EXCEEDED | ERROR`), `errorCode String @default("")`, `createdAt`.
- Khóa cấu hình trong `Setting` (chỉ Admin đọc/sửa, không lộ qua `/api/settings`): `ai_enabled`, `ai_student_tutor_enabled`, `ai_teacher_assistant_enabled`, `ai_daily_limit_student`, `ai_daily_limit_teacher`.

## 3. LMS 3.1 — Soft Revocation (`20261221153000_lms31_enrollment_soft_revoke`)

**Vấn đề:** `revokeUserCourseAccess` (Học viên → Khách) đang `deleteMany` trên `Enrollment`/`ClassEnrollment`. `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest` đều `onDelete: Cascade` về `Enrollment` nên xóa cứng làm mất lịch sử tiến độ/phản hồi lịch, và `CourseOrderItem.enrollmentId` bị `SetNull`.

**Thay đổi (chỉ cộng dồn, 0 DROP, không đổi cột/quan hệ cũ)** — trên `Enrollment`, cả `schema.prisma` và `schema.postgresql.prisma` (khớp 100%):
- `accessStatus String @default("ACTIVE")` — `ACTIVE | REVOKED`.
- `revokedAt DateTime?`.
- `revokedReason String @default("")`.
- Index: `@@index([userId, accessStatus])`, `@@index([courseId, accessStatus])`.

**Tác động dữ liệu hiện có:** mọi `Enrollment` cũ tự có `accessStatus = 'ACTIVE'`, `revokedAt = NULL`, `revokedReason = ''`. Không xóa/đổi bản ghi nào. SQLite: 3 `ALTER TABLE ADD COLUMN` + 2 `CREATE INDEX IF NOT EXISTS` (ALTER chỉ chạy một lần). PostgreSQL: `ADD COLUMN IF NOT EXISTS` + `CREATE INDEX IF NOT EXISTS` (chạy lại được) tại `prisma/postgresql/20261221153000_lms31_enrollment_soft_revoke.sql`; chưa chạy trên Supabase.

**Hợp đồng cho Backend (Wave 2):** thu hồi = cập nhật `Enrollment.accessStatus='REVOKED'` (+ `revokedAt`, `revokedReason`) và `ClassEnrollment.status='REVOKED'`, không `deleteMany`. Mọi truy vấn quyền học/danh sách "đang học" phải lọc `accessStatus = 'ACTIVE'`. Cấp lại quyền: đặt về `ACTIVE`, xóa `revokedAt`/`revokedReason` (giữ nguyên tiến độ cũ). Ràng buộc `@@unique([courseId, userId])` giữ nguyên nên mua/cấp lại khóa đã thu hồi phải tái kích hoạt bản ghi cũ, không tạo mới.

**Kiểm thử:** `npx tsx scripts/lms31-soft-revoke-migration.test.ts` (trên bản sao dev.db trong `os.tmpdir()`).
