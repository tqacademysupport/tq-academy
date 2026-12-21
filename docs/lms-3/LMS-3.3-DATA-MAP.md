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
