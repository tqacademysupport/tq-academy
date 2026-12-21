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

## Wave 2 — Exam Design Studio

| Method | Path | Quyền | Mô tả & Hợp đồng chính |
|---|---|---|---|
| `GET` | `/api/admin/exams/:id/studio` | `ADMIN`, `INSTRUCTOR` (đúng phạm vi) | Trả `{ exam, matrixConfig, variants, versions, accommodations, enrolledStudents }` (không lộ đáp án trong summary). |
| `POST` | `/api/admin/exams/:id/matrix/validate` | `ADMIN`, `INSTRUCTOR` | Kiểm tra khả thi ma trận bằng ghép luồng (Kuhn) không ghi DB; trả `{ feasible, totalQuestions, totalPoints, variantCount, ruleReports }`. |
| `POST` | `/api/admin/exams/:id/variants/generate` | `ADMIN`, `INSTRUCTOR` | Sinh nhiều mã đề (`MA-01`, `MA-02`...) đúng ma trận, đúng tổng điểm, 0 trùng câu trong mỗi mã (và 0 trùng giữa các mã khi `allowOverlapBetweenVariants=false`), xáo câu & đáp án theo cấu hình; chặn `409 EXAM_FROZEN` nếu đã đóng băng. |
| `GET` | `/api/admin/exams/:id/preview?variantId=...` | `ADMIN`, `INSTRUCTOR` | Xem trước đề gốc hoặc mã đề cụ thể dạng an toàn cho học viên (**không chứa `isCorrect`, `answerKey`, `explanation`, `rubricGuide`**). |
| `PATCH` | `/api/admin/exams/:id/status` | `ADMIN`, `INSTRUCTOR` | Khi chuyển `PUBLISHED`: tăng `publishedVersion`, đặt `frozenAt`, đóng băng `ExamVersion` bất biến & mã đề đang bật. |
| `GET` | `/api/admin/exams/:id/versions` | `ADMIN`, `INSTRUCTOR` | Lịch sử các phiên bản đề đã đóng băng. |
| `GET/PUT/DELETE` | `/api/admin/exams/:id/accommodations[/:userId]` | `ADMIN`, `INSTRUCTOR` | Quản lý thời gian bổ sung (`0..240` phút) & lượt bổ sung (`0..10` lượt) theo học viên; tự động áp dụng khi học viên bắt đầu thi (`POST /api/exams/:id/attempts` / `/start`). |

## Wave 3 — Professional Exam Room

| Method | Path | Quyền | Mô tả & Hợp đồng chính |
|---|---|---|---|
| `POST` | `/api/exams/:id/attempts` (alias `/start`) | `HOC_VIEN` (ACTIVE) | Mở rộng nhận `{ sessionId?, takeOver? }`: phát hiện đa phiên `sessionConflict` khi tab khác heartbeat trong 45 giây, hỗ trợ tiếp quản phiên, ghi `ATTEMPT_STARTED`/`ATTEMPT_RESUMED`/`SESSION_CONFLICT`/`SESSION_TAKEN_OVER`. |
| `POST` | `/api/exam-attempts/:id/claim-session` | Chủ lượt thi (ACTIVE) | Tiếp quản phiên `{ sessionId }`, tăng `sessionClaimCount`, ghi `SESSION_TAKEN_OVER`, trả `attempt` mới nhất & đồng hồ server; nếu quá hạn tự chốt `409 ATTEMPT_EXPIRED`. |
| `POST` | `/api/exam-attempts/:id/heartbeat` | Chủ lượt thi (ACTIVE) | Đồng bộ đồng hồ máy chủ (`serverNow`, `expiresAt`, `remainingMs`), phát hiện `sessionSuperseded`, tự chốt `AUTO_EXPIRED` khi hết giờ. |
| `PUT` | `/api/exam-attempts/:id/answers` | Chủ lượt thi (ACTIVE) | Kiểm tra `sessionId` (chặn `409 SESSION_SUPERSEDED` tránh ghi đè từ tab cũ), bảo toàn `revision`, tự chốt `AUTO_EXPIRED` khi quá hạn. |
| `POST` | `/api/exam-attempts/:id/events` | Chủ lượt thi (ACTIVE) | Ghi sự kiện kỹ thuật khách quan (`OFFLINE_DETECTED`, `RECONNECTED`, `VISIBILITY_HIDDEN`, `VISIBILITY_VISIBLE`), giới hạn tối đa 300 sự kiện/lượt. |
| `POST` | `/api/exam-attempts/:id/submit` | Chủ lượt thi (ACTIVE) | Chống nộp trùng tuyệt đối bằng `submissionKey` trong giao dịch nối tiếp (`duplicate: true`), lưu `submitReason` (`MANUAL`/`AUTO_EXPIRED`), không lộ đáp án trước khi công bố. |
| `GET` | `/api/admin/exam-attempts/:id/events` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Trả thông tin phiên (`variantCode`, `extraMinutesApplied`, `submitReason`, `sessionClaimCount`), chuỗi sự kiện khách quan & `note` minh bạch (không webcam, không thu âm, không tự kết luận gian lận). |

## Wave 4 — Personalized Practice Center

| Method | Path | Quyền | Mô tả & Hợp đồng chính |
|---|---|---|---|
| `GET` | `/api/practice/overview?courseId=...` | Học viên (`ACTIVE`) / Staff | Tổng quan khóa học, `summary` (tách biệt điểm chính thức, `null` khi chưa có dữ liệu), `taxonomy`, `topicMastery` thật, `recommendations`, `wrongQuestionsCount`, `recentSessions`, `reminders`. |
| `GET` | `/api/practice/wrong-questions?courseId=...&limit=30` | Học viên (`ACTIVE`) / Staff | Danh sách câu đang sai (từ `PracticeAnswer` và `ExamAttempt` đã `released`), ẩn đáp án đúng & giải thích. |
| `POST` | `/api/practice/sessions` | Học viên (`ACTIVE`) / Staff | Tạo phiên `TOPIC_DRILL` / `WRONG_REVIEW` / `MOCK_EXAM` với bản chụp bất biến; `MOCK_EXAM` ẩn toàn bộ đáp án đến khi nộp. |
| `GET` | `/api/practice/sessions/:id` | Chủ phiên (`ACTIVE`) | Đọc phiên luyện tập với quy tắc ẩn/hiện đáp án theo chế độ & trạng thái. |
| `PUT` | `/api/practice/sessions/:id/answers` | Chủ phiên (`ACTIVE`) | Lưu & tự chấm câu trắc nghiệm/đúng-sai/điền ngắn (`ESSAY`/`PRACTICAL` để `isCorrect: null`); `MOCK_EXAM` trả `feedback: null`. |
| `POST` | `/api/practice/sessions/:id/complete` | Chủ phiên (`ACTIVE`) | Chốt phiên idempotent (`duplicate: true` khi nộp lặp), trả `topicBreakdown` và đáp án đầy đủ; 0 ghi vào bảng điểm thi chính thức. |
| `GET/POST/PATCH/DELETE` | `/api/practice/reminders[/:id]` | Chủ sở hữu (`ACTIVE`) | CRUD lịch nhắc ôn tập cá nhân (`ONCE`/`DAILY`/`WEEKLY`, `ACTIVE`/`DONE`/`DISMISSED`). |

## Wave 5 — Grading & Competency Analytics

| Method | Path | Quyền | Mô tả & Hợp đồng chính |
|---|---|---|---|
| `PATCH` | `/api/admin/exams/:id/assessment-meta` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Gắn `rubricId` và giai đoạn đánh giá `assessmentStage` (`PRE_TEST | POST_TEST | REGULAR`). |
| `GET` | `/api/admin/exam-attempts/:id/rubric-scores` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Đọc Rubric gắn với đề & điểm theo từng tiêu chí của lượt thi. |
| `PUT` | `/api/admin/exam-attempts/:id/rubric-grade` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Chấm câu tự luận/thực hành theo từng `RubricCriterion` (chặn vượt `maxPoints`), quy đổi an toàn vào `AttemptAnswer.manualScore`, cập nhật `ExamAttempt.score` & ghi `AssessmentAuditLog`. |
| `POST` | `/api/exam-attempts/:id/appeals` | Chủ lượt thi (`ACTIVE`) | Gửi yêu cầu phúc khảo cho lượt thi đã công bố (`released === true`); chặn trùng (`409 APPEAL_ALREADY_OPEN`). |
| `GET` | `/api/my/exam-appeals` | Học viên (`ACTIVE`) | Danh sách yêu cầu phúc khảo & kết quả xử lý của chính học viên. |
| `GET` | `/api/admin/grading-queue` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Hàng chờ chấm & phúc khảo hợp nhất (`examQueue`, `appeals`, `assignmentQueue`, `summary`). |
| `PATCH` | `/api/admin/exam-appeals/:id` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Xử lý phúc khảo (`IN_REVIEW | RESOLVED | REJECTED`), bắt buộc lý do; khi `RESOLVED` kèm `revisedScore` tự cập nhật điểm & ghi `AssessmentAuditLog` `REGRADE`. |
| `GET` | `/api/admin/competency/item-analysis?examId=...` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Phổ điểm 7 khoảng, thống kê (`mean`, `median`, `stdDev`, `passRate`, `null` khi `n = 0`), Item Analysis ($p$, $D$, phân bố phương án nhiễu) và `smallSampleWarning` khi `n < 15`. |
| `GET` | `/api/admin/competency/overview?courseId=...` | `ADMIN`, `INSTRUCTOR` (theo phạm vi) | Hồ sơ năng lực theo chủ đề/chương, so sánh Trước/Sau (`PRE_TEST` ↔ `POST_TEST`, cảnh báo cỡ mẫu khi `matchedStudents < 10`), `atRiskStudents` và `scoreHistory`. |
| `GET` | `/api/my/competency?courseId=...` | Học viên (`ACTIVE`) | Hồ sơ năng lực, tiến bộ Trước/Sau, lịch sử điểm & phúc khảo của riêng học viên (cô lập tuyệt đối, `403` khi thu hồi quyền). |
| `GET` | `/api/admin/competency/export?format=csv\|xlsx` | `ADMIN`, `INSTRUCTOR` (đúng khóa) | Xuất Excel (`.xlsx` OOXML ZIP) hoặc CSV (UTF-8 BOM + chống formula injection) cho bộ dữ liệu `competency`, `item-analysis`, `at-risk`. |
