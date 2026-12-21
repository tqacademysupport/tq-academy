# TQ Academy LMS 3.3 — Đặc tả API (API Contract)

Tất cả endpoint đều dùng cookie SSO `tq_session` (kèm hỗ trợ Bearer khi có), phân quyền nghiêm ngặt theo vai trò (`ADMIN`, `INSTRUCTOR`, `HOC_VIEN`) và phạm vi sở hữu khóa học/lớp học phần.

## Wave 1 — Advanced Question Bank

| Method | Path | Quyền | Mô tả & Hợp đồng chính |
|---|---|---|---|
| `GET` | `/api/admin/question-bank/taxonomy?courseId=...` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Trả `{ courses, chapters, categories, topics, tags, bloomCounts, statusCounts, authors }` phục vụ cây danh mục & bộ lọc. |
| `POST` | `/api/admin/question-categories` | `ADMIN`, `INSTRUCTOR` | Tạo chủ đề mới (hỗ trợ `courseId`, `parentId`, `description`). |
| `DELETE` | `/api/admin/question-categories/:id` | `ADMIN` / staff (khi hợp lệ) | Xóa chủ đề an toàn (`ON DELETE SET NULL`). |
| `GET` | `/api/admin/question-bank` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Lọc theo `courseId`, `chapterId`, `categoryId`, `topic`, `learningObjective`, `bloomLevel`, `difficulty`, `questionType`, `status`, `tag`, `authorId`, `q`, `sort`, `page`, `limit`. Trả kèm `stats` thật (`usageCount`, `attemptCount`, `correctCount`, `wrongCount`, `correctRate`, `errorRate`, `optionDistribution`). |
| `POST` | `/api/admin/question-bank` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Tạo câu hỏi đủ 6 dạng kèm `chapterId`, `topic`, `learningObjective`, `bloomLevel`, `defaultPoints`, `tags`, tự tính `normalizedPromptHash`, ghi `QuestionVersion` v1 & `QuestionAuditLog` (`CREATE`). |
| `PUT` | `/api/admin/question-bank/:id` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Cập nhật câu hỏi, tăng `version`, ghi `QuestionVersion` vN & `QuestionAuditLog` (`UPDATE`). Không làm lệch `Exam.snapshotJson` của đề đã công bố. |
| `PATCH` | `/api/admin/question-bank/:id/workflow` | `ADMIN`, `INSTRUCTOR` (theo phạm vi; `APPROVE` chỉ Admin/GV khóa) | Chuyển trạng thái theo quy trình `SUBMIT_REVIEW`, `APPROVE`, `REJECT`, `PUBLISH`, `ARCHIVE`, `RESTORE`; chặn chuyển không hợp lệ (`400`) và ghi `QuestionAuditLog`. |
| `GET` | `/api/admin/question-bank/:id/versions` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Trả `{ question, versions, auditLogs, stats }`. |
| `POST` | `/api/admin/question-bank/:id/versions/:version/restore` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Khôi phục nội dung & lựa chọn từ phiên bản `version`, tạo phiên bản mới `vN+1` và ghi `QuestionAuditLog` (`RESTORE_VERSION`). |
| `POST` | `/api/admin/question-bank/duplicates/check` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Chế độ nháp (`{ prompt, courseId, excludeQuestionId }`) trả `{ matches }`; chế độ quét ngân hàng (`{ mode: 'SCAN', courseId }`) trả `{ scannedCount, pairs }` giảm dần theo độ tương đồng (không tự xóa). |
| `GET` | `/api/admin/question-bank/import/template?format=csv\|xlsx` | `ADMIN`, `INSTRUCTOR` | Tải tệp mẫu `.csv` (UTF-8 BOM) hoặc `.xlsx` (OOXML ZIP) gồm đủ 6 dạng câu hỏi. |
| `POST` | `/api/admin/question-bank/import/preview` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Kiểm tra từng dòng từ `.csv`/`.xlsx`/`json` (lỗi định dạng, thiếu đáp án, trùng với DB/nội bộ tệp) mà **không ghi DB**. |
| `POST` | `/api/admin/question-bank/import/commit` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Nhập các dòng hợp lệ với tùy chọn `skipDuplicates` & `initialStatus`, ghi `QuestionVersion` v1 & `QuestionAuditLog` (`IMPORT`). |
