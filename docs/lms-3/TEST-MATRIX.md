# TQ Academy LMS 3.0 & 3.1 — Bảng Đối Chiếu Đầy Đủ 70 Tiêu Chí Kiểm Thử (Master Blueprint 3.0 + LMS 3.1 QA)

> **Nguyên tắc nghiệm thu trung thực:** Chỉ đánh dấu `PASS` khi lệnh/kịch bản đã thực sự chạy trên bản tích hợp hiện tại (`feat/lms-3.1-ux-qa`) và có exit code / ảnh chụp / đối chiếu dữ liệu thực tế. Mọi phần phụ thuộc hạ tầng ngoài chưa chạy trực tiếp (SMTP thật, Google OAuth tương tác thật, gọi LLM có API key ngoài, chạy SQL LMS 3.1 trên Supabase Production) được ghi rõ giới hạn thay vì che giấu.
>
> **Ngày rà soát đầy đủ:** `2026-12-21` · **PR Preview hiện tại:** [PR #5](https://github.com/tqacademysupport/tq-academy/pull/5) (nhánh `feat/lms-3.1-ux-qa`, dựa trên Production `origin/main` `75a9f03`)  
> **Thư mục ảnh đối chiếu 22 màn hình + ảnh trước/sau 3 Portal (Cookie-only SSO, 0 `localStorage.tq_token`):** `screenshots-lms31/` (xem chi tiết tại `screenshots-lms31/report.json`).

---

## Phân loại chính xác 4 trạng thái nghiệm thu (PR #5 — Final Release Gate)

| Trạng thái | Phạm vi / Mã tiêu chí | Số lượng | Bằng chứng / Nguyên nhân rõ ràng |
|---|---|---:|---|
| **PASS** | `G0-01..04`, `G1-01..04`, `G2-01..05`, `X01..05`, `G3-06`, `G3-07`, `B01-B02`, `H01`, `G4-02..05`, `H02`, `G5-02..06`, `G6-01..06`, `G7-01..07`, `G8-01..05`, `G9-01..04`, `G10-03`, `G10-04`, `E01..07`, `E09` + `LMS31-GUEST-01..04`, `LMS31-E2E-01`, `LMS31-MEET-01`, `LMS31-STU-01`, `LMS31-RLS-01`, `LMS31-UX-01..08` | **64/70 Blueprint + 16/17 LMS 3.1** | Chạy thực tế trên nhánh PR #5: **26/26 bộ test Backend PASS**, **7/7 kịch bản PostgreSQL `PGlite` (gồm RLS đa vai trò `anon`/`authenticated`/`app_backend`) PASS**, Frontend **51/51 trang 0 lỗi**, kiểm thử trực quan 22 ảnh + ảnh trước/sau 3 Portal (`overflow=0`, `pageErrors=0`, `cookieOnlyConfirmed=true`). |
| **PASS có giới hạn** | `G1-05`, `G4-06`, `G10-01`, `G10-02`, `E08`, `E10` | **6/70 Blueprint** | Toàn bộ logic, phân quyền, bảo mật, migration PostgreSQL cô lập & bản dựng đạt 100%; phần phụ thuộc dịch vụ bên thứ ba/Production được tách rõ ở mục `NOT_RUN` & `BLOCKED` bên dưới. |
| **NOT_RUN** | 5 kiểm thử phụ thuộc hạ tầng ngoài/Production (chi tiết mục dưới) | **5 hạng mục** | SMTP/Resend gửi email thật (`G1-05`, `G4-06`), bấm Google OAuth thật (`G1-05`), gọi LLM bằng `GROQ_API_KEY` ngoài (`G10-01`, `G10-02` — cờ AI giữ **TẮT**), chạy SQL LMS 3.1 trực tiếp trên Supabase Production (`E08`), giao dịch SePay tiền thật & deploy Production 2 domain (`E10` — giữ nguyên chờ duyệt). |
| **BLOCKED** | `LMS31-INFRA-01` (Item A1 — Vercel Preview FE+BE nối PostgreSQL thử nghiệm riêng biệt + CI tự động trên PR) | **1 hạng mục hạ tầng** | **Nguyên nhân xác minh thực tế:** (1) Vercel Git Integration trên `tq-academy` & `tq-academy-bhx2` hiện chỉ deploy `main` (cả PR #4 và PR #5 không phát sinh Vercel Preview check/URL), (2) chưa có dự án PostgreSQL thử nghiệm riêng biệt (`DATABASE_URL` Preview) và chưa cài/đăng nhập Vercel CLI trên máy cục bộ, (3) kho chưa cấu hình `.github/workflows` CI. **Cách mở khóa:** Chủ dự án tạo 1 DB PostgreSQL thử nghiệm riêng (Supabase staging / Neon free), bật Preview Deployments & gắn biến môi trường **chỉ cho phạm vi Preview** trên 2 dự án Vercel (`tq-academy-bhx2` & `tq-academy`), tuyệt đối không dùng biến Production. |

**Bộ kiểm thử tự động Backend (`26/26` PASS, `exit 0`):** 17 bộ hồi quy 2.0 + `lms3-migration.test.ts` + `lms31-soft-revoke-migration.test.ts` + `test:lms3:g5`, `g6g7`, `g8g9`, `g10`, `g11` + `test:lms31:guest` + `test:lms31:e2e` + `npx tsc --noEmit` (0 lỗi).  
**Kiểm thử PostgreSQL cô lập (`7/7` PASS, `exit 0`):** Engine PostgreSQL `PGlite` dựng đủ 90 bảng của `75a9f03:schema.postgresql.prisma` + SQL 3.0 + SQL LMS 3.1 (2 lần idempotent) + thu hồi mềm 12 bảng + tái kích hoạt + rollback SQL + **kiểm thử RLS đa vai trò thực tế (`SET LOCAL ROLE anon / authenticated / app_backend`) trên 90/90 bảng**.  
**Build Frontend:** `npx tsc --noEmit` (0 lỗi) + `npm run build` (**51/51 trang**, 0 lỗi).

---

## Phần 1 — Đối chiếu đầy đủ 70/70 tiêu chí Master Blueprint 3.0

### Gate G0 — Khảo sát và bảo toàn phiên bản cũ (4 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 1 | `G0-01` | Bản đồ route, API, data, quyền, dependency và tệp nguồn thực tế | **PASS** | `docs/lms-3/CURRENT-STATE.md`, `docs/lms-3/DATA-MAP.md`, `docs/lms-3/API-CONTRACT.md` (51 route FE, 85+5 model Prisma). |
| 2 | `G0-02` | Xác định phiên bản code và kết quả baseline từ lệnh chạy thực tế | **PASS** | Đối chiếu Production `origin/main` `75a9f03` (PR #4, Vercel FE+BE `success`) và chạy đầy đủ 26/26 bộ test Backend + 51/51 trang Frontend. |
| 3 | `G0-03` | Cấu hình test tách production; dữ liệu giả lập và dọn/hoàn tác an toàn | **PASS** | Toàn bộ 26 script test & `seed-lms3-local-qa.ts` chạy trên bản sao SQLite cô lập trong `os.tmpdir()`, tự xóa sau khi chạy; 0 ghi vào Supabase production. |
| 4 | `G0-04` | Trạng thái thực tế X01–X05, H01–H02 và các thay đổi 2.0 | **PASS** | `npm run test:v2-wave1` (exit 0: X01–X05 PASS) & `npm run test:v2-wave23` (exit 0: H01–H02 + tìm kiếm có/không dấu PASS). |

### Gate G1 — Hai domain và danh tính thống nhất (5 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 5 | `G1-01` | Từ storefront bấm Vào LMS → domain LMS đúng màn hình; link mua khóa quay về storefront | **PASS** | Kiểm tra trực tiếp `01-storefront-desktop-light.png` & live `www.tqacademy.click` (`HTTP 200`); `SurfaceLink` 9/9 trỏ `lms.tqacademy.click`; `npm run test:step7` exit 0. |
| 6 | `G1-02` | Một tài khoản hợp lệ nhận đúng quyền trên cả hai domain, không tạo bản ghi trùng | **PASS** | `npm run test:session-cookie` (exit 0, 4/4) + `npm run test:step7` + `npm run test:lms3:g11` + kiểm thử đăng nhập Cookie-only (`tq_session`, không `localStorage.tq_token`) cho 3 vai trò (`02`–`22`). |
| 7 | `G1-03` | Học viên, giảng viên, học vụ và Admin chỉ thấy route, API, dữ liệu đúng quyền | **PASS** | `npm run test:p02`, `test:p03`, `test:step8`, `test:lms3:g11` (ma trận 403 Guest/Student/Instructor), `test:lms31:guest` (chặn Guest bị thu hồi trên mọi route học/thi/bài tập) đều exit 0. |
| 8 | `G1-04` | Đăng xuất/hết phiên, refresh và deep link đúng; không rò token hay open redirect | **PASS** | `npm run test:session-cookie` + `npm run test:step7` + `npm run test:lms3:g11` (chặn `https://evil.example` & `//evil.example`, chống replay handoff code, xóa cookie 2 scope khi logout) exit 0. |
| 9 | `G1-05` | Không hồi quy login, đăng ký, khôi phục mật khẩu và Google OAuth | **PASS*** | `npm run test:auth` (exit 0), `npm run test:google` (exit 0), `npm run test:p01b` (exit 0). *Ghi chú hạ tầng ngoài:* Google OAuth & SMTP mail chạy theo kiểm thử tích hợp/mock cục bộ, chưa bấm qua màn hình đăng nhập Google thật hay gửi email thật tới tài khoản ngoài. |

### Gate G2 — UI System, điều hướng và 3 Portal Dashboard (5 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 10 | `G2-01` | Sidebar, breadcrumb, topbar, tìm kiếm, thông báo, nhóm menu đúng vai trò; thu gọn & mobile | **PASS** | Nâng cấp `Sidebar.tsx` (icon SVG Duotone 2 lớp, thanh nhấn trái, tooltip khi thu gọn, mobile drawer hỗ trợ `Escape`), `PortalCommandBar.tsx` (`Ctrl+K` + breadcrumb chính xác cả `/dashboard/learn/*`); ảnh `02`, `04`, `09`, `13`, `15`. |
| 11 | `G2-02` | Viewport đọc tốt tiếng Việt, trạng thái và thao tác chính; không cuộn ngang toàn trang | **PASS** | Kiểm thử trực quan `1440x900` & `390x844` trên 22 màn hình (`overflowCount = 0`, `scrollWidth <= innerWidth` mọi ảnh `01`–`22`, tiếng Việt đầy đủ, `tabular-nums` đồng nhất). |
| 12 | `G2-03` | Focus, điều hướng bàn phím, tên truy cập, tương phản, Light/Dark, tải/trống/lỗi | **PASS** | Chuẩn hóa `globals.css` (`--lms-*` + whitelist Light Mode `.text-white`), `StateBlocks.tsx` (Skeleton/Empty/Error/403); đối chiếu Light vs Dark thực tế trên Admin (`02`/`03`, `05`/`06`), Teacher (`09`/`10`), Student (`13`/`14`) và sửa lỗi tương phản tab hover ở `admin/settings`. |
| 13 | `G2-04` | 4 thẻ KPI Admin lấy API thật theo quyền, bấm mở đúng danh sách lọc, tôn trọng giá trị 0 | **PASS** | `AdminCommandCenter.tsx` hiển thị 4 KPI học vụ B4 (kèm `<KpiIllustration />` Duotone, hiển thị rõ `0` thật, bấm mở `?tab=unassigned`, `?tab=conflicts`, `?tab=timetable`, `?status=NEEDS_REVIEW`); ảnh `02`/`03` + `test:v2-wave1` exit 0. |
| 14 | `G2-05` | Ảnh đối chiếu cùng dữ liệu & viewport cho Admin, Teacher, Student; icon đồng nhất; 0 nút chết | **PASS** | Bộ 22 ảnh chụp cùng DB QA cô lập (`02`–`22`), 36+ icon `<DuotoneIcon />` đồng bộ 3 Portal, 0 lỗi JS (`pageErrorCount = 0`, `consoleErrorCount = 0`). |

### Gate G3 — Tuyển sinh, quyền học và vận hành lớp 2.0 (8 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 15 | `X01` | Mua khóa khi đang xem ca K16; xác nhận thanh toán lặp → 1 quyền, 1 chờ xếp, không tự gán ca | **PASS** | `npm run test:v2-wave1` exit 0. |
| 16 | `X02` | Xếp lớp K15 nháp rồi công bố → Student không thấy lịch nháp; nhận đúng lịch & thông báo sau công bố | **PASS** | `npm run test:v2-wave1` exit 0. |
| 17 | `X03` | Học viên báo vướng lịch 2 lần & thử tự chuyển lớp → 1 OPEN duy nhất, giữ lớp cũ, API từ chối 403 | **PASS** | `npm run test:v2-wave1` exit 0. |
| 18 | `X04` | Học vụ chuyển lớp theo `effectiveDate` → sĩ số, lịch, quyền, log nhất quán; giữ bài/điểm/tiến độ | **PASS** | `npm run test:v2-wave1` exit 0. |
| 19 | `X05` | Lớp đích đầy / 2 học vụ tranh chỗ cuối → `409 CLASS_FULL`, giữ lớp cũ, không vượt sĩ số | **PASS** | `npm run test:v2-wave1` exit 0. |
| 20 | `G3-06` | Khóa `SELF_PACED` mở bài học ngay không vào hàng chờ xếp lớp live | **PASS** | `npm run test:v2-wave1` exit 0. |
| 21 | `G3-07` | Thanh toán đã thu nhưng cấp quyền lỗi vào đối soát (`NEEDS_REVIEW`); retry không thu lại tiền | **PASS** | `npm run test:v2-wave1` + `npm run test:step3:sepay` exit 0. |
| 22 | `B01-B02` | Lịch tham khảo không chọn ca khi mua; giỏ hàng hiển thị tạm tính & 0 ₫ chính xác | **PASS** | Kiểm chứng `01-storefront-desktop-light.png` (giữ 8 icon lối tắt cam nhạt, không chọn ca) + `npm run test:step6` exit 0. |

### Gate G4 — Chương trình đào tạo và giảng dạy theo buổi (6 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 23 | `H01` | Dời/hủy/bù 1 buổi học; các buổi khác giữ nguyên; UTC+7 & thông báo tính lại đúng | **PASS** | `npm run test:v2-wave23` exit 0 (H01 + T01–T02 PASS). |
| 24 | `G4-02` | Giảng viên mở buổi, điểm danh, đăng video & tài liệu chỉ trong lớp được phân công | **PASS** | `npm run test:p02` + `npm run test:step2` + `npm run test:v2-wave23` exit 0; deep-link `Chi tiết lớp & điểm danh` verified trên `09`/`10`. |
| 25 | `G4-03` | Học viên đúng lớp mở học liệu đã công bố; ngoài lớp/khóa (kể cả API trực tiếp) bị 403 | **PASS** | `npm run test:step2` + `npm run test:p03` + `npm run test:lms31:guest` exit 0. |
| 26 | `G4-04` | Lưu tiến độ bài giảng/video, tải lại & đổi thiết bị khôi phục đúng vị trí `lastPositionSec` | **PASS** | `npm run test:step2` + `npm run test:lms3:g11` exit 0; ảnh `16-student-learn-desktop-light.png` & `17-student-learn-mobile-light.png` hiển thị đúng `Tiếp tục từ 02:15` & tiến độ `1/2 (50%)`. |
| 27 | `G4-05` | Điểm danh, đơn xin vắng và học bù không tự đổi lớp trái quy tắc; giữ bộ lọc lịch | **PASS** | `npm run test:p02` + `npm run test:v2-wave1` exit 0. |
| 28 | `G4-06` | Nhắc trước 30 phút UTC+7; lỗi gửi lưu retry outbox, cùng sự kiện không gửi trùng | **PASS*** | `npm run test:v2-wave23` + `npm run test:step4` exit 0. *Ghi chú hạ tầng ngoài:* kiểm thử trên hàng đợi `NotificationOutbox` & cơ chế retry/dedup cục bộ, không phát email thật qua SMTP ngoài. |

### Gate G5 — Bài tập, dự án, Rubric và sổ điểm (6 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 29 | `H02` | Từ session tạo bài tập, công bố, học viên nộp, giảng viên chấm & công bố đúng lớp | **PASS** | `npm run test:v2-wave23` + `npm run test:step2` exit 0; ảnh `11`, `19`, `20`. |
| 30 | `G5-02` | Hạn nộp theo server; thử lại không tạo bản ghi nộp trùng | **PASS** | `npm run test:lms3:g5` exit 0 (Rubric CRUD, `409 RUBRIC_IN_USE`, giới hạn `maxAttempts`). |
| 31 | `G5-03` | Bài nộp mới lưu lịch sử phiên bản; giảng viên chấm đúng bản; học viên không sửa điểm | **PASS** | `npm run test:lms3:g5` exit 0 (`version` & `submissionHistory`, chặn nộp đè sau công bố, học viên 403 trên API chấm); UI `assignments/page.tsx` hiển thị lịch sử phiên bản & Rubric tiêu chí. |
| 32 | `G5-04` | Ẩn điểm nháp; cộng Rubric, trọng số, tách chưa chấm khỏi 0, làm tròn; lịch sử sửa điểm có lý do | **PASS** | `npm run test:lms3:g5` exit 0 (tổng Rubric làm tròn 2 chữ số, ẩn nháp ở `/api/my/grades`, ghi `GradeHistory`); ảnh `11-teacher-grading-desktop-light.png` & `20-student-grades-desktop-light.png`. |
| 33 | `G5-05` | Chuyển lớp giữ bài & điểm cũ; lớp mới không nhìn rò dữ liệu lớp khác | **PASS** | `npm run test:v2-wave1` (X04) + `npm run test:lms3:g5` (cô lập sổ điểm theo lớp) exit 0. |
| 34 | `G5-06` | Xuất sổ điểm CSV đúng quyền, khớp số liệu, không rò dữ liệu lớp/người khác | **PASS** | `npm run test:lms3:g5` exit 0 (UTF-8 BOM, chống CSV formula injection, 403 ngoài phạm vi). |

### Gate G6 — Assessment Center: Ngân hàng câu hỏi và đề thi (6 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 35 | `G6-01` | CRUD & lọc 5+ dạng câu hỏi trong ngân hàng; validate câu thiếu đáp án/cấu hình sai | **PASS** | `npm run test:lms3:g6g7` exit 0 (6 dạng câu hỏi, validate đáp án, lưu trữ, import lỗi từng dòng); ảnh `12-teacher-exams-desktop-light.png`. |
| 36 | `G6-02` | Tạo đề thủ công (chọn từ ngân hàng) & rút ngẫu nhiên; báo lỗi khi ngân hàng thiếu câu | **PASS** | `npm run test:lms3:g6g7` exit 0 (`draw-questions` & `400 INSUFFICIENT_QUESTIONS`); LMS 3.1 bổ sung `QuestionBankPickerModal.tsx` (`+ Chọn từ ngân hàng` nối `PUT /api/admin/exams/:id/bank-questions`). |
| 37 | `G6-03` | Xem trước đúng bố cục học viên; publish đúng lớp/window/quyền; ẩn đề nháp | **PASS** | `npm run test:lms3:g6g7` exit 0 (`preview` không lộ đáp án, lọc cửa sổ thời gian & lớp ở `/api/my/exams`); ảnh `12` & `18`. |
| 38 | `G6-04` | Sửa ngân hàng sau publish không làm sai đề/đáp án phiên bản đã thi (`snapshotJson`) | **PASS** | `npm run test:lms3:g6g7` exit 0. |
| 39 | `G6-05` | API Student không trả `answerKey`/lời giải sớm; truy cập chéo đề/lớp bị từ chối | **PASS** | `npm run test:lms3:g6g7` exit 0 + `npm run test:lms31:guest` exit 0. |
| 40 | `G6-06` | Đủ trạng thái `DRAFT/PUBLISHED/CLOSED/ARCHIVED`; gỡ công bố bảo toàn lượt đang làm | **PASS** | `npm run test:lms3:g6g7` exit 0 (chặn gỡ công bố khi có lượt `IN_PROGRESS`). |

### Gate G7 — Phòng thi, chấm thi và công bố kết quả (7 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 41 | `G7-01` | Chỉ người đủ quyền, đúng giờ & còn lượt mới bắt đầu; click đúp không nhân lượt | **PASS** | `npm run test:lms3:g6g7` exit 0 (tái sử dụng `IN_PROGRESS` còn hạn, kiểm lớp/cửa sổ/maxAttempts). |
| 42 | `G7-02` | Reload giữ thứ tự câu/đáp án, bài đã lưu & deadline server; chỉnh giờ máy không kéo dài hạn | **PASS** | `npm run test:lms3:g6g7` exit 0 (`questionOrder`/`optionOrders` cố định, kiểm deadline phía server). |
| 43 | `G7-03` | Mất mạng & kết nối lại trước hạn: retry hòa giải `revision`, UI báo rõ trạng thái chưa lưu | **PASS** | `npm run test:lms3:g6g7` exit 0 (`409 REVISION_CONFLICT` + `currentRevision`) + `SyncBadge` offline/retry trong `frontend/src/app/dashboard/exams/page.tsx`. |
| 44 | `G7-04` | Hết giờ hoặc nộp lặp 2 tab: kết thúc đúng hạn, 1 kết quả idempotent, khóa sửa sau đóng | **PASS** | `npm run test:lms3:g6g7` exit 0 (`409 ATTEMPT_EXPIRED` tự chốt, submit lặp trả đúng 1 kết quả). |
| 45 | `G7-05` | Tự chấm 4 dạng + chấm thủ công tự luận/rubric, kiểm điểm 0 và tối đa | **PASS** | `npm run test:lms3:g6g7` exit 0 (4 dạng auto-grade + `PENDING_MANUAL → GRADED → RELEASED`). |
| 46 | `G7-06` | Ẩn điểm nháp trước công bố; phúc khảo/regrade bắt buộc lý do & ghi `AssessmentAuditLog` | **PASS** | `npm run test:lms3:g6g7` exit 0; LMS 3.1 bổ sung phúc khảo câu tự chấm + xem nhật ký `AssessmentAuditLog` ngay trong `ExamGradingTab.tsx`. |
| 47 | `G7-07` | Tải thử 25 lượt thi đồng thời (start + autosave + submit) không mất bài/nhân kết quả | **PASS** | `npm run test:lms3:g6g7` exit 0 (25 lượt đồng thời: 0 lỗi 5xx, 0 mất đáp án, 0 trùng bản ghi). |

### Gate G8 — Student Portal hoàn chỉnh và chứng chỉ (5 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 48 | `G8-01` | Đúng 4 trạng thái placement trên Student Portal; khi có yêu cầu OPEN vẫn học bình thường | **PASS** | `npm run test:v2-wave1` exit 0 + ảnh `13-student-hub-desktop-light.png` & `15-student-hub-mobile-light.png`. |
| 49 | `G8-02` | Student Dashboard chọn đúng buổi tiếp theo & hạn gần nhất, không rò dữ liệu quản trị/người khác | **PASS** | Ảnh `13`/`14`/`15` (hiển thị đúng lớp `ADS-K15`, buổi tiếp theo, nút `Vào học`/`Vào Meet`/`Báo lịch không phù hợp`, 0 khối quản trị). |
| 50 | `G8-03` | Học từ Mobile & Desktop, tiếp tục tiến độ, làm bài/thi, xem Rubric, xem lại kết quả thi | **PASS** | Ảnh `15` (Mobile Dashboard), `16`/`17` (Phòng học Desktop/Mobile), `18` (Phòng thi + nút `Xem lại kết quả`), `19` (Bài tập), `20` (Bảng điểm + Rubric); 0 overflow. |
| 51 | `G8-04` | Hoàn thành theo `completionRule` thật; chưa đạt hoặc chưa cấu hình không tự cấp chứng chỉ | **PASS** | `npm run test:lms3:g8g9` exit 0 (`COMPLETION_CRITERIA_NOT_MET`, `configured: false`); ảnh `21-student-certificates-desktop-light.png` hiển thị đủ 4 tiêu chí & khóa nút cấp khi thiếu tiến độ bài học (`50/80`). |
| 52 | `G8-05` | Cấp/tra cứu/thu hồi chứng chỉ đúng người/khóa, không cấp lặp, dữ liệu công khai tối thiểu | **PASS** | `npm run test:lms3:g8g9` + `npm run test:step8` exit 0. |

### Gate G9 — Learning Analytics và báo cáo vận hành (4 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 53 | `G9-01` | Đối chiếu từng KPI/biểu đồ với dữ liệu seed tính tay | **PASS** | `npm run test:lms3:g8g9` exit 0 (khớp 75% chuyên cần, 66.67% đúng hạn, TB 4.0 tách nháp, 50% đạt đề, câu khó 0%); LMS 3.1 bổ sung biểu đồ SVG `TrendChart` (trục tung số nguyên sạch) + `CourseGroupChart` (`05`, `06`, `22`). |
| 54 | `G9-02` | Bộ lọc ngày/lớp/khóa đổi mẫu số chính xác; tôn trọng giá trị 0 vs `null` | **PASS** | `npm run test:lms3:g8g9` exit 0 + UI bộ lọc 7/30/90/365 ngày, khóa học, lớp học phần (`05`, `06`, `22`). |
| 55 | `G9-03` | Drill-down & xuất CSV khớp số tổng, cô lập quyền lớp (Instructor 403 lớp khác) | **PASS** | `npm run test:lms3:g8g9` exit 0 + link drill-down `Xem lịch ›` / `Chấm bài ›` theo khóa & `Xem lớp ›` cho học viên cần hỗ trợ (`05`/`06`). |
| 56 | `G9-04` | Sự kiện học/xếp lớp/nộp/chấm phản ánh đúng không đếm lặp | **PASS** | `npm run test:lms3:g8g9` exit 0 + `trends[]` gộp chuẩn theo ngày/tuần không đếm lặp. |

### Gate G10 — AI và công nghệ giáo dục mở rộng (4 tiêu chí)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 57 | `G10-01` | AI Tutor đúng phạm vi khóa, có trích nguồn, chặn khóa chưa học & khóa khi đang thi | **PASS*** | `npm run test:lms3:g10` exit 0 (`sources[]`, 403 ngoài khóa, `403 EXAM_IN_PROGRESS`, ghi `AiUsageLog`). *Ghi chú:* cờ AI mặc định **TẮT**; test chạy chế độ kiểm soát RBAC/fallback nội bộ (chưa gọi LLM bằng key ngoài). |
| 58 | `G10-02` | AI Teacher Assistant tạo nháp câu hỏi/giáo án/nhận xét chờ duyệt, không tự đổi điểm | **PASS*** | `npm run test:lms3:g10` exit 0 (`draft: true`, `autoPublished: false`, `source: 'AI_DRAFT'`); LMS 3.1 nối thêm nút `AI gợi ý giáo án` trong `CurriculumManagerModal.tsx`. *Ghi chú:* chưa gọi LLM bằng key ngoài, cờ AI mặc định TẮT. |
| 59 | `G10-03` | Thiếu key/timeout/quá quota có fallback rõ và LMS chính vẫn hoạt động bình thường | **PASS** | `npm run test:lms3:g10` exit 0 (`503 AI_DISABLED`, `429 AI_QUOTA_EXCEEDED`, fallback không crash, 0 lộ key) + ảnh `08-admin-settings-ai-desktop-light.png` (bảng thống kê AI 7 ngày `GET /api/admin/ai/usage`). |
| 60 | `G10-04` | Đánh giá H5P, SCORM/xAPI, PWA (chi phí, giới hạn, cờ hoãn `DEFERRED`) | **PASS** | Đã phân tích và giữ trạng thái `DEFERRED` (tắt hoàn toàn, không cài công nghệ thừa) trong `docs/lms-3/RELEASE-NOTES.md`. |

### Gate G11 — Kiểm thử toàn hệ thống, hiệu năng và bàn giao (10 tiêu chí E01–E10)

| # | Mã | Mô tả bắt buộc theo Blueprint 3.0 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---:|---|---|---|---|
| 61 | `E01` | Hành trình mua và học: storefront → xác thực → quyền học → chờ xếp → xếp & công bố → LMS vào học | **PASS** | `npm run test:lms3:g11` + `npm run test:v2-wave1` + `npm run test:step3:sepay` exit 0; ảnh `01`, `13`, `16`. |
| 62 | `E02` | Hành trình giáo viên: mở lớp → điểm danh → học liệu → giao bài → học viên nộp → chấm/công bố → học viên xem | **PASS** | `npm run test:lms3:g11` + `npm run test:lms3:g5` + `npm run test:v2-wave23` exit 0; ảnh `09`, `11`, `19`, `20`. |
| 63 | `E03` | Hành trình khảo thí: ngân hàng/đề → công bố → làm bài reload/mất mạng/hết giờ → nộp/chấm → sổ điểm | **PASS** | `npm run test:lms3:g11` + `npm run test:lms3:g6g7` exit 0; ảnh `12`, `18`. |
| 64 | `E04` | Hành trình đổi lớp: báo vướng → giữ/chuyển theo `effectiveDate` → giữ điểm/tiến độ; lớp đầy bị từ chối | **PASS** | `npm run test:v2-wave1` (X03–X05) + `npm run test:lms3:g11` exit 0. |
| 65 | `E05` | Bảo mật phân quyền: thử ID/lớp/attempt người khác, dữ liệu nháp, tệp riêng, thao tác Admin qua Student/Teacher/Guest | **PASS** | `npm run test:lms3:g11` + `npm run test:lms31:guest` + `npm run test:p02` + `npm run test:p03` exit 0 (ma trận 403 đầy đủ). |
| 66 | `E06` | Đồng bộ 2 domain: redirect, đăng nhập Cookie SSO, logout, chống open redirect & replay | **PASS** | `npm run test:session-cookie` + `npm run test:step7` + `npm run test:lms3:g11` exit 0; 21/21 màn hình Dashboard chạy 100% Cookie-only (`hasLocalToken: false`). |
| 67 | `E07` | UI đa thiết bị & tương tác: Admin/Teacher/Student desktop/mobile, Light/Dark, keyboard, icon, T01–T03, L01–L02 | **PASS** | 22 ảnh chụp thực tế `screenshots-lms31/` (`overflowCount = 0`, `pageErrorCount = 0`, `consoleErrorCount = 0`), tự phát hiện & sửa 6 lỗi thị giác (HTML thô ở phòng học, trùng tiền tố Chương/Bài, breadcrumb `/dashboard/learn/*`, trục tung SVG bị lặp/lẻ ở Analytics, giờ học wrap 2 dòng ở Admin, hover chữ trắng ở tab Settings) rồi chụp kiểm chứng lại. |
| 68 | `E08` | Data migration & an toàn dữ liệu: test trên bản sao, index/constraint, bảo toàn hồ sơ học, kế hoạch rollback | **PASS*** | `lms3-migration.test.ts` + `lms31-soft-revoke-migration.test.ts` + `lms31-guest-revocation.test.ts` đều exit 0; `schema.prisma` = `schema.postgresql.prisma` 100%. *Ghi chú:* SQL LMS 3.1 PostgreSQL (`20261221153000_lms31_enrollment_soft_revoke.sql`) đã kiểm tĩnh idempotent, **chưa chạy lên Supabase Production** theo yêu cầu chờ duyệt Preview. |
| 69 | `E09` | Chất lượng cuối: toàn bộ test bắt buộc G0–G10 + test hồi quy cũ PASS; typecheck & build từ code cuối | **PASS** | **25/25 bộ test Backend PASS** (exit 0) + Backend `tsc --noEmit` (0 lỗi) + Frontend `tsc --noEmit` (0 lỗi) + `npm run build` (**51/51 trang**, 0 lỗi). Độ trễ API đo thực tế (SQLite local, `test:lms3:g11`): `/api/analytics/overview` p95 `16.5ms`, `/api/admin/schedules/:id/gradebook` p95 `17.3ms`, `/api/my/grades` p95 `4.2ms`, `/api/my/exams` p95 `5.4ms`. |
| 70 | `E10` | Bàn giao Preview: hướng dẫn chạy local, dữ liệu QA, tài khoản 3 vai trò, báo cáo kiểm thử, deploy/rollback, danh sách DEFERRED | **PASS*** | Bản Preview cục bộ hoàn chỉnh trên nhánh `feat/lms-3.1-ux-qa` + `seed-lms3-local-qa.ts` + tài khoản QA 3 vai trò + trọn bộ `docs/lms-3/*` + 22 ảnh đối chiếu. *Ghi chú:* chưa push GitHub/Vercel Preview từ xa theo yêu cầu chờ chủ dự án duyệt trước khi đẩy lên. |

---

## Phần 2 — Kiểm thử chuyên biệt LMS 3.1 (Chuyển Học viên → Khách & 8 hạng mục UX/QA)

| Mã | Hạng mục kiểm thử LMS 3.1 | Trạng thái | Lệnh chạy / Bằng chứng thực tế |
|---|---|---|---|
| `LMS31-GUEST-01` | Migration cộng dồn `Enrollment.accessStatus` / `revokedAt` / `revokedReason` không làm mất dữ liệu cũ, khớp SQLite & PostgreSQL | **PASS** | `npx tsx backend/scripts/lms31-soft-revoke-migration.test.ts` exit 0; `schema.prisma` = `schema.postgresql.prisma`. |
| `LMS31-GUEST-02` | Chuyển Học viên → Khách (`PUT /api/admin/users/:id/role` sang `GUEST`): thu hồi ngay quyền học & trả chỗ lớp, chặn `403` mọi route học/bài tập/đề thi/điểm, **bảo toàn 100%** `CourseOrder`/`CourseOrderItem`, `LessonProgress`, `SessionCompletion`, `ScheduleConflictRequest`, `AssignmentSubmission`, `SubmissionRubricScore`, `GradeHistory`, `ExamAttempt`, `CourseCertificate`, `StudentProfile` + ghi `ActivityLog` | **PASS** | `npm run test:lms31:guest` exit 0 (kiểm chứng từng bảng DB trước/sau chuyển đổi và kiểm chứng HTTP 403 trên tất cả endpoint học tập/thi/bài tập). |
| `LMS31-GUEST-03` | Cấp lại khóa (`POST /api/admin/enrollments`), xếp lớp (kiểm `maxStudents`) & chuyển lớp (`transfer-student`): tái kích hoạt `accessStatus = 'ACTIVE'`, giữ `ClassEnrollment` cũ `REVOKED` (không tự chiếm chỗ lớp cũ), khôi phục `HOC_VIEN` + mã HV 6 số cũ + 100% lịch sử; chuyển lớp tạo `ClassTransferLog` và giữ toàn bộ điểm/bài/tiến độ/thi | **PASS** | `npm run test:lms31:guest` exit 0 + `PG-5` trên PostgreSQL `PGlite` + `admin/users/page.tsx` (`07-admin-users-desktop-light.png`). |
| `LMS31-GUEST-04` | Bảo vệ xóa tài khoản (`DELETE /api/admin/users/:id`) & đồng bộ phiên Cookie SSO qua vòng đời `HOC_VIEN → GUEST → HOC_VIEN → Logout`: chặn xóa `409 USER_HAS_PROTECTED_HISTORY` khi có lịch sử thanh toán/ghi danh/bài nộp/thi/chứng chỉ/điểm danh (chỉ cho xóa Khách sạch); cookie `tq_session` cũ cập nhật quyền tức thì không đợi hết hạn token | **PASS** | `npm run test:lms31:guest` exit 0 + `npm run test:p03` exit 0 + `PG-1..PG-7` (PostgreSQL `PGlite` 90 bảng + rollback + RLS). |
| `LMS31-UX-01` | Chuẩn hóa Design System (`--lms-*`, Light/Dark parity) & vá Cookie SSO (`credentials: 'include'`) cho 28 tệp Dashboard cũ | **PASS** | 21/21 ảnh Dashboard trong `screenshots-lms31/` hoạt động 100% không cần `localStorage.tq_token` (`cookieOnlyConfirmed = true`, 0 lỗi 401 trên mọi màn quản trị/giảng dạy/học tập). |
| `LMS31-UX-02` | Thiết kế lại Sidebar Navigation 3 Portal & bộ 36+ icon SVG Duotone + 8 hình minh họa KPI | **PASS** | `DuotoneIcon.tsx`, `Sidebar.tsx`, `DashboardNav.tsx`, `PortalCommandBar.tsx`; ảnh `02`, `03`, `09`, `10`, `13`, `14`. |
| `LMS31-UX-03` | Nâng cấp Admin Dashboard thành Trung tâm điều hành đào tạo (`AdminCommandCenter`) | **PASS** | 4 KPI Duotone + Lịch học hôm nay (1 dòng giờ sắc nét) + 5 lối tắt điều phối + Quy mô + Bảng tin; ảnh `02`, `03`, `04`. |
| `LMS31-UX-04` | Hoàn thiện Teaching Workspace, AI gợi ý giáo án (`CurriculumManagerModal`) & chấm điểm 2 cột có chip Rubric Quick-Select | **PASS** | Ảnh `09`, `10`, `11`; phím `Escape` đóng modal chấm, deep-link `?scheduleId=` hoạt động đúng. |
| `LMS31-UX-05` | Nâng cấp Assessment Center (`QuestionBankPickerModal`, phúc khảo câu tự chấm + xem `AssessmentAuditLog`) & Phòng thi trực tuyến (`Xem lại kết quả`, thanh tập trung) | **PASS** | Ảnh `12`, `18`; nút `Xem lại kết quả` & `Bắt đầu làm bài` căn ngang gọn gàng, chỉ hiển thị điểm khi đã `RELEASED`. |
| `LMS31-UX-06` | Hoàn thiện Student Dashboard, Bài tập (xem tiêu chí Rubric + phiên bản nộp) & Phòng học (liên kết nhanh, thu/mở chương, làm sạch HTML thô, khử trùng tiền tố Chương/Bài) | **PASS** | Ảnh `13`, `14`, `15`, `16`, `17`, `19`, `20`, `21`. |
| `LMS31-UX-07` | Tối ưu giao diện Learning Analytics (biểu đồ xu hướng SVG trục tung số nguyên sạch, biểu đồ so sánh khóa học có drill-down, KPI Duotone đồng bộ) | **PASS** | Ảnh `05`, `06`, `22` (Admin Light/Dark & Student cá nhân). |
| `LMS31-UX-08` | Kiểm thử Responsive (`390px` & `1440px`), Dark Mode, tốc độ tải & tự soi ảnh sửa lỗi thị giác | **PASS** | `overflowCount = 0`, `pageErrorCount = 0`, `consoleErrorCount = 0`; sửa triệt để 6 lỗi thị giác vòng 1 + 2 lỗi Final Release Gate (`Vào phòng Meet` Teacher Portal dưới Cookie-only SSO & bỏ thẻ lịch học trùng Student Portal). |
| `LMS31-E2E-01` | Chuỗi đầu cuối trọn vẹn: mua khóa (SePay lặp) → trung tâm xếp lớp & công bố → học 100% → nộp bài & chấm Rubric → thi & chấm tự luận & công bố → cấp & xác minh chứng chỉ → đối chiếu trước/sau thu hồi mềm → cấp lại → chuyển lớp | **PASS** | `npm run test:lms31:e2e` exit 0 (5/5 chặn E2E-1..E2E-5 PASS, đối chiếu 11/11 bảng trước/sau khớp 100%). |
| `LMS31-MEET-01` | Teacher Portal nút `Vào phòng Meet` hiển thị khi buổi học có link hợp lệ dưới phiên Cookie-only SSO (`server.ts` `GET /api/courses` dùng `!res.locals.userId` + `Vary: Authorization, Cookie`; ẩn `meetLink` với Khách/sau thu hồi) | **PASS** | `npm run test:lms31:e2e` (E2E-2 & E2E-4) + chụp xác minh lại `09-teacher-hub-desktop-light.png` & `10-teacher-hub-desktop-dark.png`. |
| `LMS31-STU-01` | Student Portal bỏ thẻ lịch học trùng (`nextCoveredByPlacement`), tách rõ `Vào lớp trực tuyến` (Meet) và `Tiếp tục bài học` (`/dashboard/learn/:id`), hiển thị thanh tiến độ khóa học ngay trên thẻ & giữ nguyên quy tắc `Báo lịch không phù hợp` | **PASS** | `PlacementCards.tsx`, `StudentDashboardSchedule.tsx`, `dashboard/page.tsx` + chụp xác minh lại `13-student-hub-desktop-light.png`, `14-student-hub-desktop-dark.png`, `15-student-hub-mobile-light.png`. |
| `LMS31-RLS-01` | Kiểm thử RLS đa vai trò thực tế trên PostgreSQL 90 bảng (`SET LOCAL ROLE anon / authenticated / app_backend`) | **PASS** | `PG-7` PASS: trước RLS lộ `User`/`Payment`; sau RLS `anon`/`authenticated` đọc 0 dòng trên 10 bảng nhạy cảm & bị `42501` khi ghi; `app_backend` (`BYPASSRLS`) hoạt động đầy đủ. |
| `LMS31-INFRA-01` | Vercel Preview FE+BE kết nối PostgreSQL thử nghiệm riêng biệt & CI tự động trên PR #5 | **BLOCKED** | Vercel Preview đang không kích hoạt cho nhánh PR (chỉ deploy `main`), chưa có DB PostgreSQL staging riêng & chưa có `.github/workflows` CI. Cần chủ dự án cấu hình DB test riêng + bật Preview env trên Vercel. |
