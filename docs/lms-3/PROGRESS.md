# TQ Academy LMS 3.0 & 3.1 — Tiến độ Thực thi (PROGRESS)

- **Production hiện hành (LMS 3.0):** `origin/main` tại `75a9f03` (PR #4 đã gộp, Vercel FE/BE `success`, Supabase PostgreSQL đã chạy migration 3.0).
- **Nhánh Preview (LMS 3.1 – UX & QA + Final Release Gate):** `feat/lms-3.1-ux-qa` ([PR #5](https://github.com/tqacademysupport/tq-academy/pull/5), tách từ `75a9f03`, **chưa gộp `main` / chưa chạy migration Production / chưa deploy 2 domain chính thức**).
- **Quy tắc chuyển gate:** Chỉ chuyển gate phụ thuộc khi gate tiền đề `PASS`; mọi kiểm thử chạy thực tế trên nhánh tích hợp; không đụng `main` hay DB production trước khi chủ dự án duyệt.

## Nhật ký LMS 3.1 — Professional UX & Quality Assurance (2026-12-21)

### Wave 1 (`bb68355`) + Wave 2 & Visual Polish (Preview Final trên `feat/lms-3.1-ux-qa`)
- **Xác minh Production chỉ đọc:** Khẳng định `www.tqacademy.click`, `lms.tqacademy.click`, `tq-academy-bhx2.vercel.app` chạy đúng `75a9f03` (HTTP 200 các trang & API public, HTTP 401 đúng quyền cho API LMS 3.0); đồng bộ `RELEASE-NOTES.md` mà không chạy lại migration hay deploy ngoài phạm vi.
- **Data (`20261221153000_lms31_enrollment_soft_revoke`):** Thêm 3 cột cộng dồn trên `Enrollment` (`accessStatus`, `revokedAt`, `revokedReason`) + 2 index trên cả `schema.prisma` và `schema.postgresql.prisma` (khớp 100%) + SQL PostgreSQL idempotent + test `lms31-soft-revoke-migration.test.ts` PASS.
- **Backend (Soft Revocation Học viên → Khách + mở rộng API 3.1):**
  - Chuyển toàn bộ nhánh thu hồi học viên/chuyển sang `GUEST` sang thu hồi mềm (`accessStatus = 'REVOKED'`, `ClassEnrollment.status = 'REVOKED'`), bảo toàn 100% lịch sử đơn hàng, tiến độ, bài nộp, điểm Rubric, `GradeHistory`, `ExamAttempt`, chứng chỉ & `StudentProfile` (mã HV 6 chữ số), đồng thời khóa 403 ngay toàn bộ quyền học/thi/bài tập và tự tái kích hoạt nguyên vẹn khi cấp khóa lại (`npm run test:lms31:guest` PASS).
  - Bổ sung tương thích ngược: `trends[]` trên `/api/analytics/overview`, `GET /api/admin/ai/usage?days=7`, `assignment.rubric`/`maxAttempts`/`version`/`submissionHistory` trên `/api/academic/assignments/:id`, `latestSubmittedAttemptId`/`attempts[]` (ẩn điểm chưa công bố) trên `/api/my/exams`.
  - **Kết quả kiểm thử Backend cuối:** `npx tsc --noEmit` (0 lỗi) + **25/25 bộ test PASS** (exit 0).
- **Frontend (8 hạng mục UI/UX & 2 vòng tự soi ảnh trực quan):**
  - Vá Cookie SSO (`credentials: 'include'`) cho 28 tệp Dashboard/helper cũ; chuẩn hóa token `--lms-*` & Light/Dark parity trong `globals.css`.
  - Xây dựng bộ 36+ icon SVG Duotone 2 lớp + 8 hình minh họa KPI (`DuotoneIcon.tsx`); tái thiết kế Sidebar 3 Portal, `AdminCommandCenter`, Teaching Workspace + chip Rubric Quick-Select + nút `AI gợi ý giáo án`, Assessment Center (`QuestionBankPickerModal`, phúc khảo câu tự chấm & `AssessmentAuditLog`), Student Dashboard + Phòng thi (`Xem lại kết quả`) + Bài tập (Rubric & lịch sử phiên bản) + Phòng học + Learning Analytics (biểu đồ SVG `TrendChart` & `CourseGroupChart`) + `AiFeatureFlagsCard` (bảng 7 ngày).
  - **2 vòng kiểm thử giao diện trình duyệt không đầu (22 ảnh Desktop `1440px` / Mobile `390px`, Light & Dark, 100% Cookie-only không `localStorage.tq_token`):** Vòng 1 phát hiện và sửa 6 lỗi thị giác (HTML thô `<p>` ở phòng học, trùng tiền tố `Chương`/`Bài`, breadcrumb `/dashboard/learn/*`, trục tung SVG Analytics bị lặp/lẻ, cột giờ học xuống 2 dòng ở Admin, hover tab Settings bị chữ trắng trên nền sáng). Vòng 2 chụp kiểm chứng lại 22/22 màn hình: `overflowCount = 0`, `pageErrorCount = 0`, `consoleErrorCount = 0`, `cookieOnlyConfirmed = true`.
  - **Kết quả Build Frontend cuối:** `npx tsc --noEmit` (0 lỗi) + `npm run build` (**51/51 trang**, 0 lỗi).
- **Đối chiếu 70/70 tiêu chí Master Blueprint 3.0 & kiểm toán trước phát hành (2026-12-21 16:25 +07:00):**
  - **Phân loại 3 nhóm minh bạch (`docs/lms-3/TEST-MATRIX.md`):** **64/70 PASS hoàn toàn** + **6/70 PASS có giới hạn môi trường** (`G1-05`, `G4-06`, `G10-01`, `G10-02`, `E08`, `E10`) + **12/12 LMS 3.1 PASS** + tách riêng **5 hạng mục chưa chạy tích hợp hạ tầng ngoài/Production** (SMTP thật, Google OAuth thật, LLM key ngoài, SQL LMS 3.1 trên Supabase Production, SePay tiền thật & deploy Production).
  - **Kiểm thử PostgreSQL cô lập (7/7 PASS trên engine PostgreSQL `PGlite` dựng đủ 90 bảng của `75a9f03`):** chạy lại SQL 3.0 idempotent, chạy SQL LMS 3.1 2 lần idempotent, xác minh bảo toàn 12 bảng khi thu hồi mềm, tái kích hoạt giữ mã 6 số & giữ `ClassEnrollment` cũ `REVOKED`, kiểm thử Rollback SQL + chạy lại 0 mất dữ liệu, kiểm thử bật RLS defense-in-depth trên `90/90` bảng `public`.
  - **Vá 4 lỗ hổng sâu phát hiện khi rà soát trước phát hành:** (1) chặn `DELETE /api/admin/users/:id` trả `409 USER_HAS_PROTECTED_HISTORY` khi có `CourseOrder`/`Order`/ghi danh/bài nộp/lượt thi/chứng chỉ/điểm danh + chặn tự xóa/Admin cuối cùng (và hiển thị đúng thông báo lỗi trên `admin/users/page.tsx`), (2) không tự lật `ClassEnrollment` cũ từ `REVOKED` sang `ACTIVE` khi tái kích hoạt để tránh vượt sĩ số `maxStudents`, (3) lọc `accessStatus: 'ACTIVE'` trên `GET /api/cart`, (4) chặn `PUT /api/enrollments/progress` (`409`) trên ghi danh đã thu hồi.
- **Final Release Gate trên PR #5 (2026-12-21 17:00 +07:00):**
  - **Hạ tầng Vercel Preview + test PostgreSQL (`LMS31-INFRA-01`):** Xác minh thực tế và báo cáo trung thực **`BLOCKED`** (Vercel Git Integration hiện chỉ deploy `main`, chưa có DB PostgreSQL Staging/Preview riêng biệt & chưa có `.github/workflows` CI).
  - **Kiểm thử E2E liền mạch (`npm run test:lms31:e2e`, PASS 5/5) & phát hiện sửa 2 lỗi thật:**
    1. Sửa `GET /api/courses` & `/api/courses/:id` nhận diện phiên Cookie `tq_session` (`res.locals.userId`, kèm `Vary: Authorization, Cookie`) + tách scope cache `useCourses.ts` → khôi phục nút **`Vào phòng Meet`** (Teacher Portal) & **`Vào lớp trực tuyến`** (Student Portal) dưới phiên Cookie-only SSO trong khi vẫn ẩn `meetLink` với Khách/tài khoản bị thu hồi.
    2. Sửa `fulfillCourseOrderInTx` & `approveCourseOrderInTx` luôn gọi `promoteGuestAfterGrant(tx, order.userId)` để cấp và đồng bộ mã HV 6 số ngay khi mua khóa lần đầu.
  - **Kiểm thử RLS đa vai trò thực tế (`PG-7` PASS):** `SET LOCAL ROLE anon` & `authenticated` đọc 0 dòng trên 10 bảng nhạy cảm (bị chặn `42501` khi `INSERT`) trên 90/90 bảng PostgreSQL sau khi bật RLS; `app_backend` (`BYPASSRLS`) đọc/ghi 100%.
  - **Sửa chính sách Rollback (`RELEASE-NOTES.md` Mục 6):** **CẤM TUYỆT ĐỐI** rollback Backend về LMS 3.0 (`75a9f03`) sau khi đã có thu hồi mềm vì 3.0 bỏ qua `accessStatus = 'REVOKED'` và còn nhánh xóa cứng; chỉ cho phép rollback UI Frontend, hotfix forward trên Backend 3.1 hoặc khôi phục snapshot DB + mã nguồn đồng thời trong cửa sổ bảo trì.
  - **Tinh chỉnh UI Teacher & Student Portal (chụp xác minh lại 22 ảnh):** Teacher Portal hiển thị rõ nút **`Vào phòng Meet`** cạnh `Chi tiết lớp & điểm danh` (Light + Dark); Student Portal gỡ card lịch trùng lặp, hiện thanh **`Tiến độ khóa học`**, phân tách rõ **`Vào lớp trực tuyến`** vs **`Tiếp tục bài học`** và giữ **`Báo lịch không phù hợp`**.
  - **Kết quả xác minh cuối cùng:** **26/26 bộ test Backend PASS** (`exit 0`) + **7/7 PostgreSQL PGlite PASS** + Frontend **51/51 trang 0 lỗi** + lập kế hoạch **LMS 3.2 – Advanced Learning Experience** (`docs/lms-3/LMS-3.2-PLAN.md`).
- **Giai đoạn 1 — Mở khóa Môi trường Nghiệm thu Staging/Preview & CI (2026-12-21 18:10 +07:00):**
  - **GitHub Actions CI (`.github/workflows/ci.yml`):** Đã kích hoạt và **XANH 3/3 job** trên PR #5 (`Backend Typecheck & 26 Suites`, `PostgreSQL 16 Migration, Soft-Revoke & Multi-Role RLS`, `Frontend Typecheck & Production Build`).
  - **Supabase Staging tách biệt (`tq-academy-staging` · `wmfcnikhnuzjnqwnkzaf`, vùng `ap-northeast-2`, gói Free `$0/tháng`):** Đã đồng bộ `90/90` bảng, chạy idempotent SQL 3.0 & 3.1, kiểm thử `test:lms31:pg-rls` trực tiếp trên Supabase Staging (`PG-1..PG-7` PASS, RLS đa vai trò `anon`/`authenticated`/server-side trên `90/90` bảng), nạp dữ liệu tổng hợp `@tqacademy.test` (`seed:staging`, 0 dữ liệu học viên thật).
  - **Vercel Preview FE & BE cô lập 100% (`TOTAL_OVERLAP=0`):** Khóa 4 biến email/admin Production về riêng `production`; tạo mới toàn bộ biến phạm vi `preview` (`DATABASE_URL`/`DIRECT_URL` trỏ Staging, `JWT_SECRET`/`CRON_SECRET`/`SEPAY_WEBHOOK_API_KEY` riêng, tắt Resend/SMTP/Telegram/Google OAuth/Turnstile/PayOS/SePay live, `NEXT_PUBLIC_DUAL_SURFACE=false`, `NEXT_PUBLIC_SITE_MODE=all`); Preview FE (`https://tq-academy-git-feat-lms-31-ux-qa-tq-academy.vercel.app`) & Preview BE (`https://tq-academy-bhx2-git-feat-lms-31-ux-qa-tq-academy.vercel.app`) đều `READY`.
  - **Kiểm thử tích hợp sống trên Preview (`LIVE-1..LIVE-4` PASS):** Xác minh Cookie-only 4 vai trò (cookie host-only không dính `.tqacademy.click`), Production từ chối JWT Preview (`403`), Teacher & Student nhận đúng `meetLink`, Guest bị ẩn `meetLink`, thanh toán live tắt (`sepayEnabled=false`, `payosEnabled=false`), thu hồi mềm `Student → Guest` chặn cookie cũ `403` tức thì, chặn xóa `409 USER_HAS_PROTECTED_HISTORY`, cấp lại khóa khôi phục đúng mã `300001` & 100% tiến độ, và Production `tq-academy-bhx2.vercel.app` giữ nguyên 100%. **`LMS31-INFRA-01 = PASS`, 0 hạng mục `BLOCKED`.** Sẵn sàng chờ chủ dự án đăng nhập nghiệm thu 3.1 trên link Preview trước khi khởi chạy LMS 3.2 Wave 1.

---

## Bảng tổng hợp G0–G11 (LMS 3.0 Foundation — đã hợp nhất vào `main` `75a9f03`)

| Gate | Tên giai đoạn | Phụ thuộc | Trạng thái | Checkpoint Commit | Ghi chú thực tế |
|---|---|---|---|---|---|
| **G0** | Khảo sát & bảo toàn phiên bản cũ | — | **PASS** | `7d9a2e2` (+ hồ sơ G0) | Đã đối chiếu 51 route, 85 model Prisma, chạy 17 bộ test (15 PASS, 2 test cũ lệch seed/SePay đã phân loại rõ), khởi tạo trọn bộ `docs/lms-3/`. |
| **G1** | Hai domain & danh tính thống nhất | G0 | **PASS** | `7d9a2e2` + G11 | Hybrid Cookie SSO `tq_session` (`HttpOnly; SameSite=Lax; Secure`; `Domain=.tqacademy.click`), `POST /api/auth/logout`, `SurfaceLink` 9/9 trỏ thẳng `lms.tqacademy.click`, chống open redirect & replay (`test:session-cookie`, `test:step7`, `test:lms3:g11` PASS). |
| **G2** | UI System, điều hướng & 3 Portal Dashboard | G0, G1 | **PASS** | `1aa836e` + G11 | 3 Portal tách biệt, Breadcrumb + `Ctrl+K` (đã sửa chống xuống dòng topbar), 4 KPI học vụ Admin B4, Teacher Workspace, Student Dashboard; kiểm tra trực tiếp trình duyệt 3 vai trò 0 lỗi tràn ngang & chụp ảnh đối chiếu. |
| **G3** | Tuyển sinh, quyền học & vận hành lớp (2.0) | G1, G2 | **PASS** | `bb049ef` + G11 | X01–X05, G3-06, G3-07 PASS (`test:v2-wave1`, `test:step3:sepay`); B01–B02 kiểm chứng thực tế trên Storefront & Giỏ hàng (0 ₫, không chọn ca khi mua). |
| **G4** | Chương trình đào tạo & giảng dạy theo buổi | G3 | **PASS** | `1aa836e` + G11 | H01, G4-02..G4-06 PASS (`test:v2-wave23`, `test:p02`, `test:p03`, `test:step2`, `test:step4`, `test:lms3:g11` xác nhận `lastPositionSec` lưu & khôi phục). |
| **G5** | Bài tập, dự án, Rubric & sổ điểm 3.0 | G4 | **PASS** | `c4d4901` | Rubric CRUD (`409 RUBRIC_IN_USE`), chấm 2 cột + nháp/công bố, `GradeHistory`, sổ điểm trọng số tách `null` vs `0`, xuất CSV UTF-8 BOM, học viên xem Rubric (`test:lms3:g5` 6/6 PASS + kiểm UI thực tế). |
| **G6** | Assessment Center: Ngân hàng câu hỏi & đề thi | G4 | **PASS** | `c4d4901` | Ngân hàng 6 dạng câu hỏi + import từng dòng, rút câu ngẫu nhiên (`400 INSUFFICIENT_QUESTIONS`), xem trước học viên, đóng băng `snapshotJson` khi `PUBLISHED` (`test:lms3:g6g7` PASS + kiểm UI thực tế). |
| **G7** | Phòng thi, chấm thi & công bố kết quả | G5, G6 | **PASS** | `c4d4901` | Phòng thi giữ thứ tự/hạn server, chống lộ đáp án, `revision` conflict, nộp idempotent, tự chấm 4 dạng + chấm tự luận `AuditLog` + stress 25 lượt đồng thời 0 lỗi (`test:lms3:g6g7` 8/8 PASS + kiểm UI phòng thi thực tế). |
| **G8** | Student Portal hoàn chỉnh & chứng chỉ | G4, G5, G7 | **PASS** | `7887869` | `completionRule` thật (bài học, chuyên cần, điểm TB, đề bắt buộc), báo thiếu từng tiêu chí (`COMPLETION_CRITERIA_NOT_MET`), tương thích ngược Step 8, không cấp trùng (`test:lms3:g8g9` + `test:step8` PASS + kiểm UI thực tế). |
| **G9** | Learning Analytics & báo cáo vận hành | G3–G8 | **PASS** | `7887869` | Analytics 3 vai trò khớp số seed tính tay (75% / 66.67% / TB 4.0 tách nháp / 50% / câu khó 0%), tôn trọng `0` vs `null`, cô lập lớp 403, xuất CSV có BOM & chống injection (`test:lms3:g8g9` PASS + kiểm UI thực tế). |
| **G10** | AI & công nghệ giáo dục mở rộng | G4, G5–G7 | **PASS** | `7887869` | AI Tutor trích nguồn + khóa `403 EXAM_IN_PROGRESS` khi đang thi, AI Teacher Assist chỉ bản nháp (`AI_DRAFT`), feature flags mặc định TẮT, quota + `AiUsageLog`, fallback an toàn (`test:lms3:g10` 8/8 PASS); H5P/SCORM/PWA đánh giá `DEFERRED`. |
| **G11** | Kiểm thử toàn hệ thống, hiệu năng & bàn giao | G0–G9, G10 | **PASS** | *(G11 Final)* | **23/23 bộ kiểm thử Backend PASS** (gồm `test:lms3:g11` E01–E06, bảo mật & đo độ trễ p95 < 18ms local), dựng Frontend **51/51 trang 0 lỗi**, kiểm thử trình duyệt thực tế 3 vai trò + chụp ảnh nghiệm thu, đẩy Preview PR #4 sẵn sàng duyệt GO/NO-GO. |

---

## Nhật ký Checkpoint

### Checkpoint G11 — Nghiệm thu Toàn hệ thống, Bảo mật, Hiệu năng & Kiểm thử Trình duyệt 3 Vai trò (2026-12-21 04:36 +07:00)
- **Kiểm thử tự động toàn cục (23/23 bộ Backend PASS, exit 0):**
  - Toàn bộ 17 bộ hồi quy 2.0 (`auth`, `google`, `query-options`, `session-cookie`, `sepay`, `v2-wave1`, `v2-wave23`, `p01b`, `p02`, `p03`, `step2`, `step3:sepay`, `step4`, `step5`, `step6`, `step7`, `step8`) + `lms3-migration` + 5 bộ LMS 3.0 (`test:lms3:g5`, `test:lms3:g6g7`, `test:lms3:g8g9`, `test:lms3:g10`, `test:lms3:g11`) đều **PASS 100%**.
- **Đo hiệu năng local thực tế (`test:lms3:g11`, SQLite cô lập):**
  - `GET /api/analytics/overview`: `p50=8.4ms, p95=16.5ms`
  - `GET /api/admin/schedules/:id/gradebook`: `p50=4.9ms, p95=17.3ms`
  - `GET /api/admin/question-bank`: `p50=4.2ms, p95=4.9ms`
  - `GET /api/my/grades`: `p50=4.0ms, p95=4.2ms`
  - `GET /api/my/exams`: `p50=3.7ms, p95=5.4ms`
- **Kiểm thử trình duyệt thực tế (Storefront + Admin + Teacher + Student trên DB QA cô lập):**
  - Xác nhận Storefront giữ nguyên 8 icon lối tắt cam nhạt, Giỏ hàng hiển thị 0 ₫ chính xác, không cho chọn ca khi mua.
  - Xác nhận Admin Overview (4 KPI học vụ B4), Learning Analytics (6 KPI + tiến độ theo khóa + CSV), Cài đặt AI Feature Flags, Điều kiện hoàn thành khóa học; Teacher Grading 2 cột + Rubric + Sổ điểm + Assessment Center 3 tab; Student Dashboard + Bảng điểm Rubric + Phòng thi trực tuyến (đếm giờ, huy hiệu Đã lưu, bảng lưới câu hỏi, gắn cờ) + Chứng nhận + Phòng học bài giảng & AI Tutor.
  - Phát hiện và sửa trực tiếp 2 lỗi thẩm mỹ khi soi ảnh thực tế: (1) nút `Điều hướng nhanh Ctrl K` trên Topbar bị xuống dòng ở 1280px → sửa thành 1 dòng gọn `Đi nhanh Ctrl K` (`whitespace-nowrap shrink-0` trong `PortalCommandBar.tsx`), (2) dấu `/ 5` trong `GradingWorkspace.tsx` xuống dòng → thêm `whitespace-nowrap`.
- **Dựng bản cuối:** Frontend `npx tsc --noEmit` (0) + `npm run build` (**51/51 trang, 0 lỗi**); đã đẩy nhánh Preview `feat/tq-3.0-phase-1` ([PR #4](https://github.com/tqacademysupport/tq-academy/pull/4)), **KHÔNG đụng `main` và DB production**.

### Checkpoint Wave 3 — G8 Completion/Certificates, G9 Learning Analytics & G10 AI Copilot (2026-12-21 04:24 +07:00)
- **Phạm vi:** Backend dựng `lms3AnalyticsAndCompletionRoutes.ts` (G8 + G9) và `lms3AiRoutes.ts` (G10) + 2 bộ test `lms3-g8-g9-analytics.test.ts` (9 PASS) & `lms3-g10-ai.test.ts` (8 PASS). Frontend dựng `CompletionRuleModal.tsx`, nâng cấp `certificates/page.tsx`, viết lại `admin/analytics/page.tsx` cho 3 vai trò, bổ sung `CourseAiTutorPanel.tsx`, `TeacherAiDraftButton.tsx` và `AiFeatureFlagsCard.tsx`.
- **Tích hợp QA do Main trực tiếp rà & sửa trước checkpoint:**
  - Truyền `courseId`, `assignmentTitle`, `submissionSnippet`, `rubricCriteria` từ `InstructorGradingPage` → `GradingWorkspace` → `TeacherAiDraftButton`; đồng bộ tham số `topic`/`instruction`, response `suggestedFeedback` và `questionType` alias giữa BE & FE.
  - Sửa `CompletionRuleModal.tsx` gửi `null` khi bỏ trống/nhập `0` để không làm khóa `SELF_PACED` (không có buổi điểm danh) bị đánh trượt nhầm; sửa `AiFeatureFlagsCard.tsx` không gửi `null` cho hạn mức ngày.
- **Lệnh xác minh thực tế (Main tự chạy lại sau khi sửa tích hợp):**
  - `backend`: `npx tsc --noEmit` (0), `test:lms3:g8g9` (0, 9 PASS), `test:lms3:g10` (0, 8 PASS), `test:step8` (0).
  - `frontend`: `npx tsc --noEmit` (0), `npm run build` (0, 51/51 trang).
- **Quyết định chuyển bước:** **G8, G9, G10 PASS** về API/logic/build → chuyển sang **G11** (chạy toàn bộ hồi quy + E2E tích hợp `E01–E06` & bảo mật `G1-03`/`G1-04`, khởi chạy local trên DB thử nghiệm riêng để kiểm thử giao diện thực tế Desktop `1280px` + Mobile `390px` cho cả **Admin, Teacher, Student**, chụp ảnh bằng chứng, đẩy Preview PR #4 và gửi báo cáo GO/NO-GO).

### Checkpoint Wave 2 — G5 Rubric/Gradebook & G6–G7 Assessment Center / Exam Room (2026-12-21 04:14 +07:00)
- **Phạm vi:** Backend dựng trọn bộ `lms3RubricRoutes.ts` & `lms3AssessmentRoutes.ts` + 2 bộ test `lms3-g5-rubric-gradebook.test.ts` (6 PASS) và `lms3-g6-g7-assessment.test.ts` (8 PASS, gồm stress 25 lượt thi đồng thời). Frontend dựng Thư viện Rubric, Không gian chấm bài 2 cột, Xuất CSV sổ điểm, Bảng điểm học viên xem Rubric, Assessment Center 3 tab và Phòng thi trực tuyến 5 dạng câu hỏi.
- **Tích hợp QA do Main trực tiếp rà & sửa trước checkpoint:**
  - Parse `RubricCriterion.levels` từ JSON string thành mảng; thêm `GET /api/admin/submissions/:id` để `GradingWorkspace` tải đầy đủ nội dung & lịch sử phiên bản nộp lại; đồng bộ `actorName`/`weightedTotal`/`maxAttempts`.
  - Đồng bộ `questionType` alias trong `studentSafeQuestion`, sửa `ExamGradingTab` gọi `GET /api/admin/exam-attempts/:id` và gửi đúng `grades[]` tới `PUT /api/admin/exam-attempts/:id/grade`, bổ sung trạng thái `GRADED`.
  - Sửa `ExamFormModal` gửi đúng enum `showExplanation` và mảng `drawRule[]`; sửa `QuestionBankTab` lọc `PUBLISHED/DRAFT/ARCHIVED` và đọc `importedCount`; sửa `GET /api/my/exams` lọc theo `scheduleId` lớp và ẩn điểm/đạt của lượt chưa công bố; sửa `exams/page.tsx` đọc `currentRevision` & hiển thị `manualFeedback`/`answerKey` khi đã công bố.
- **Lệnh xác minh thực tế (Main tự chạy lại sau khi sửa tích hợp):**
  - `backend`: `npx tsc --noEmit` (0), `test:lms3:g5` (0, 6 PASS), `test:lms3:g6g7` (0, 8 PASS gồm 25 lượt đồng thời), `test:step2` (0), `test:step5` (0), `test:v2-wave23` (0).
  - `frontend`: `npx tsc --noEmit` (0), `npm run build` (0, 51/51 trang).
- **Quyết định chuyển bước:** **G5, G6, G7 PASS** về API/logic/build → chuyển sang **Wave 3 song song (Backend + Frontend)** triển khai **G8 (Completion Rules & Chứng chỉ)**, **G9 (Learning Analytics 3 vai trò)** và **G10 (AI Copilot & đánh giá EdTech)**; kiểm thử UI trình duyệt thực tế cho toàn bộ màn hình chạy ở G11.

### Checkpoint Wave 1 — Schema G5–G10, G2 Dashboards & Regression 18/18 (2026-12-21 03:53 +07:00)
- **Phạm vi:** Data hoàn thiện migration cộng dồn `20261221040000_lms3_rubric_assessment_ai` (SQLite + PG idempotent, 5 bảng mới + cột/index mở rộng, 0 breaking change); Frontend hoàn thiện G2 (Admin Overview 4 KPI B4, Teacher Workspace, Student Dashboard, Cookie SSO `clientCache`/`useCourses`) và G4-04 (`lastPositionSec`); Main sửa 2 test baseline (`v2-wave23` scoped search ID, `p01b` SePay config).
- **Lệnh xác minh thực tế (Main tự chạy):**
  - `backend`: `npx prisma validate` (0), `npx tsx scripts/lms3-migration.test.ts` (0), `npx tsc --noEmit` (0), `test:session-cookie` (0), `test:v2-wave1` (0), `test:v2-wave23` (0), `test:p01b` (0), `test:step2` (0), `test:step5` (0), `test:step7` (0), `test:step8` (0).
  - `frontend`: `npx tsc --noEmit` (0), `npm run build` (0, 51/51 trang).
- **Quyết định chuyển bước:** Schema G5–G10 đã ổn định, chuyển sang **Wave 2 song song (Backend + Frontend)** triển khai trọn bộ **G5 (Rubric, Sổ điểm 3.0)** + **G6 & G7 (Ngân hàng câu hỏi, Đề thi snapshot & Phòng thi trực tuyến)**.

### Checkpoint G0 (2026-12-21 03:45 +07:00)
- **Base commit:** `7d9a2e2` (`feat/tq-3.0-phase-1`)
- **Phạm vi:** Nhập đặc tả chính thức `BLUEPRINT.md`, lập `CURRENT-STATE.md`, `UI-SPEC.md`, `DATA-MAP.md`, `API-CONTRACT.md`, `TEST-MATRIX.md`, `PROGRESS.md`, `RELEASE-NOTES.md`; chạy đủ 17 bộ test baseline + typecheck + build 51/51 trang.
- **Kết quả bắt buộc:** `G0-01` PASS, `G0-02` PASS, `G0-03` PASS, `G0-04` PASS.
- **Lệnh thực tế:**
  - `backend`: `npx tsc --noEmit` (0), `test:auth` (0), `test:google` (0), `test:query-options` (0), `test:session-cookie` (0), `test:sepay` (0), `test:v2-wave1` (0), `test:step2` (0), `test:step3:sepay` (0), `test:step4` (0), `test:step5` (0), `test:step6` (0), `test:step7` (0), `test:step8` (0), `test:p02` (0), `test:p03` (0), `test:v2-wave23` (1 — H01/H02 PASS, search test chưa lọc theo ID của test), `test:p01b` (fail assertion payos cũ sau khi nâng SePay).
  - `frontend`: `npx tsc --noEmit` (0), `npm run build` (0, 51/51 trang).
- **Quyết định chuyển bước:** **G0 PASS** → khởi chạy song song **Data** (additive migration G5–G10), **Frontend** (hoàn thiện G2 — 3 Portal Dashboard & UI System theo B3–B4) và **Backend** (hoàn thiện G1–G4 verification & fix 2 test baseline).
