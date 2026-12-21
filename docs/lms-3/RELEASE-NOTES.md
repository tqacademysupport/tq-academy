# TQ Academy LMS 3.0 & 3.1 — Release Notes, Live Production Status & Rollback Plan

> **Cập nhật đối chiếu thực tế:** `2026-12-21 15:02 (UTC+7)` — Đã xác minh chỉ đọc trên 2 domain Production, GitHub/Vercel và API Supabase (không chạy lại migration hay deploy ngoài phạm vi).

## 1. Trạng thái Production hiện hành (LMS 3.0 — ĐÃ PHÁT HÀNH)

- **Nhánh & Commit Production:** `origin/main` tại **`75a9f030039304b7d6fc3e7ca20008fb4921a724`** (`Merge pull request #4 from tqacademysupport/feat/tq-3.0-phase-1`, gộp lúc `2026-12-21 14:44:46 +07:00`).
- **Trạng thái Vercel (`75a9f03`):**
  - Frontend (`Vercel – tq-academy`): **`success`** (`2026-12-21 14:45:57 +07:00`).
  - Backend (`Vercel – tq-academy-bhx2`): **`success`** (`2026-12-21 14:46:43 +07:00`).
- **Trạng thái Supabase PostgreSQL:**
  - Migration cộng dồn idempotent [`backend/prisma/postgresql/20261221040000_lms3_rubric_assessment_ai.sql`](file:///C:/Users/quan/Desktop/web%20tq/tq-p02/backend/prisma/postgresql/20261221040000_lms3_rubric_assessment_ai.sql) **đã được áp dụng thành công** trên Supabase production.
  - Xác minh chỉ đọc ngày `2026-12-21 15:02 +07:00`:
    - `https://www.tqacademy.click/` → `HTTP 200` (858ms), `/academy` → `HTTP 200` (219ms).
    - `https://lms.tqacademy.click/login`, `/dashboard`, `/dashboard/admin/analytics`, `/dashboard/instructor/grading`, `/dashboard/instructor/exams`, `/dashboard/exams` → tất cả `HTTP 200` (206–379ms).
    - `https://tq-academy-bhx2.vercel.app/api/courses` → `HTTP 200` (trả đủ 3 khóa học live kèm trường LMS 3.0 `completionRule`), `/api/settings` → `HTTP 200`.
    - Các endpoint LMS 3.0 có phân quyền (`/api/analytics/overview`, `/api/admin/rubrics`, `/api/admin/question-bank`) → `HTTP 401` đúng chuẩn bảo vệ phiên (không 404/500).
- **Tính năng LMS 3.0 đang chạy trên Production (`75a9f03`):**
  - **G0–G2:** Tách 2 domain `www.tqacademy.click` ↔ `lms.tqacademy.click`, Hybrid Cookie SSO `tq_session` (`HttpOnly; SameSite=Lax; Secure`; `Domain=.tqacademy.click`), `POST /api/auth/logout`, 3 Portal LMS (Admin / Teacher / Student), Breadcrumb + `Ctrl+K`, 4 KPI học vụ Admin B4, Teacher Workspace, Student Dashboard, lưu vị trí video `lastPositionSec`.
  - **G5 (Rubric & Sổ điểm):** Thư viện Rubric (`409 RUBRIC_IN_USE`), chấm bài 2 cột, tách lưu nháp / công bố, `GradeHistory`, sổ điểm trọng số tách `null` khỏi `0`, xuất CSV UTF-8 BOM chống formula injection, Bảng điểm học viên xem chi tiết Rubric.
  - **G6–G7 (Assessment Center & Phòng thi):** Ngân hàng 6 dạng câu hỏi + nhập JSON lỗi từng dòng, rút câu ngẫu nhiên (`400 INSUFFICIENT_QUESTIONS`), xem trước học viên, đóng băng `snapshotJson` khi `PUBLISHED`, phòng thi đồng bộ hạn server + hòa giải `revision` + nộp idempotent, chấm tự luận & công bố kèm `AssessmentAuditLog`.
  - **G8–G10 (Chứng chỉ, Learning Analytics & AI):** `completionRule` cấu hình theo khóa (giữ tương thích ngược Step 8), Learning Analytics 3 vai trò + xuất CSV, AI Tutor (khóa `403 EXAM_IN_PROGRESS` khi đang thi) & AI Teacher Assist bản nháp (cờ AI mặc định **TẮT** trong Cài đặt Admin).

---

## 2. Giai đoạn Preview hoàn chỉnh chờ duyệt: TQ Academy LMS 3.1 – Professional UX & Quality Assurance

- **Nhánh Preview cục bộ:** `feat/lms-3.1-ux-qa` (tách sạch từ `origin/main` `75a9f03`). **Chưa đẩy GitHub và chưa triển khai lên Production — chờ chủ dự án duyệt bản Preview.**
- **Phạm vi đã hoàn thiện & kiểm chứng trên LMS 3.1:**
  1. **Bảo toàn 100% lịch sử khi chuyển Học viên → Khách (Soft Revocation):** Thay xóa cứng `Enrollment` / `ClassEnrollment` / `StudentProfile` bằng thu hồi mềm cộng dồn (`Enrollment.accessStatus = 'REVOKED'`, `ClassEnrollment.status = 'REVOKED'`, `revokedAt`, `revokedReason`). Giải phóng ngay chỗ lớp và chặn `403` toàn bộ quyền học/thi/bài tập, đồng thời bảo toàn nguyên vẹn đơn hàng/thanh toán, điểm, bài nộp, lượt thi, chứng chỉ, tiến độ & mã HV 6 chữ số; tự động tái kích hoạt lịch sử cũ khi cấp khóa lại (`npm run test:lms31:guest` PASS).
  2. **Chuẩn hóa Design System & Cookie SSO toàn diện:** Thống nhất token Light/Dark (`--lms-*`, `.tq-card`, `.tq-kpi`, `.tq-badge`), vá `credentials: 'include'` cho 28 tệp Dashboard/helper cũ; xác minh 21/21 màn hình LMS chạy 100% Cookie-only (`tq_session`, không cần `localStorage.tq_token`).
  3. **Sidebar Navigation & Bộ icon Duotone:** Tái thiết kế Sidebar 3 Portal với 36+ icon SVG Duotone 2 lớp + 8 hình minh họa vector KPI (`DuotoneIcon.tsx`), tooltip khi thu gọn, mobile drawer hỗ trợ `Escape`, breadcrumb chính xác mọi route phụ.
  4. **Nâng cấp 3 Portal, Khảo thí & Learning Analytics:** Trung tâm điều hành `AdminCommandCenter`, Teaching Workspace + nút `AI gợi ý giáo án` + chip chọn nhanh mức Rubric, Assessment Center (`QuestionBankPickerModal`, phúc khảo câu tự chấm & xem `AssessmentAuditLog`), Phòng thi trực tuyến (`Xem lại kết quả` + thanh tập trung), Student Dashboard + Bài tập (xem Rubric & phiên bản nộp) + Phòng học (làm sạch HTML thô & chuẩn hóa tiêu đề Chương/Bài), Learning Analytics (biểu đồ SVG `TrendChart` trục tung số nguyên + `CourseGroupChart` + drill-down) và bảng thống kê AI 7 ngày trong Cài đặt Admin (`?tab=ai`).
  5. **Nghiệm thu đầy đủ 70/70 tiêu chí Master Blueprint 3.0 + 11/11 tiêu chí LMS 3.1:** 25/25 bộ test Backend PASS, Frontend 51/51 trang 0 lỗi, 22 ảnh kiểm thử trực quan Desktop/Mobile Light/Dark (`overflow = 0`, `pageErrors = 0`, `consoleErrors = 0`). Xem bảng chi tiết tại `docs/lms-3/TEST-MATRIX.md`.

### Hướng dẫn chạy bản Preview cục bộ (tách hoàn toàn Production)
- **Tạo dữ liệu QA cô lập (SQLite tạm, không chạm DB thật):**
  ```powershell
  cd "C:\Users\quan\Desktop\web tq\tq-p02\backend"
  npx tsx scripts/seed-lms3-local-qa.ts
  ```
- **Tài khoản QA 3 vai trò (mật khẩu cục bộ cho bản thử):**
  - Admin: `admin.qa@tqacademy.click` / `QaAdmin123!`
  - Giảng viên: `teacher.qa@tqacademy.click` / `QaTeacher123!`
  - Học viên: `student.qa@tqacademy.click` / `QaStudent123!` (Mã HV `300001`)
- **Khởi chạy máy chủ Backend & Frontend cục bộ:** Chạy Backend (`npm run dev`, cổng `4000`, trỏ `DATABASE_URL` vào tệp DB QA vừa seed) và Frontend (`npm run start -- -p 3105` hoặc `npm run dev`), mở `http://127.0.0.1:3105/login`.

---

## 3. Đánh giá công nghệ giáo dục mở rộng (G10-04 — Giữ phạm vi gọn, không cài công nghệ thừa)

| Hạng mục | Trạng thái | Phân tích chi phí, giới hạn & quyết định |
|---|---|---|
| **AI Tutor & AI Teacher Assistant** | **IMPLEMENTED (Tắt mặc định)** | Tích hợp trực tiếp tại Backend với RBAC theo khóa, trích nguồn học liệu, tự khóa khi đang thi (`403 EXAM_IN_PROGRESS`), hạn mức ngày (`AiUsageLog`), chống prompt injection và fallback an toàn khi thiếu `GROQ_API_KEY`. |
| **H5P / Nội dung tương tác nhúng** | **DEFERRED** | Cần runtime/lưu trữ `.h5p` hoặc SaaS trả phí theo seat; chưa có nhu cầu học liệu H5P thực tế từ trung tâm. |
| **SCORM / xAPI (LRS)** | **DEFERRED** | Đòi hỏi sandbox giải nén gói `.zip` và LRS ngoài; hiện trung tâm chưa có gói SCORM. |
| **PWA (Installable Web App)** | **DEFERRED** | Tránh rủi ro Service Worker cache nhầm đề thi/đáp án/học liệu riêng tư trên máy dùng chung; giao diện đã responsive đầy đủ từ `390px` đến `1920px`. |

---

## 4. Thứ tự phát hành LMS 3.1 (CHỈ thực hiện sau khi chủ dự án duyệt bản Preview)
1. Sao lưu snapshot Supabase PostgreSQL.
2. Chạy tệp SQL cộng dồn idempotent `backend/prisma/postgresql/20261221153000_lms31_enrollment_soft_revoke.sql` trên Supabase SQL Editor (thêm 3 cột cộng dồn `accessStatus`, `revokedAt`, `revokedReason` và 2 index trên bảng `Enrollment`, 0 `DROP`).
3. Gộp nhánh Preview `feat/lms-3.1-ux-qa` vào `main` để Vercel tự động triển khai Backend & Frontend.
4. Chạy kiểm thử khói chỉ đọc trên 2 domain và xác nhận quy trình chuyển Học viên → Khách + giao diện 3 Portal.

## 5. Chiến lược Rollback an toàn
- Mọi migration 3.0 & 3.1 đều là **additive-only** (không xóa/đổi kiểu cột cũ). Khi cần hoàn tác nhanh, chỉ cần revert `main` về `75a9f03` (LMS 3.0) hoặc `bb049ef` (LMS 2.0) mà không mất dữ liệu học viên.
- Cờ AI có thể tắt ngay lập tức trong trang Cài đặt Admin mà không cần deploy lại.
