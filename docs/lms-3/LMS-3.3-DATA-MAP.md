# TQ Academy LMS 3.3 — Data Map & Migration Plan

- **Nguyên tắc:** 100% chỉ bổ sung (**additive-only**, `0 DROP`), giá trị mặc định an toàn, tương thích ngược hoàn toàn với dữ liệu LMS 3.0–3.2, mọi bảng mới trên PostgreSQL đều bật `ROW LEVEL SECURITY` và `REVOKE ALL` khỏi `anon` & `authenticated`.

## Wave 1 — Advanced Question Bank (`20261221210000_lms33_wave1_advanced_question_bank`)

### Cột bổ sung trên bảng hiện có
1. **`QuestionCategory`**
   - `courseId` (`TEXT`, FK → `Course.id`, `ON DELETE SET NULL`)
   - `parentId` (`TEXT`, self-FK → `QuestionCategory.id`, `ON DELETE SET NULL`)
   - Index: `QuestionCategory_courseId_idx`, `QuestionCategory_parentId_idx`
2. **`Question`**
   - `chapterId` (`TEXT`, FK → `Chapter.id`, `ON DELETE SET NULL`)
   - `topic` (`TEXT NOT NULL DEFAULT ''`)
   - `learningObjective` (`TEXT NOT NULL DEFAULT ''`)
   - `bloomLevel` (`TEXT NOT NULL DEFAULT 'UNDERSTAND'` — `REMEMBER | UNDERSTAND | APPLY | ANALYZE | EVALUATE | CREATE`)
   - `defaultPoints` (`DOUBLE PRECISION NOT NULL DEFAULT 1`)
   - `normalizedPromptHash` (`TEXT NOT NULL DEFAULT ''`)
   - `reviewedById` (`TEXT`), `reviewedAt` (`TIMESTAMP(3)`), `reviewNote` (`TEXT NOT NULL DEFAULT ''`)
   - Index: `Question_chapterId_status_idx`, `Question_bloomLevel_difficulty_idx`, `Question_normalizedPromptHash_idx`, `Question_createdById_status_idx`

### Bảng mới (có RLS + REVOKE ALL `anon`/`authenticated`)
1. **`QuestionVersion`** (`@@unique([questionId, version])`, `ON DELETE CASCADE` từ `Question`): lưu bản chụp bất biến nội dung, đáp án (`optionsJson`), phân loại, Bloom, điểm mặc định, trạng thái, `changeSummary`, `changedById` mỗi lần tạo/sửa/khôi phục.
2. **`QuestionAuditLog`** (`ON DELETE CASCADE` từ `Question`): lưu nhật ký toàn bộ thao tác `CREATE`, `UPDATE`, `SUBMIT_REVIEW`, `APPROVE`, `REJECT`, `PUBLISH`, `ARCHIVE`, `RESTORE`, `RESTORE_VERSION`, `IMPORT`.

### Tệp migration
- SQLite: `backend/prisma/migrations/20261221210000_lms33_wave1_advanced_question_bank/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221210000_lms33_wave1_advanced_question_bank.sql`

## Wave 2 — Exam Design Studio (`20261221213000_lms33_wave2_exam_design_studio`)

### Cột bổ sung trên bảng hiện có
1. **`Exam`:** `weight` (`DOUBLE PRECISION DEFAULT 1`), `publishedVersion` (`INTEGER DEFAULT 0`), `variantCount` (`INTEGER DEFAULT 1`), `matrixConfigJson` (`TEXT DEFAULT ''`), `frozenAt` (`TIMESTAMP(3)`).
2. **`ExamAttempt`:** `variantId` (`TEXT`, FK → `ExamVariant.id`, `ON DELETE SET NULL`), `variantCode` (`TEXT DEFAULT ''`), `extraMinutesApplied` (`INTEGER DEFAULT 0`), `examVersion` (`INTEGER DEFAULT 0`).

### Bảng mới (có RLS + REVOKE ALL `anon`/`authenticated`)
1. **`ExamVariant`** (`@@unique([examId, version, code])`): lưu bản chụp đóng băng nhiều mã đề (`snapshotJson`), thống kê phân bổ ma trận (`matrixSummaryJson`), `questionCount`, `totalPoints`, `isActive`.
2. **`ExamVersion`** (`@@unique([examId, version])`): lịch sử phiên bản đề thi bất biến khi công bố/đóng băng (`snapshotJson`, `matrixConfigJson`, `variantCount`, `totalPoints`, `changeSummary`, `publishedById`).
3. **`ExamAccommodation`** (`@@unique([examId, userId])`): cấu hình `extraMinutes` (0–240), `extraAttempts` (0–10), `reason` riêng theo từng học viên & đề thi.

### Tệp migration
- SQLite: `backend/prisma/migrations/20261221213000_lms33_wave2_exam_design_studio/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221213000_lms33_wave2_exam_design_studio.sql`

## Wave 3 — Professional Exam Room (`20261221220000_lms33_wave3_exam_room_resilience`)

### Cột bổ sung trên bảng hiện có
1. **`ExamAttempt`:**
   - `activeSessionId` (`TEXT NOT NULL DEFAULT ''`)
   - `sessionHeartbeatAt` (`TIMESTAMP(3)`)
   - `sessionClaimCount` (`INTEGER NOT NULL DEFAULT 1`)
   - `submitReason` (`TEXT NOT NULL DEFAULT ''` — `MANUAL | AUTO_EXPIRED`)

### Bảng mới (có RLS + REVOKE ALL `anon`/`authenticated`)
1. **`ExamAttemptEvent`** (`ON DELETE CASCADE` từ `ExamAttempt`): nhật ký sự kiện kỹ thuật khách quan (`ATTEMPT_STARTED`, `ATTEMPT_RESUMED`, `SESSION_CONFLICT`, `SESSION_TAKEN_OVER`, `OFFLINE_DETECTED`, `RECONNECTED`, `VISIBILITY_HIDDEN`, `VISIBILITY_VISIBLE`, `AUTO_SUBMIT_EXPIRED`, `MANUAL_SUBMIT`), kèm `sessionId`, `detailJson`, `createdAt`. Index: `ExamAttemptEvent_attemptId_createdAt_idx`, `ExamAttemptEvent_attemptId_eventType_idx`.

### Tệp migration
- SQLite: `backend/prisma/migrations/20261221220000_lms33_wave3_exam_room_resilience/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221220000_lms33_wave3_exam_room_resilience.sql`

## Wave 4 — Personalized Practice Center (`20261221223000_lms33_wave4_personalized_practice`)

### Bảng mới (100% tách biệt khỏi điểm thi chính thức, có RLS + REVOKE ALL `anon`/`authenticated`)
1. **`PracticeSession`:** phiên luyện tập cá nhân (`TOPIC_DRILL | WRONG_REVIEW | MOCK_EXAM`), lưu `configJson`, `snapshotJson`, `status` (`IN_PROGRESS | COMPLETED | ABANDONED`), `totalQuestions`, `answeredCount`, `correctCount`, `accuracyPercent` (`NULL` khi 0 câu tự chấm), `durationMinutes`.
2. **`PracticeAnswer`** (`@@unique([sessionId, questionId])`): câu trả lời từng câu trong phiên luyện tập (`selectedOptionIdsJson`, `textAnswer`, `isCorrect` với `NULL` cho tự luận/thực hành, `topic`, `chapterId`).
3. **`PracticeReminder`:** lịch nhắc ôn tập cá nhân (`topic`, `title`, `scheduledAt`, `frequency` `ONCE|DAILY|WEEKLY`, `targetQuestions`, `status` `ACTIVE|DONE|DISMISSED`, `note`, `completedAt`).

### Tệp migration
- SQLite: `backend/prisma/migrations/20261221223000_lms33_wave4_personalized_practice/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221223000_lms33_wave4_personalized_practice.sql`

## Wave 5 — Grading & Competency Analytics (`20261221230000_lms33_wave5_grading_competency_analytics`)

### Cột bổ sung trên bảng hiện có
1. **`Exam`:**
   - `rubricId` (`TEXT`, FK → `Rubric.id`, `ON DELETE SET NULL`, index `Exam_rubricId_idx`)
   - `assessmentStage` (`TEXT NOT NULL DEFAULT 'REGULAR'` — `PRE_TEST | POST_TEST | REGULAR`, index `Exam_courseId_assessmentStage_idx`)

### Bảng mới (có RLS + REVOKE ALL `anon`/`authenticated`)
1. **`ExamAppeal`:** yêu cầu phúc khảo cho `ExamAttempt` đã công bố (`attemptId`, `examId`, `userId`, `questionIdsJson`, `reason`, `status` `PENDING|IN_REVIEW|RESOLVED|REJECTED`, `previousScore`, `revisedScore`, `resolutionNote`, `resolvedById`, `resolvedAt`).
2. **`ExamAnswerRubricScore`** (`@@unique([attemptAnswerId, criterionId])`): điểm chấm tự luận/thực hành trong bài thi theo từng `RubricCriterion` (`points`, `comment`, `gradedById`).

### Tệp migration
- SQLite: `backend/prisma/migrations/20261221230000_lms33_wave5_grading_competency_analytics/migration.sql`
- PostgreSQL (idempotent): `backend/prisma/postgresql/20261221230000_lms33_wave5_grading_competency_analytics.sql`
