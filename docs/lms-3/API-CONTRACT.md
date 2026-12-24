# TQ Academy LMS 3.0 — API Contract (Frozen for G1–G10)

> Tất cả API mới tuân thủ: tương thích ngược 100% với 2.0; xác thực qua `authenticateToken` (Bearer hoặc Cookie `tq_session`); kiểm tra quyền theo DB role + phạm vi khóa/lớp; thời gian chuẩn ISO UTC (hiển thị UTC+7); lỗi JSON thống nhất `{ error: string, code?: string }`.

## G1 — Auth & Dual-Domain SSO (Đã triển khai)
- `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/2fa/verify-login`, `POST /api/auth/verify-login-email`, `POST /api/auth/handoff/exchange` → cấp JWT + `Set-Cookie: tq_session` (`HttpOnly; SameSite=Lax; Secure`; `Domain=.tqacademy.click` trên domain thật).
- `POST /api/auth/logout` → xóa `tq_session` (host-only + `.tqacademy.click`), trả `200 { success: true }`.
- `GET /api/auth/me` → đọc Bearer hoặc Cookie `tq_session`, trả `{ id, name, email, role, studentCode, hasLmsAccess, enrollmentCount }`.

## G5 — Rubric, Bài tập, Chấm bài & Sổ điểm 3.0
- `GET /api/admin/rubrics?courseId=...` (Admin/Instructor trong phạm vi khóa) → danh sách Rubric + `criteria[]` + `_count.assignments`.
- `POST /api/admin/rubrics` → tạo Rubric kèm `criteria[]` (`title`, `description`, `maxPoints`, `weight`, `orderNo`, `levels[]`); validate tổng `maxPoints > 0`.
- `PUT /api/admin/rubrics/:id` → cập nhật Rubric (nếu đã có `SubmissionRubricScore` thì trả `409 RUBRIC_IN_USE` khi xóa tiêu chí đã chấm, khuyến nghị nhân bản).
- `DELETE /api/admin/rubrics/:id` → lưu trữ (`isArchived = true`) hoặc xóa nếu chưa dùng.
- `POST /api/admin/schedules/:id/assignments` & `PUT /api/admin/assignments/:id` → hỗ trợ thêm `rubricId`, `maxScore`, `weight`, `maxAttempts`, `submissionType`, `status`.
- `PUT /api/admin/submissions/:id/grade` → hỗ trợ `rubricScores?: [{ criterionId, points, comment }]`, `score`, `maxScore`, `feedback`, `publish: boolean`, `reason?: string`.
  - Khi có `rubricScores`: kiểm tra `0 <= points <= criterion.maxPoints`, upsert `SubmissionRubricScore`, tự cộng điểm tổng làm tròn 2 chữ số vào `AssignmentSubmission.score` & `maxScore`.
  - Ghi `GradeHistory` mỗi khi điểm/trạng thái thay đổi (kèm `reason` khi sửa điểm đã công bố).
  - Điểm nháp (`publish: false`) tuyệt đối KHÔNG lộ trên `GET /api/my/grades` và `GET /api/academic/my-assignments`.
- `GET /api/admin/submissions/:id/history` → lịch sử sửa điểm (`GradeHistory[]`).
- `GET /api/admin/schedules/:id/gradebook` → tối ưu truy vấn (không select `contentText` dư thừa ở danh sách lớn), kèm `rubric`, `rubricScores`, `weight`, `isDraftGrade`, điểm tổng kết có trọng số tách biệt chưa chấm (`null`) với `0`.
- `GET /api/admin/schedules/:id/gradebook/export` → xuất CSV (UTF-8 BOM cho Excel tiếng Việt) đúng phạm vi quyền lớp, không rò dữ liệu cá nhân lớp khác.
- `GET /api/my/grades` → trả thêm `rubricScores[]` (chỉ khi đã công bố), `weight`, `maxScore`.

## G6 — Assessment Center (Ngân hàng câu hỏi & Đề thi 3.0)
- `GET /api/admin/question-bank?courseId=&categoryId=&difficulty=&questionType=&q=&status=` → danh sách câu hỏi theo quyền khóa (Admin toàn hệ thống, Instructor chỉ khóa phụ trách).
- `POST /api/admin/question-bank` & `PUT /api/admin/question-bank/:id` & `PATCH /api/admin/question-bank/:id/archive` → CRUD câu hỏi cho đủ 5 dạng (`SINGLE_CHOICE`, `MULTI_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `ESSAY`/`PRACTICAL`), validate bắt buộc đáp án đúng với dạng trắc nghiệm/đúng-sai/điền khuyết; hỗ trợ `POST /api/admin/question-bank/import` (JSON hàng loạt có kiểm tra lỗi từng dòng).
- `GET /api/admin/question-categories` & `POST /api/admin/question-categories` → quản lý chủ đề ngân hàng câu hỏi.
- `POST /api/admin/exams` & `PUT /api/admin/exams/:id` → hỗ trợ `purpose`, `scheduleId`, `shuffleQuestions`, `shuffleOptions`, `showExplanation`, `releasePolicy`, `drawRule`, `status` (`DRAFT | PUBLISHED | CLOSED | ARCHIVED`).
- `POST /api/admin/exams/:id/draw-questions` → rút câu hỏi ngẫu nhiên từ ngân hàng theo `drawRule` (báo `400 INSUFFICIENT_QUESTIONS` nếu ngân hàng không đủ trước khi công bố).
- `GET /api/admin/exams/:id/preview` → xem trước đề dưới góc học viên (không lộ khi không có quyền).
- `PATCH /api/admin/exams/:id/status` → chuyển trạng thái (`DRAFT → PUBLISHED → CLOSED → ARCHIVED`), tự đóng băng `snapshotJson` khi `PUBLISHED` để sửa ngân hàng sau này không làm lệch đề đã có lượt thi.

## G7 — Phòng thi, Chấm thi & Công bố kết quả
- `POST /api/exams/:id/attempts` → kiểm tra quyền lớp/khóa, cửa sổ thời gian `availableFrom/Until`, `maxAttempts`, chống nhân đôi bằng tái sử dụng lượt `IN_PROGRESS` đang còn hạn; sinh `questionOrder` & `optionOrders` cố định từ snapshot; tuyệt đối KHÔNG trả `isCorrect`, `answerKey`, `explanation` khi đang thi.
- `PUT /api/exam-attempts/:id/answers` → nhận `{ answers, flaggedQuestionIds?, revision?, clientEvent? }`, kiểm tra deadline server (`409 ATTEMPT_EXPIRED` nếu hết hạn), chống ghi đè bằng `revision`, trả `{ savedAt, revision }`.
- `POST /api/exam-attempts/:id/submit` → idempotent (gọi lặp trả đúng 1 kết quả), chấm tự động `SINGLE_CHOICE`, `MULTI_CHOICE` (all-or-nothing cấu hình không âm điểm), `TRUE_FALSE`, `SHORT_ANSWER` (so khớp chuẩn hóa không phân biệt hoa thường/khoảng trắng); đánh dấu `PENDING_MANUAL` nếu có `ESSAY`/`PRACTICAL`; tự chuyển `RELEASED` nếu `releasePolicy === 'IMMEDIATE'` và không có câu tự luận.
- `GET /api/admin/exams/:id/attempts` & `PUT /api/admin/exam-attempts/:id/grade` & `POST /api/admin/exam-attempts/:id/release` → hàng chờ chấm tự luận/phúc khảo (ghi `AssessmentAuditLog` có lý do), tách rõ chấm nháp và công bố điểm.

## G8 — Hoàn thành khóa học & Chứng chỉ
- `PUT /api/admin/courses/:id/completion-rule` → lưu điều kiện hoàn thành thật của khóa học.
- `GET /api/my/completion/:courseId` → trả chi tiết từng tiêu chí thật (`lessonPercent`, `attendancePercent`, `averageScore`, `examsPassed`, `eligible`, `missingReasons[]`).

## G9 — Learning Analytics (3 vai trò)
- `GET /api/analytics/overview?days=30&courseId=&scheduleId=` → tự điều chỉnh theo vai trò:
  - `ADMIN`: toàn trung tâm (chuyên cần, nộp đúng hạn, hoàn thành bài, điểm TB tách chưa chấm khỏi 0, tỷ lệ đạt đề thi, câu hỏi khó nhất, danh sách học viên cần hỗ trợ + thời điểm `computedAt`).
  - `INSTRUCTOR`: chỉ lớp/khóa phụ trách.
  - `HOC_VIEN`: chỉ dữ liệu cá nhân.
- `GET /api/analytics/export?days=30&courseId=&scheduleId=` (Admin/Instructor đúng phạm vi) → xuất CSV khớp số tổng.

## G10 — AI Copilot (Feature-flagged & RBAC)
- `GET /api/ai/status` → trả `{ enabled, studentTutorEnabled, teacherAssistantEnabled, providerConfigured, remainingToday }` (KHÔNG bao giờ lộ API key).
- `POST /api/ai/tutor` (Student/Teacher/Admin có quyền khóa học): giải thích/tóm tắt dựa trên nội dung bài học/tài liệu đã công bố của đúng khóa đã ghi danh; từ chối nếu đang có `ExamAttempt` `IN_PROGRESS` cho khóa đó (`403 EXAM_IN_PROGRESS`); trích dẫn tên bài học nguồn; ghi `AiUsageLog`; fallback rõ ràng khi thiếu key/timeout/quá quota.
- `POST /api/ai/teacher-assist` (Teacher/Admin trong phạm vi khóa): sinh nháp câu hỏi (`source: 'AI_DRAFT'`) hoặc gợi ý nhận xét Rubric — CHỈ trả dữ liệu nháp, KHÔNG tự công bố hay tự đổi điểm.

## LMS 3.1 — Soft Revocation (Học viên → Khách), Biểu đồ & Bổ sung tương thích ngược
- **Thu hồi quyền mềm (Soft Revocation — bảo toàn 100% lịch sử):**
  - `PUT /api/admin/users/:id/role` (chuyển sang `GUEST`), `DELETE /api/admin/enrollments/:courseId/:userId`, `DELETE /api/admin/users/:userId/enrollments`, `DELETE /api/admin/enrollments/all` chuyển `Enrollment.accessStatus = 'REVOKED'`, lưu `revokedAt`/`revokedReason`, gỡ liên kết `registeredScheduleId`/`registeredScheduleIds`, chuyển `ClassEnrollment.status = 'REVOKED'`, giữ nguyên `StudentProfile` (và mã HV 6 chữ số), giữ nguyên toàn bộ `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest`, `CourseOrder`/`CourseOrderItem`, `AssignmentSubmission`, `SubmissionRubricScore`, `GradeHistory`, `ExamAttempt`, `CourseCertificate`; đồng thời ghi `ActivityLog` (`USER_ACCESS_REVOKED`).
  - Mọi endpoint học tập/thi/bài tập (`GET /api/learn/courses/:courseId`, `GET /api/my/exams`, `GET /api/exam-attempts/:id`, `GET /api/academic/assignments/:id`, `GET /api/my/grades`, `GET /api/enrollments`, v.v.) chỉ nhận `Enrollment.accessStatus = 'ACTIVE'` và chặn người dùng `GUEST`/bị thu hồi bằng `403`.
  - Khi Admin cấp lại khóa (`POST /api/admin/enrollments`) hoặc học viên mua/được xếp lại: tự động khôi phục `Enrollment.accessStatus = 'ACTIVE'`, vai trò `HOC_VIEN`, giữ nguyên mã HV 6 chữ số và nối lại toàn bộ dữ liệu học tập/điểm/bài nộp cũ.
  - `GET /api/admin/users` bổ sung `revokedEnrollmentsCount` (tương thích ngược) để giao diện quản trị hiển thị nhãn `Đã lưu lịch sử (N khóa)`.
- **Mở rộng tương thích ngược cho UI LMS 3.1:**
  - `GET /api/analytics/overview` bổ sung `trends[]` (`date`, `label`, `attendanceRate`, `submissionsCount`, `completedLessons`).
  - `GET /api/admin/ai/usage?days=7` (chỉ Admin, không PII) trả thống kê lượt dùng 7 ngày theo 4 nhóm tính năng (`STUDENT_TUTOR`, `TEACHER_QUESTIONS`, `TEACHER_RUBRIC`, `TEACHER_LESSON`) kèm `blockedCount` và `quotaExceededCount`.
  - `GET /api/academic/assignments/:id` bổ sung `assignment.rubric` (`criteria[]`), `assignment.maxAttempts`, `submission.version` và `submission.submissionHistory[]`.
  - `GET /api/my/exams` bổ sung `latestSubmittedAttemptId` và `attempts[]` (`score`/`passed` luôn `null` nếu lượt thi chưa `RELEASED`).
