# TQ Academy LMS 3.0 — Current State & G0 Baseline

- **Ngày khảo sát:** 2026-12-21
- **Repository:** `C:\Users\quan\Desktop\web tq\tq-p02`
- **Nhánh thử nghiệm (Preview):** `feat/tq-3.0-phase-1` (base `origin/main` `bb049ef`, checkpoint G1 mở đầu `7d9a2e2`, PR #4)
- **Hai domain chính thức (không tác động trước G11 GO):**
  - Storefront: `https://www.tqacademy.click` (`tqacademy.click` → 308 `www.tqacademy.click`)
  - LMS: `https://lms.tqacademy.click`
  - Backend API: `https://tq-academy-bhx2.vercel.app` (Supabase PostgreSQL)

## 1. Bản đồ Route Frontend (51 trang đã build 0 lỗi)

- **Storefront (12 trang công khai):** `/`, `/about`, `/academy`, `/academy/[id]`, `/cart`, `/checkout/result`, `/contact`, `/documents`, `/privacy`, `/terms`, `/verify`, `/verify/[code]`
- **Xác thực & dùng chung (6 trang):** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/sso`, `/maintenance`
- **Admin Portal (13 trang):** `/dashboard`, `/dashboard/admin/analytics`, `/dashboard/admin/blog`, `/dashboard/admin/certificates`, `/dashboard/admin/courses`, `/dashboard/admin/enrollments`, `/dashboard/admin/live-chat`, `/dashboard/admin/operations`, `/dashboard/admin/referrals`, `/dashboard/admin/schedules`, `/dashboard/admin/settings`, `/dashboard/admin/supports`, `/dashboard/admin/users`, `/dashboard/admin/vouchers`
- **Teacher Portal (3 trang riêng + màn dùng chung theo phạm vi lớp):** `/dashboard/instructor/schedule`, `/dashboard/instructor/grading`, `/dashboard/instructor/exams`, cùng `/dashboard/admin/schedules`, `/dashboard/admin/courses`, `/dashboard/attendance`, `/dashboard/recordings`, `/dashboard/documents`, `/dashboard/questions`, `/dashboard/notifications`
- **Student Portal (16 trang):** `/dashboard`, `/dashboard/my-courses`, `/dashboard/learn/[courseId]`, `/dashboard/schedule`, `/dashboard/assignments`, `/dashboard/exams`, `/dashboard/grades`, `/dashboard/certificates`, `/dashboard/recordings`, `/dashboard/documents`, `/dashboard/attendance`, `/dashboard/questions`, `/dashboard/orders`, `/dashboard/notifications`, `/dashboard/profile`, `/dashboard/affiliate`, `/dashboard/courses`, `/dashboard/blog`, `/dashboard/blog/[id]`

## 2. Cơ sở dữ liệu (85 model Prisma — đối chiếu 100% khớp 2 schema)

- `backend/prisma/schema.prisma` (SQLite local/test) và `backend/prisma/schema.postgresql.prisma` (PostgreSQL Supabase) giống nhau 100% ở phần model/index (chỉ khác datasource/generator).
- Đã có **17 migration SQLite** và **9 file SQL idempotent PostgreSQL** (mới nhất: `20261220153000_schedule_conflict_requests`).
- Đã có sẵn các nhóm bảng lõi: Identity (`User`, `Role`, `Permission`, `StudentProfile`, `TeacherProfile`, `AuthHandoffCode`), Commerce (`Course`, `CourseCategory`, `CartItem`, `CourseOrder`, `CourseOrderItem`, `Payment`, `Voucher`), Placement 2.0 (`Schedule`, `ClassSession`, `ScheduleSessionOverride`, `Enrollment`, `ClassEnrollment`, `ClassTransferLog`, `ScheduleConflictRequest`, `AbsenceRequest`), Teaching (`Chapter`, `Lesson`, `LessonProgress`, `StudyDocument`, `SessionRecording`, `SessionAttendance`, `SessionCompletion`), Assignments (`ClassAssignment`, `AssignmentSubmission`), Assessment (`QuestionCategory`, `Question`, `QuestionOption`, `Exam`, `ExamQuestion`, `ExamAttempt`, `AttemptAnswer`, `AssessmentAuditLog`), Certificates & Comms (`CourseCertificate`, `Announcement`, `UserNotification`, `NotificationRead`, `NotificationOutbox`, `EmailLog`, `Discussion`, `CourseReview`, `ActivityLog`).

## 3. Kết quả chạy Baseline thực tế (G0-02 & G0-04)

| Bộ kiểm thử | Lệnh | Exit Code | Kết quả thực tế |
|---|---|---:|---|
| Backend Typecheck | `npx tsc --noEmit` | 0 | PASS |
| Frontend Typecheck + Build | `npx tsc --noEmit && npm run build` | 0 | PASS (51/51 trang) |
| Auth Claims | `npm run test:auth` | 0 | PASS |
| Google OAuth | `npm run test:google` | 0 | PASS |
| Query Options | `npm run test:query-options` | 0 | PASS |
| Cookie SSO | `npm run test:session-cookie` | 0 | PASS (4/4 ca) |
| SePay Unit | `npm run test:sepay` | 0 | PASS |
| 2.0 Wave 1 (X01–X05 + KPI) | `npm run test:v2-wave1` | 0 | PASS toàn bộ X01–X05 |
| 2.0 Wave 2–3 (H01–H02 + Search) | `npm run test:v2-wave23` | 1 | **H01 & H02 PASS**; dòng 321 (search `TikTok`) FAIL vì `dev.db` đã có sẵn 2 khóa TikTok thật ngoài 2 khóa test tạo → sửa phạm vi lọc ID trong test, không che lỗi. |
| Step 2 (Curriculum, Docs, Grading) | `npm run test:step2` | 0 | PASS |
| Step 3 SePay Checkout/Webhook | `npm run test:step3:sepay` | 0 | PASS |
| Step 4 Notifications & Outbox | `npm run test:step4` | 0 | PASS |
| Step 5 Exams, Reviews, Q&A | `npm run test:step5` | 0 | PASS |
| Step 6 Storefront & Admin Ops | `npm run test:step6` | 0 | PASS |
| Step 7 Dual-Surface SSO | `npm run test:step7` | 0 | PASS |
| Step 8 Certificates & RBAC | `npm run test:step8` | 0 | PASS |
| P02 Class Teacher & DeliveryMode | `npm run test:p02` | 0 | PASS |
| P03 Course Orders & F01/F07 | `npm run test:p03` | 0 | PASS |
| P01B Legacy Baseline | `npm run test:p01b` | !=0 | FAIL tại dòng 122: test cũ kỳ vọng `{provider:'payos',enabled:false}` trong khi hệ thống đã nâng sang SePay (`provider:'sepay', activeProvider:'MANUAL'`). Cập nhật assertion cấu hình SePay trong G1. |

## 4. Phân tích khoảng trống (2.0 → 3.0 Master Blueprint)

- **Đã đạt từ 2.0 / GĐ1 mở đầu:** Phân tách 2 domain, `SurfaceLink` trỏ thẳng `lms.tqacademy.click`, Hybrid Cookie SSO `tq_session` + `/sso`, X01–X05, H01–H02, `LessonProgress` tách `SessionCompletion`, `NotificationOutbox` retry backoff, `CourseCertificate` cơ bản.
- **Cần nâng cấp để đạt chuẩn G2–G11:**
  1. **G2 (UI System & 3 Portal):** Chỉnh **Admin Overview** ưu tiên 4 KPI học vụ cần xử lý (chờ xếp lớp, phản hồi lịch mở, buổi thiếu link, đơn cần đối soát — bỏ đặt doanh thu làm trọng tâm LMS); nâng cấp **Teacher Workspace** (lịch hôm nay, bài chờ chấm, câu hỏi chưa trả lời, buổi thiếu link/học liệu) và **Student Dashboard** (buổi tiếp theo + nút Vào học làm trọng tâm); kiểm thử responsive 390–1920px & chụp ảnh đủ 3 vai trò.
  2. **G5 (Bài tập, Rubric & Sổ điểm 3.0):** Bổ sung bảng `Rubric`, `RubricCriterion`, `SubmissionRubricScore`, `GradeHistory`; UI quản lý Rubric + chấm bài 2 cột (đề/bài nộp + bảng Rubric bấm điểm + lưu nháp/công bố tách biệt + lịch sử sửa điểm có lý do) + xuất sổ điểm CSV đúng quyền.
  3. **G6 (Assessment Center — Ngân hàng câu hỏi & Đề thi):** Mở rộng `Question` (`courseId`, `tags`, `archivedAt`, `createdById`, `source`), `Exam` (`purpose`, `shuffleQuestions`, `shuffleOptions`, `showExplanation`, `drawRule`, `snapshotVersion`), hỗ trợ đủ 5 dạng câu hỏi (trắc nghiệm 1 đáp án, nhiều đáp án, đúng/sai, điền khuyết, tự luận/thực hành), rút đề ngẫu nhiên theo chủ đề/độ khó, xem trước như học viên và đóng băng snapshot câu hỏi khi đã có lượt thi.
  4. **G7 (Phòng thi, Chấm thi & Công bố):** Lưu `questionOrder` & `optionOrders` cố định theo attempt xuyên reload, cờ đánh dấu xem lại (`flagged`), trạng thái đồng bộ lưu/chưa lưu/mất mạng + retry không ghi đè phiên bản, chấm tự luận/rubric thủ công + công bố kết quả tách biệt điểm nháp + kiểm tải đồng thời 25+ attempt.
  5. **G8 (Student Portal & Chứng chỉ):** Hợp nhất 4 trạng thái placement, quy tắc hoàn thành cấu hình theo khóa (không tự bịa ngưỡng nếu chưa cấu hình), xem chi tiết Rubric/kết quả đã công bố.
  6. **G9 (Learning Analytics):** API & UI phân tích theo 3 vai trò (Admin / Teacher / Student): chuyên cần, nộp đúng hạn, tiến độ, điểm TB tách chưa chấm khỏi 0, câu hỏi khó, học viên cần hỗ trợ + drill-down + CSV export khớp tổng đối chiếu tính tay.
  7. **G10 (AI có kiểm soát):** `AiUsageLog` + feature flags trong `Setting`, **AI Tutor** (chỉ đọc học liệu thuộc khóa đã ghi danh, trích nguồn, chặn khi đang làm bài thi giới hạn, chống prompt injection) và **AI Teacher Assistant** (gợi ý câu hỏi/rubric/nhận xét ở trạng thái NHÁP chờ giảng viên duyệt), kèm fallback an toàn khi thiếu key/quá quota; báo cáo đánh giá H5P/SCORM/PWA.
  8. **G11 (E2E & Nghiệm thu):** Chạy đủ `E01–E10`, kiểm thử bảo mật, đo hiệu năng thực tế, chụp ảnh desktop + mobile cho 3 vai trò và tổng hợp báo cáo GO/NO-GO.
