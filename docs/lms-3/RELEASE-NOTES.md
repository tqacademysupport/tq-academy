# TQ Academy LMS 3.0 — Release Notes, EdTech Assessment & Rollback Plan (Preview)

> **Lưu ý:** Toàn bộ thay đổi hiện chỉ nằm trên nhánh Preview `feat/tq-3.0-phase-1` ([PR #4](https://github.com/tqacademysupport/tq-academy/pull/4)). **Chưa phát hành lên `main`, 2 domain production (`www.tqacademy.click`, `lms.tqacademy.click`) và chưa chạy migration lên Supabase production.**

## 1. Thay đổi đã tích hợp trên Preview (`feat/tq-3.0-phase-1`)
- **G0 (`d02e5ed`):** Chuẩn hóa trọn bộ 8 hồ sơ đặc tả `docs/lms-3/`, đối soát baseline 51 route / 85 model / 17 bộ test.
- **Wave 1 (`7d9a2e2`, `1aa836e` — G1, G2, G4-04 & Schema G5–G10):**
  - Hybrid Cookie SSO `tq_session` (`HttpOnly; SameSite=Lax; Secure`; `Domain=.tqacademy.click` trên domain thật), `POST /api/auth/logout`, hỗ trợ song song Bearer + Cookie, `SurfaceLink` trỏ thẳng `lms.tqacademy.click`.
  - 3 Portal tách biệt (Admin / Teacher / Student), Breadcrumb + `Ctrl+K`, Admin Overview đúng 4 KPI học vụ B4 (tôn trọng giá trị `0`), Teacher Workspace, Student Dashboard ưu tiên buổi học tiếp theo & 4 trạng thái xếp lớp; Learning Room lưu/khôi phục `lastPositionSec`.
  - Migration cộng dồn idempotent `20261221040000_lms3_rubric_assessment_ai` (5 bảng mới `Rubric`, `RubricCriterion`, `SubmissionRubricScore`, `GradeHistory`, `AiUsageLog` + cột/index mở rộng G5–G10, 0 `DROP`).
- **Wave 2 (`c4d4901` — G5, G6, G7):**
  - G5: Thư viện Rubric (`409 RUBRIC_IN_USE`), không gian chấm bài 2 cột, lưu nháp vs công bố điểm, lịch sử sửa điểm `GradeHistory`, sổ điểm trọng số tách `null` (chưa chấm) khỏi `0`, xuất CSV UTF-8 BOM chống CSV injection, Bảng điểm học viên xem chi tiết Rubric.
  - G6–G7: Assessment Center 3 tab (Ngân hàng 6 dạng câu hỏi + nhập JSON lỗi từng dòng, Trình tạo đề + rút ngẫu nhiên `400 INSUFFICIENT_QUESTIONS` + xem trước học viên + đóng băng `snapshotJson` khi `PUBLISHED`, Chấm thi tự luận & công bố kèm `AssessmentAuditLog`), Phòng thi trực tuyến đồng bộ `expiresAt` server, huy hiệu đồng bộ mạng + hòa giải `revision`, nộp idempotent, stress test 25 lượt thi đồng thời 0 lỗi.
- **Wave 3 (G8, G9, G10):**
  - G8: Cấu hình `completionRule` theo từng khóa (`minLessonPercent`, `minAttendancePercent`, `minAverageScore`, `requiredExamIds`), trang chứng chỉ học viên hiện checklist từng tiêu chí & lý do thiếu (`400 COMPLETION_CRITERIA_NOT_MET`), giữ tương thích ngược 100% quy tắc Step 8 cho khóa chưa cấu hình.
  - G9: Learning Analytics cho cả 3 vai trò (`ADMIN`, `INSTRUCTOR`, `HOC_VIEN`) trên `/api/analytics/overview` & `/api/analytics/export` (CSV UTF-8 BOM), tách chưa chấm khỏi điểm `0`, tôn trọng `0` vs `null`, liệt kê học viên cần hỗ trợ và câu hỏi khó nhất.
  - G10: AI Copilot có feature flag mặc định TẮT (`AiFeatureFlagsCard` trong Cài đặt Admin), AI Tutor trong Phòng học (`CourseAiTutorPanel`) trích nguồn bài học và tự khóa `403 EXAM_IN_PROGRESS` khi học viên đang thi, AI Teacher Draft (`TeacherAiDraftButton`) chỉ tạo nháp chờ giảng viên duyệt, quản lý hạn mức ngày & `AiUsageLog`, fallback an toàn khi thiếu API key/lỗi nhà cung cấp.

## 2. Đánh giá công nghệ giáo dục mở rộng (G10-04 — Trung thực, không quảng bá quá phạm vi)

| Hạng mục | Trạng thái | Phân tích chi phí, giới hạn & quyết định |
|---|---|---|
| **AI Tutor & AI Teacher Assistant** | **IMPLEMENTED (Feature-flagged OFF mặc định)** | Tích hợp trực tiếp tại Backend với RBAC theo khóa học, trích dẫn bài học thật, khóa tự động khi đang thi (`403 EXAM_IN_PROGRESS`), hạn mức ngày (`AiUsageLog`), chống prompt injection và chế độ fallback không làm gián đoạn LMS khi chưa nạp `GROQ_API_KEY` hoặc quá tải. Không tốn phí hạ tầng thêm; chi phí gọi LLM phát sinh theo token Groq khi Admin chủ động bật cờ trong Cài đặt. |
| **H5P / Nội dung tương tác nhúng** | **DEFERRED** | Chạy H5P self-hosted cần dịch vụ lưu trữ gói `.h5p` + runtime Node/PHP riêng hoặc gói SaaS `H5P.com` (có phí định kỳ theo seat); các khóa học hiện tại của TQ Academy chủ yếu là video thực chiến + tài liệu + bài tập nộp sản phẩm + đề thi 6 dạng đã đáp ứng trọn vẹn. Hoãn đến khi trung tâm có kho bài giảng H5P thật và ngân sách lưu trữ/runtime riêng. |
| **SCORM / xAPI (LRS)** | **DEFERRED** | Tích hợp chuẩn SCORM 1.2/2004 hoặc xAPI đòi hỏi bộ giải nén gói `.zip` bảo mật (chống XSS/zip-slip), sandbox domain phụ và Learning Record Store (LRS) bên ngoài. Hiện chưa có học liệu SCORM đóng gói nào từ phía trung tâm; hoãn để tránh xây tính năng không dùng và giữ bề mặt bảo mật gọn. |
| **PWA (Installable Web App)** | **DEFERRED** | Không bật Service Worker cache để tránh rủi ro cache nhầm đề thi, đáp án hoặc tài liệu học viên riêng tư giữa các tài khoản dùng chung máy. Toàn bộ giao diện LMS 3.0 đã tối ưu responsive từ `390px` đến `1920px` trên trình duyệt di động; chỉ cân nhắc manifest/SW tối giản (cache static asset thuần, tuyệt đối không cache `/api/*`) ở giai đoạn sau khi có nhu cầu cài icon màn hình chính. |

## 3. Thứ tự phát hành chuẩn khi chủ dự án duyệt GO (G11)
1. Sao lưu snapshot Supabase PostgreSQL (trước mọi thay đổi schema).
2. Chạy tệp SQL migration cộng dồn idempotent [`backend/prisma/postgresql/20261221040000_lms3_rubric_assessment_ai.sql`](file:///C:/Users/quan/Desktop/web%20tq/tq-p02/backend/prisma/postgresql/20261221040000_lms3_rubric_assessment_ai.sql) trên Supabase SQL Editor và xác nhận đủ 5 bảng mới + cột/index mới.
3. Gộp [PR #4](https://github.com/tqacademysupport/tq-academy/pull/4) vào `main` để Vercel triển khai Backend (`tq-academy-bhx2`) và Frontend (`tq-academy`).
4. Xác minh khói trên `www.tqacademy.click` và `lms.tqacademy.click` (đăng nhập SSO, kiểm tra 3 Portal, SePay config, thử tải Analytics & Rubric/Exam, kiểm tra 0 lỗi console).

## 4. Chiến lược Rollback an toàn
- Do toàn bộ migration 3.0 là **additive-only** (không xóa/đổi kiểu cột 2.0), nếu cần hoàn tác nhanh chỉ cần rollback deployment hoặc revert commit trên `main` về `bb049ef`; toàn bộ dữ liệu 2.0 giữ nguyên không bị gián đoạn.
- Các cờ AI (`ai_enabled`, `ai_student_tutor_enabled`, `ai_teacher_assistant_enabled`) mặc định **TẮT** và có thể tắt ngay lập tức trong trang Cài đặt Admin mà không cần deploy lại.
