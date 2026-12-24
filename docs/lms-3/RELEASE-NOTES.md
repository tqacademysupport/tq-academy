# TQ Academy LMS 3.0 & 3.1 — Release Notes, Live Production Status, RLS Audit & Release Runbook

> **Cập nhật đối chiếu thực tế:** `2026-12-21 18:10 (UTC+7)` — Nhánh Preview `feat/lms-3.1-ux-qa` ([PR #5](https://github.com/tqacademysupport/tq-academy/pull/5)) đã mở khóa và nghiệm thu hoàn chỉnh toàn bộ môi trường Staging/Preview: **9/9 PR checks XANH** (GitHub Actions CI 3/3 job + Vercel Preview FE & BE `READY`), **Supabase Staging riêng (`tq-academy-staging` · `wmfcnikhnuzjnqwnkzaf`, `$0/tháng`, 90/90 bảng bật & kiểm RLS đa vai trò)**, **0 biến môi trường trùng Production**, kiểm thử sống E2E trên URL Preview đạt 4/4. **Chưa gộp `main`, chưa chạy migration trên Supabase Production và chưa triển khai lên 2 domain chính thức.**

---

## 1. Trạng thái Production hiện hành (LMS 3.0 — Đang chạy thực tế)

- **Nhánh & Commit Production:** `origin/main` tại **`75a9f030039304b7d6fc3e7ca20008fb4921a724`** (`Merge pull request #4`, gộp lúc `2026-12-21 14:44:46 +07:00`).
- **Trạng thái Vercel (`75a9f03`):**
  - Frontend (`Vercel – tq-academy`): **`success`** (`14:45:57 +07:00`).
  - Backend (`Vercel – tq-academy-bhx2`): **`success`** (`14:46:43 +07:00`).
- **Xác minh chỉ đọc trên Production (`15:02 +07:00`):**
  - `https://www.tqacademy.click/` (`HTTP 200`), `/academy` (`HTTP 200`).
  - `https://lms.tqacademy.click/` (`/login`, `/dashboard`, `/dashboard/admin/analytics`, `/dashboard/instructor/grading`, `/dashboard/instructor/exams`, `/dashboard/exams` → tất cả `HTTP 200`, 206–379 ms).
  - `https://tq-academy-bhx2.vercel.app/api/courses` (`HTTP 200`, 3 khóa học live kèm `completionRule`), `/api/settings` (`HTTP 200`), `/api/analytics/overview`, `/api/admin/rubrics`, `/api/admin/question-bank` (`HTTP 401` đúng chuẩn).
  - Migration 3.0 `backend/prisma/postgresql/20261221040000_lms3_rubric_assessment_ai.sql` **đã chạy thành công** trên Supabase Production.

---

## 2. Những nâng cấp trọng tâm của LMS 3.1 (PR Preview `feat/lms-3.1-ux-qa`)

### 2.1. Xử lý triệt để lỗi thu hồi quyền học gây mất dữ liệu (Ưu tiên #1)
- **Nguyên nhân trên bản `75a9f03`:**
  1. Chuyển Học viên → Khách (`PUT /api/admin/users/:id/role`, `PUT /api/admin/users/:id`, `DELETE /api/admin/enrollments/*`) xóa cứng `Enrollment` / `ClassEnrollment` / `StudentProfile`, gây cascade xóa mất `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest` và gỡ liên kết `CourseOrderItem`.
  2. `DELETE /api/admin/users/:id` chỉ kiểm tra bảng `Order` cũ, chưa chặn xóa khi tài khoản có `CourseOrder` 2.0/3.0, `Enrollment`, `AssignmentSubmission`, `ExamAttempt`, `CourseCertificate` hay `SessionAttendance`.
- **Khắc phục trên LMS 3.1:**
  - **Schema cộng dồn (0 `DROP`):** Thêm `Enrollment.accessStatus` (`ACTIVE | REVOKED`, mặc định `'ACTIVE'`), `revokedAt`, `revokedReason` + 2 index trên cả `schema.prisma` và `schema.postgresql.prisma` + tệp SQL idempotent `backend/prisma/postgresql/20261221153000_lms31_enrollment_soft_revoke.sql`.
  - **Thu hồi mềm toàn diện:** Hạ sang `GUEST` hoặc gỡ khóa học lập tức đặt `Enrollment.accessStatus = 'REVOKED'`, gỡ `registeredScheduleId`/`registeredScheduleIds`, đặt `ClassEnrollment.status = 'REVOKED'` (giải phóng ngay chỗ lớp), giữ nguyên `StudentProfile` (mã HV 6 chữ số) và **bảo toàn 100%** 12 nhóm bảng lịch sử (`CourseOrder`, `CourseOrderItem`, `Payment`, `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest`, `AssignmentSubmission`, `SubmissionRubricScore`, `GradeHistory`, `ExamAttempt`, `AttemptAnswer`, `CourseCertificate`), ghi `ActivityLog` (`USER_ACCESS_REVOKED`).
  - **Khóa quyền tức thì trên mọi API (kể cả phiên cookie/token cũ):** Toàn bộ endpoint `/api/auth/me`, `/api/learn/*`, `/api/my/*`, `/api/academic/*`, `/api/exam-attempts/*`, `/api/analytics/*`, `/api/ai/*`, `/api/courses/:id/reviews`, `/api/discussions`, `/api/absence-requests`, `/api/cart`, `/api/enrollments/progress` đều lọc `accessStatus = 'ACTIVE'` và đọc vai trò trực tiếp từ DB (`403 LMS_ACCESS_REQUIRED` ngay lập tức, không đợi token 7 ngày hết hạn).
  - **Tái kích hoạt an toàn & tôn trọng sĩ số `maxStudents`:** Cấp lại khóa (`POST /api/admin/enrollments`) tái kích hoạt đúng bản ghi `Enrollment` cũ (`accessStatus = 'ACTIVE'`), khôi phục `HOC_VIEN` + đúng mã HV 6 chữ số cũ + toàn bộ tiến độ/điểm/bài nộp/chứng chỉ, **không tự động chiếm lại chỗ lớp cũ** (`ClassEnrollment` cũ giữ `REVOKED` làm lịch sử, học viên vào hàng chờ xếp lớp để học vụ xếp lớp mới kiểm tra `maxStudents` và hỗ trợ chuyển lớp an toàn).
  - **Chặn xóa tài khoản có lịch sử (`DELETE /api/admin/users/:id`):** Trả `409 USER_HAS_PROTECTED_HISTORY` nếu tài khoản có bất kỳ đơn hàng thanh toán, ghi danh (kể cả đã thu hồi mềm), bài nộp, lượt thi, điểm danh hoặc chứng chỉ; chặn tự xóa (`CANNOT_DELETE_SELF`) và xóa Admin duy nhất (`CANNOT_DELETE_LAST_ADMIN`).
  - **Đồng bộ Cookie SSO trên `/api/courses` & cấp mã HV 6 số ngay khi thanh toán:**
    - Sửa `GET /api/courses` & `GET /api/courses/:id` nhận diện phiên Cookie `tq_session` (`res.locals.userId`, kèm `Vary: Authorization, Cookie`) và tách scope cache trên `useCourses.ts` cho `/dashboard`: Giảng viên & Học viên đăng nhập Cookie-only nhận đúng `meetLink` hợp lệ để hiện nút **`Vào phòng Meet`** / **`Vào lớp trực tuyến`**, trong khi Khách vãng lai hoặc tài khoản vừa thu hồi mềm bị ẩn hoàn toàn `meetLink`.
    - Sửa `fulfillCourseOrderInTx` (SePay/PayOS) & `approveCourseOrderInTx` gọi `promoteGuestAfterGrant(tx, order.userId)` ngay cả với đơn mua đầu tiên để cấp và đồng bộ mã học viên 6 chữ số ngay trong giao dịch thanh toán.

### 2.2. Nâng cấp UI/UX 8 hạng mục & Tự kiểm tra trực quan
1. Chuẩn hóa Design System (`globals.css`: `--lms-*`, Light/Dark parity) & vá Cookie SSO (`credentials: 'include'`) cho 28 tệp Dashboard/helper cũ.
2. Bộ 36+ icon SVG Duotone 2 lớp + 8 hình minh họa vector KPI (`DuotoneIcon.tsx`); thiết kế lại Sidebar 3 Portal, Topbar & `PortalCommandBar`.
3. Nâng cấp Admin Dashboard thành Trung tâm điều hành đào tạo (`AdminCommandCenter.tsx`).
4. Nâng cấp Teaching Workspace (**hiển thị rõ nút `Vào phòng Meet`** bên cạnh `Chi tiết lớp & điểm danh` khi buổi học có link Meet hợp lệ), AI gợi ý giáo án (`CurriculumManagerModal.tsx`) và chấm bài 2 cột có chip chọn nhanh mức Rubric + phím `Escape`.
5. Nâng cấp Assessment Center (`QuestionBankPickerModal.tsx`, phúc khảo câu tự chấm + xem nhật ký `AssessmentAuditLog`) và Phòng thi trực tuyến (`Xem lại kết quả` + thanh tập trung).
6. Nâng cấp Student Dashboard (**bỏ card lịch trùng lặp**, tích hợp thanh **`Tiến độ khóa học`**, phân tách rõ **`Vào lớp trực tuyến`** vs **`Tiếp tục bài học`** và giữ nút **`Báo lịch không phù hợp`** theo quy tắc trung tâm xếp lớp), Bài tập (xem tiêu chí Rubric & lịch sử phiên bản) và Phòng học (liên kết nhanh, thu/mở chương, làm sạch thẻ HTML thô, khử trùng tiền tố Chương/Bài, breadcrumb `Phòng học bài giảng`).
7. Tối ưu Learning Analytics với biểu đồ xu hướng SVG (`TrendChart` trục tung số nguyên sạch) + biểu đồ so sánh theo khóa học (`CourseGroupChart`) có drill-down và bảng lượt dùng AI 7 ngày trong Cài đặt Admin (`?tab=ai`).
8. Kiểm thử 22 màn hình Desktop (`1440px`) & Mobile (`390px`), Light & Dark (100% Cookie-only): 0 lỗi tràn ngang, 0 lỗi JS/console; sửa triệt để 6 lỗi thị giác phát hiện ở vòng soi đầu và chụp xác minh lại.

---

## 3. Kiểm toán PostgreSQL, RLS, Bảo mật Phiên & Khả năng Rollback

### 3.1. Kết quả kiểm thử PostgreSQL cô lập (tương đương cấu trúc Supabase Production `75a9f03`)
- Khởi tạo **90/90 bảng** từ `git show 75a9f03:backend/prisma/schema.postgresql.prisma` trên engine PostgreSQL cô lập (`PGlite`, không đụng Supabase thật):
  - `PASS PG-1`: Tạo thành công 90 bảng + đầy đủ FK, unique constraint & index đúng cấu trúc Production `75a9f03`.
  - `PASS PG-2`: Chạy lại `20261221040000_lms3_rubric_assessment_ai.sql` không lỗi (idempotent).
  - `PASS PG-3`: Chạy `20261221153000_lms31_enrollment_soft_revoke.sql` **2 lần liên tiếp** thành công; `information_schema.columns` xác nhận đúng 3 cột (`accessStatus TEXT NOT NULL DEFAULT 'ACTIVE'`, `revokedAt TIMESTAMP(3)`, `revokedReason TEXT NOT NULL DEFAULT ''`); `pg_indexes` xác nhận đủ 2 index; dữ liệu `Enrollment` hiện có tự mặc định `ACTIVE`.
  - `PASS PG-4`: Giao dịch thu hồi mềm trên PostgreSQL giữ nguyên **12/12 bảng lịch sử** & FK (`CourseOrder`, `CourseOrderItem`, `Payment`, `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest`, `AssignmentSubmission`, `SubmissionRubricScore`, `GradeHistory`, `ExamAttempt`, `CourseCertificate`, `StudentProfile`).
  - `PASS PG-5`: Tái kích hoạt giữ đúng `studentCode` 6 chữ số, không vi phạm `UNIQUE(courseId, userId)`, giữ `ClassEnrollment` cũ là `REVOKED`.
  - `PASS PG-6`: Chạy SQL Rollback (`DROP INDEX` + `DROP COLUMN`) rồi chạy lại migration LMS 3.1: **0 mất dòng dữ liệu**.
  - `PASS PG-7`: Kiểm thử RLS **đa vai trò thực tế** trên **90/90 bảng `public`**:
    - *Trước khi bật RLS:* vai trò `anon` đọc được `"User"` (2 dòng) và `authenticated` đọc được `"Payment"` (1 dòng) — xác nhận rủi ro nếu lộ `anon` key.
    - *Sau khi bật RLS (0 policy cho `anon`/`authenticated`):* `SET LOCAL ROLE anon` & `SET LOCAL ROLE authenticated` đọc **0 dòng** trên toàn bộ 10 bảng nhạy cảm (`User`, `Enrollment`, `ClassEnrollment`, `CourseOrder`, `Payment`, `AssignmentSubmission`, `ExamAttempt`, `CourseCertificate`, `LessonProgress`, `GradeHistory`), bị PostgreSQL chặn `42501` khi `INSERT` và xóa 0 dòng khi `DELETE`; trong khi `SET LOCAL ROLE app_backend` (`BYPASSRLS`, tương đương kết nối Prisma server-side) đọc/ghi đầy đủ 100%.

### 3.2. Kiểm toán RLS & Bảo mật phiên đăng nhập
- **Kiến trúc truy cập Supabase hiện tại:** 100% truy vấn DB đi qua Backend Express/Prisma bằng kết nối server-side (`DATABASE_URL`, vai trò owner `postgres` có quyền `BYPASSRLS`). Frontend **không** gọi Supabase PostgREST trực tiếp và không chứa khóa bí mật DB.
- **Khuyến nghị tăng cường phòng thủ chiều sâu (RLS defense-in-depth trên Supabase):** Bật RLS trên tất cả bảng `public` (không tạo policy cho `anon`/`authenticated`) để đảm bảo ngay cả khi lộ Supabase `anon` key thì PostgREST cũng trả 0 dòng, trong khi Backend Prisma vẫn vận hành 100% bình thường:
  ```sql
  -- Tùy chọn tăng cường bảo mật (đã kiểm thử thành công trên 90/90 bảng PG):
  DO $$
  DECLARE t record;
  BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.tablename);
    END LOOP;
  END $$;
  ```
- **Bảo mật phiên & phân quyền:**
  - Cookie `tq_session` thiết lập `HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`, bật `Secure` và `Domain=.tqacademy.click` trên môi trường Production.
  - Mọi middleware phân quyền (`requireAdmin`, `requireAdminOrInstructor`, `requireLmsAccess`) đọc trực tiếp vai trò mới nhất từ DB → khi hạ Học viên xuống Khách, phiên cũ trên cả 2 domain mất quyền LMS **ngay lập tức**.
  - Chống open redirect (`https://evil.example`, `//evil.example`), chống dùng lại mã handoff SSO (one-time code), `POST /api/auth/logout` xóa cookie trên cả 2 scope (host-only + `.tqacademy.click`).

---

## 4. Đánh giá công nghệ giáo dục mở rộng (G10-04 — Giữ phạm vi gọn)

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| **AI Tutor & AI Teacher Assistant** | **IMPLEMENTED (Tắt mặc định)** | Có RBAC khóa, trích nguồn, tự khóa `403 EXAM_IN_PROGRESS` khi thi, quota & bảng 7 ngày; chưa gọi LLM ngoài khi chưa cấp `GROQ_API_KEY`. |
| **H5P / SCORM / xAPI / PWA** | **DEFERRED** | Hoãn chủ đích theo Blueprint để tránh chi phí runtime/LRS ngoài và rủi ro cache đề thi riêng tư. |

---

## 5. Kế hoạch Phát hành Production (CHỈ thực hiện sau khi chủ dự án duyệt)

### Bước A — Chuẩn bị & Sao lưu (Trước phát hành)
1. Kiểm tra PR Preview trên GitHub (Vercel Preview FE/BE đạt trạng thái `Ready`, kiểm tra nhanh giao diện 3 Portal trên link Preview).
2. Vào **Supabase Dashboard → Database → Backups** tạo bản sao lưu / ghi nhận mốc khôi phục trước khi chạy SQL.

### Bước B — Chạy Migration Supabase PostgreSQL (Bắt buộc chạy TRƯỚC khi gộp `main`)
1. Mở **Supabase SQL Editor**, chạy nội dung tệp [`backend/prisma/postgresql/20261221153000_lms31_enrollment_soft_revoke.sql`](file:///C:/Users/quan/Desktop/web%20tq/tq-p02/backend/prisma/postgresql/20261221153000_lms31_enrollment_soft_revoke.sql) (cộng dồn 100%, chạy lại được, không downtime, không khóa bảng lâu).
2. Chạy truy vấn xác minh ngay sau khi thực thi:
   ```sql
   SELECT column_name, data_type, is_nullable, column_default
   FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'Enrollment'
     AND column_name IN ('accessStatus', 'revokedAt', 'revokedReason')
   ORDER BY column_name;

   SELECT indexname FROM pg_indexes
   WHERE schemaname = 'public' AND tablename = 'Enrollment'
     AND indexname LIKE '%accessStatus%';

   SELECT "accessStatus", count(*) FROM "Enrollment" GROUP BY "accessStatus";
   ```
   *Kỳ vọng:* đủ 3 cột, đủ 2 index, toàn bộ `Enrollment` hiện có mang `accessStatus = 'ACTIVE'`.
3. *(Khuyến nghị tùy chọn)* Chạy khối SQL bật RLS ở Mục 3.2 sau khi kiểm tra không có dịch vụ nào dùng Supabase `anon` key đọc trực tiếp bảng `public`.

### Bước C — Gộp nhánh & Triển khai Vercel
1. Gộp PR `feat/lms-3.1-ux-qa` vào `main` trên GitHub.
2. Chờ cả 2 dự án Vercel tự triển khai xong và chuyển trạng thái **`Ready`**:
   - Backend: `tq-academy-bhx2` (`https://tq-academy-bhx2.vercel.app`)
   - Frontend: `tq-academy` (`https://www.tqacademy.click` & `https://lms.tqacademy.click`)

### Bước D — Kiểm tra sau triển khai (Post-Deploy Smoke Checklist — 10 điểm)
1. **Storefront (`www.tqacademy.click`):** Mở `/` và `/academy` (`HTTP 200`), giữ nguyên logo màu gốc & 8 icon lối tắt cam nhạt, nút `Vào cổng LMS` trỏ đúng `https://lms.tqacademy.click/dashboard`.
2. **SSO & Đăng nhập (`lms.tqacademy.click`):** Đăng nhập Admin/Giảng viên/Học viên kiểm tra cookie `tq_session` (`HttpOnly`, `Secure`, `Domain=.tqacademy.click`) và đồng bộ 2 domain.
3. **Admin Portal:** Mở `/dashboard` (4 KPI Duotone + Lịch hôm nay), `/dashboard/admin/analytics` (biểu đồ SVG + xuất CSV), `/dashboard/admin/settings?tab=ai` (cờ AI vẫn đang **TẮT**, bảng 7 ngày tải `200`).
4. **Teacher Portal:** Mở `/dashboard`, `/dashboard/instructor/grading` (Rubric quick-select), `/dashboard/instructor/exams` (`+ Chọn từ ngân hàng`, tab chấm thi).
5. **Student Portal:** Mở `/dashboard`, `/dashboard/learn/<courseId>` (nội dung sạch không lộ HTML `<p>`, breadcrumb `Phòng học bài giảng`), `/dashboard/exams` (`Xem lại kết quả`), `/dashboard/grades`, `/dashboard/certificates`.
6. **Kiểm tra thu hồi mềm (trên 1 tài khoản test, KHÔNG thử trên học viên thật):** Chuyển tài khoản test Học viên → Khách → xác nhận mất quyền LMS tức thì (`403`), kiểm tra nhãn `Đã lưu lịch sử`, thử bấm xóa tài khoản phải báo chặn `409`, sau đó cấp khóa lại xác nhận khôi phục đúng mã HV 6 số & tiến độ/điểm cũ.
7. **Mobile Responsive & Dark Mode:** Kiểm tra nhanh trên điện thoại (`390px`) và bật/tắt Dark Mode không vỡ chữ/tràn ngang.
8. **Giám sát lỗi 15 phút đầu:** Xem **Vercel Runtime Logs** (`tq-academy-bhx2` và `tq-academy`) xác nhận `0` lỗi `500` hoặc lỗi Prisma `P2022`.

---

## 6. Chiến lược Rollback An toàn (ĐÃ SỬA — Cấm hạ cấp Backend về 3.0 `75a9f03`)

> **QUY TẮC BẮT BUỘC:** **KHÔNG ĐƯỢC quay lại (rollback) Backend về bản LMS 3.0 (`75a9f03`)** sau khi LMS 3.1 đã triển khai hoặc đã có bất kỳ bản ghi `Enrollment.accessStatus = 'REVOKED'` nào. Lý do:
> 1. Backend 3.0 (`75a9f03`) **không lọc `accessStatus = 'ACTIVE'`** → nếu chạy lại Backend 3.0, toàn bộ tài khoản đã thu hồi quyền học (`REVOKED`) sẽ bị **tái cấp quyền truy cập trái phép**!
> 2. Backend 3.0 (`75a9f03`) **vẫn còn cơ chế xóa cứng `deleteMany`** khi chuyển Khách / xóa tài khoản → gây nguy cơ **mất vĩnh viễn lịch sử học tập & thanh toán**.

### 3 phương án khôi phục an toàn được phép sử dụng
1. **Sự cố chỉ nằm ở giao diện (Frontend UI):** Revert riêng commit giao diện hoặc Promote bản Frontend ổn định trên Vercel, **GIỮ NGUYÊN Backend 3.1** (API 3.1 tương thích ngược 100% với Frontend 3.0, mọi lớp bảo vệ `REVOKED` và chống xóa tài khoản vẫn nguyên vẹn).
2. **Sự cố ở Backend 3.1 (ưu tiên số 1 — Forward-Fix):** Bật tạm **Chế độ Bảo trì Web (`maintenance_mode`)** nếu cần, tạo nhánh hotfix vá tiến trực tiếp từ bản 3.1 (bảo toàn 100% lọc `accessStatus = 'ACTIVE'`, soft-revoke và chặn `DELETE /api/admin/users/:id`) rồi triển khai bản vá mới thay vì quay lùi về 3.0.
3. **Hủy hoàn toàn đợt phát hành (chỉ khi xảy ra lỗi nghiêm trọng ngay lúc cutover):** Bật `maintenance_mode` → khôi phục toàn bộ **Snapshot Supabase trước giờ phát hành** (chấp nhận quay về đúng thời điểm sao lưu trước deploy) → sau đó mới đưa ứng dụng về `75a9f03`. **Tuyệt đối KHÔNG chạy `ALTER TABLE "Enrollment" DROP COLUMN "accessStatus"`** trên dữ liệu đang vận hành có bản ghi `REVOKED`.
4. **Tắt khẩn cấp AI:** Tắt công tắc tổng trong `Admin → Cài đặt hệ thống → Trợ lý AI` (áp dụng ngay lập tức, không cần deploy lại).
