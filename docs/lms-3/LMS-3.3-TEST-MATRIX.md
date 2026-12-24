# TQ Academy LMS 3.3 — Ma trận Kiểm thử (Test Matrix)

## Gate W1 — Advanced Question Bank

| Mã | Tiêu chí kiểm thử | Phạm vi kiểm tra | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|---|
| `W1-DATA-01` | Đồng bộ `schema.prisma` ↔ `schema.postgresql.prisma`, migration additive-only (0 `DROP`) | SQLite + PostgreSQL | **PASS** | `prisma validate` 2/2 đạt, `20261221210000_lms33_wave1_advanced_question_bank` |
| `W1-DATA-02` | Migration PostgreSQL idempotent (chạy 2 lần) + bật RLS + `REVOKE ALL` `anon`/`authenticated` | PGlite PostgreSQL | **PASS** | `rowsecurity = true` cho `QuestionVersion` & `QuestionAuditLog`, `anon`/`authenticated` bị `permission denied` |
| `W1-API-01` | Tạo 6 dạng câu hỏi + chapter/topic/LO/Bloom/tags, ghi `QuestionVersion` v1 & `QuestionAuditLog` | Backend integration | **PASS** | `npm run test:lms33:w1` (`exit 0`) |
| `W1-API-02` | Quy trình `DRAFT → IN_REVIEW → REJECT → IN_REVIEW → APPROVE → PUBLISH → ARCHIVE → RESTORE` + chặn chuyển sai `400/403` | Backend integration | **PASS** | `npm run test:lms33:w1` (`exit 0`) |
| `W1-API-03` | Quản lý phiên bản: sửa v2 → khôi phục v1 → tạo v3, bảo toàn snapshot đề đã công bố | Backend integration | **PASS** | `npm run test:lms33:w1` (`exit 0`) |
| `W1-API-04` | Lọc/tìm kiếm nâng cao + thống kê `usageCount`, `attemptCount`, `correctRate`, `optionDistribution` thật (`null` khi 0 lượt) | Backend integration | **PASS** | `npm run test:lms33:w1` (`exit 0`) |
| `W1-API-05` | Phát hiện câu trùng (nháp + quét ngân hàng) không tự xóa; nhập hàng loạt `.csv` & `.xlsx` (template, preview, commit) | Backend integration | **PASS** | `npm run test:lms33:w1` (`exit 0`) |
| `W1-API-06` | Phân quyền RBAC: học viên `403`, giảng viên khóa khác `403`, chưa đăng nhập `401` | Backend integration + Browser | **PASS** | `npm run test:lms33:w1` + kiểm tra trực tiếp HTTP |
| `W1-REG-01` | Hồi quy toàn bộ bộ test LMS 3.0–3.2 (`g5`, `g6g7`, `g8g9`, `g10`, `g11`, `lms31:guest`, `lms31:e2e`, `lms32:w1/w2/w3`) | 10 bộ hồi quy Backend | **PASS** | 11/11 bộ test Backend thoát `exit 0` |
| `W1-UI-01` | Giữ nguyên 100% 4 màn hình `e3fb217`, 0 chữ `progress_activity`, build Frontend 51/51 trang | Frontend `tsc` + `next build` | **PASS** | `E3FB217_4_SCREENS_UNTOUCHED=OK`, `next build` `exit 0` |
| `W1-UI-02` | E2E trình duyệt thật: Explorer + Phân tích câu hỏi SVG + Tạo/Duyệt/Công bố/Phiên bản/Khôi phục + Nhập CSV + Trùng lặp + Light/Dark + Desktop/Tablet/Mobile 0 tràn ngang | Chrome CDP thật | **PASS** | `LMS33_GATE_W1_BROWSER_PASS` (0 pageErrors, 0 failedApis, 0 overflow, 6 ảnh kiểm tra thị giác đạt) |

## Gate W2 — Exam Design Studio

| Mã | Tiêu chí kiểm thử | Phạm vi kiểm tra | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|---|
| `W2-DATA-01` | Đồng bộ `schema.prisma` ↔ `schema.postgresql.prisma`, migration additive-only (`20261221213000`, 0 `DROP`), PGlite idempotent 2 lần + RLS chặn `anon`/`authenticated` cho 3 bảng mới | SQLite + PGlite PostgreSQL | **PASS** | `migrate diff` 0 sai lệch, `rowsecurity = true` 3/3 bảng, `permission denied` `anon`/`authenticated` |
| `W2-API-01` | Validate ma trận & sinh 3 mã đề rời nhau (`allowOverlap=false`, ghép luồng Kuhn): đủ số câu, đúng tổng điểm, 0 trùng câu trong mỗi mã & giữa 3 mã đề, đúng phân bổ độ khó/Bloom/chủ đề/LO | Backend integration | **PASS** | `npm run test:lms33:w2` (13/13 PASS, `exit 0`) |
| `W2-API-02` | Chế độ cho phép trùng giữa các mã + xáo trộn câu hỏi & đáp án; xem trước `?variantId=...` không lộ `isCorrect`/`answerKey`/`explanation`/`rubricGuide` | Backend integration | **PASS** | `npm run test:lms33:w2` (`exit 0`) |
| `W2-API-03` | Đóng băng đề (`publishedVersion+1`, `frozenAt`, `ExamVersion` bất biến), chặn sửa/sinh lại `409 EXAM_FROZEN`; trọng số `weight`, lịch mở/đóng `availableFrom`/`availableUntil` | Backend integration | **PASS** | `npm run test:lms33:w2` (`exit 0`) |
| `W2-API-04` | `ExamAccommodation` (+20 phút, +1 lượt) áp thực tế vào `expiresAt`, lượt tối đa, cấp mã đề xoay vòng, chấm điểm từ snapshot mã đề; RBAC học viên/GV khóa khác `403` | Backend integration | **PASS** | `npm run test:lms33:w2` (`exit 0`) |
| `W2-REG-01` | Hồi quy toàn bộ 11 bộ test LMS 3.0–3.2 & Wave 1 (`w1`, `g5..g11`, `lms31`, `lms32:w1..w3`) + giữ nguyên 4 màn `e3fb217` & `QuestionBankTab` | 12 bộ Backend + FE build | **PASS** | 12/12 bộ test `exit 0`, `PROTECTED_SCREENS_UNTOUCHED=OK`, `next build` 51/51 |
| `W2-UI-01` | E2E Chrome thật: mở Studio → Validate ma trận → Sinh 3 mã đề → Xem trước không lộ đáp án → Bổ sung +15p/+1 lượt → Đóng băng v1 → Light/Dark & Tablet/Mobile 0 tràn ngang | Chrome CDP thật | **PASS** | `LMS33_GATE_W2_BROWSER_PASS` (0 pageErrors, 0 failedApis, 0 overflow, 6 ảnh kiểm tra thị giác đạt) |

## Gate W3 — Professional Exam Room

| Mã | Tiêu chí kiểm thử | Phạm vi kiểm tra | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|---|
| `W3-DATA-01` | Đồng bộ `schema.prisma` ↔ `schema.postgresql.prisma`, migration additive-only (`20261221220000`, 0 `DROP`), PostgreSQL idempotent & RLS + `REVOKE ALL` `anon`/`authenticated` cho `ExamAttemptEvent` | SQLite + PostgreSQL | **PASS** | `prisma validate` 2/2 đạt, SQL migration `20261221220000_lms33_wave3_exam_room_resilience.sql` idempotent + RLS |
| `W3-API-01` | Khởi tạo, autosave, tải lại/khôi phục phiên giữ nguyên đáp án & cờ, không lộ đáp án trước công bố | Backend integration | **PASS** | `npm run test:lms33:w3` (`exit 0`) |
| `W3-API-02` | Đa phiên/nhiều tab: phát hiện `sessionConflict`, `claim-session` tăng `sessionClaimCount`, chặn Tab cũ `409 SESSION_SUPERSEDED` không ghi đè đáp án & `heartbeat` báo `sessionSuperseded` | Backend integration | **PASS** | `npm run test:lms33:w3` (`exit 0`) |
| `W3-API-03` | Nộp bài đồng thời 5 request (`submissionKey`): 0 lỗi 5xx, đúng 1 lần chốt, các lần sau `duplicate: true`, bảo toàn điểm 10/10, không lộ đề trước công bố | Backend integration | **PASS** | `npm run test:lms33:w3` (`exit 0`) |
| `W3-API-04` | Hết giờ máy chủ: `heartbeat` tự động chốt `AUTO_EXPIRED`, bảo toàn đáp án đã lưu, ghi `AUTO_SUBMIT_EXPIRED` | Backend integration | **PASS** | `npm run test:lms33:w3` (`exit 0`) |
| `W3-API-05` | Ghi sự kiện kỹ thuật khách quan (`OFFLINE`/`RECONNECTED`/`VISIBILITY`) + từ chối loại sai; Giảng viên/Admin đọc `/events` kèm `note` không cáo buộc gian lận; Học viên/GV khóa khác `403` | Backend integration | **PASS** | `npm run test:lms33:w3` (`exit 0`) |
| `W3-REG-01` | Hồi quy toàn bộ 12 bộ test LMS 3.0–3.2 & Wave 1–2 (`w2`, `w1`, `g5..g11`, `lms31`, `lms32:w1..w3`) | 13 bộ Backend | **PASS** | 13/13 bộ test `exit 0` |
| `W3-UI-01` | Giữ nguyên 100% bố cục `ExamRoomView.tsx` (`e3fb217`), 0 `progress_activity`, 0 chạm các màn hình bảo vệ, `tsc --noEmit` & `next build` 51/51 trang | Frontend `tsc` + `next build` | **PASS** | `tsc` 0 lỗi, `next build` 51/51 `exit 0` |

## Gate W4 — Personalized Practice Center

| Mã | Tiêu chí kiểm thử | Phạm vi kiểm tra | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|---|
| `W4-DATA-01` | Đồng bộ `schema.prisma` ↔ `schema.postgresql.prisma`, migration additive-only (`20261221223000`, 0 `DROP`), SQLite & PGlite idempotent 2 lần + RLS chặn `anon`/`authenticated` 6/6 trên 3 bảng mới | SQLite + PGlite PostgreSQL | **PASS** | `prisma validate` 2/2 đạt, `rowsecurity = true` 3/3 bảng, 0 chạm bảng điểm thi |
| `W4-API-01` | Trạng thái rỗng (`overallAccuracyPercent: null`, `NOT_STARTED`, 0 dữ liệu giả), `TOPIC_DRILL` chấm ngay + cập nhật `topicMastery`, `recommendations`, `wrongQuestions` | Backend integration | **PASS** | `npm run test:lms33:w4` (`exit 0`) |
| `W4-API-02` | `WRONG_REVIEW` rút đúng câu sai (từ cả luyện tập & đề thi đã `released`); trả lời đúng tự động rời khỏi nhóm câu sai & tăng mastery | Backend integration | **PASS** | `npm run test:lms33:w4` (`exit 0`) |
| `W4-API-03` | `MOCK_EXAM` tuyệt đối ẩn đáp án/giải thích & `correctCount`/`accuracyPercent: null` khi đang làm; nộp lặp idempotent (`duplicate: true`) | Backend integration | **PASS** | `npm run test:lms33:w4` (`exit 0`) |
| `W4-API-04` | Tách biệt 100% điểm thi chính thức (`ExamAttempt`, `AttemptAnswer`, `AssignmentSubmission`, `GradeHistory`, gradebook không đổi) | Backend integration | **PASS** | `npm run test:lms33:w4` (`exit 0`) |
| `W4-API-05` | Nhắc lịch CRUD + RBAC chặn người khác (`403`) + Soft-Revocation/GUEST chặn toàn bộ `/api/practice/*` (`403`) nhưng bảo toàn dữ liệu khi cấp lại | Backend integration | **PASS** | `npm run test:lms33:w4` (`exit 0`) |
| `W4-REG-01` | Hồi quy toàn bộ 13 bộ test LMS 3.0–3.2 & Wave 1–3 (`w3`, `w2`, `w1`, `g5..g11`, `lms31`, `lms32:w1..w3`) | 14 bộ Backend | **PASS** | 14/14 bộ test `exit 0` |
| `W4-UI-01` | Trang `/dashboard/practice` + điều hướng mới, giữ nguyên 100% 4 màn `e3fb217` & Wave 1–3, 0 `progress_activity`, `tsc` & `next build` 52/52 trang | Frontend `tsc` + `next build` | **PASS** | `tsc` 0 lỗi, `next build` 52/52 `exit 0` (`/dashboard/practice` 22.3 kB) |

## Gate W5 — Grading & Competency Analytics

| Mã | Tiêu chí kiểm thử | Phạm vi kiểm tra | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|---|
| `W5-DATA-01` | Đồng bộ `schema.prisma` ↔ `schema.postgresql.prisma`, migration additive-only (`20261221230000`, 0 `DROP`), SQLite & PGlite idempotent 2 lần + RLS chặn `anon`/`authenticated` trên `ExamAppeal` & `ExamAnswerRubricScore` | SQLite + PGlite PostgreSQL | **PASS** | `prisma validate` 2/2 đạt, `rowsecurity = true` 2/2 bảng, cập nhật `lms31-pg-rls-verify.ts` phủ đủ 5 migration LMS 3.3 |
| `W5-API-01` | Gắn Rubric & `assessmentStage` (`PRE_TEST`/`POST_TEST`), chấm tự luận theo tiêu chí Rubric (chặn vượt `maxPoints` `400`), lưu `ExamAnswerRubricScore`, cập nhật tổng điểm & ghi `AssessmentAuditLog` | Backend integration | **PASS** | `npm run test:lms33:w5` (`exit 0`) |
| `W5-API-02` | Phúc khảo & Hàng chờ chấm hợp nhất: chặn phúc khảo khi chưa công bố (`400`), chống gửi trùng (`409`), xử lý `RESOLVED` điều chỉnh điểm + `AssessmentAuditLog` `REGRADE` | Backend integration | **PASS** | `npm run test:lms33:w5` (`exit 0`) |
| `W5-API-03` | Phổ điểm 7 khoảng & Item Analysis ($p$, $D$, phân bố phương án nhiễu): `null` khi `n = 0`, bật `smallSampleWarning` khi `n < 15` | Backend integration | **PASS** | `npm run test:lms33:w5` (`exit 0`) |
| `W5-API-04` | Hồ sơ năng lực, So sánh Trước/Sau (`deltaPercent`, `improvedCount`, `smallSampleWarning` khi `< 10`), Danh sách cần hỗ trợ (`atRiskStudents`), `/api/my/competency` cô lập & `403` khi thu hồi mềm | Backend integration | **PASS** | `npm run test:lms33:w5` (`exit 0`) |
| `W5-API-05` | Xuất báo cáo `.csv` (UTF-8 BOM + chống formula injection) & `.xlsx` (OOXML ZIP đọc lại đúng dữ liệu); RBAC `403` học viên / GV khóa khác | Backend integration | **PASS** | `npm run test:lms33:w5` (`exit 0`) |
| `W5-REG-01` | Hồi quy toàn bộ 14 bộ test LMS 3.0–3.2 & Wave 1–4 (`w4..w1`, `g5..g11`, `lms31`, `lms32:w1..w3`) + cập nhật CI lên 37 suites | 15 bộ Backend | **PASS** | 15/15 bộ test `exit 0` |
| `W5-UI-01` | Trang `/dashboard/competency` (Staff + Student) + điều hướng mới, giữ nguyên 100% 4 màn `e3fb217` & Wave 1–4, 0 `progress_activity`, `tsc` & `next build` 53/53 trang | Frontend `tsc` + `next build` | **PASS** | `tsc` 0 lỗi, `next build` 53/53 `exit 0` |
