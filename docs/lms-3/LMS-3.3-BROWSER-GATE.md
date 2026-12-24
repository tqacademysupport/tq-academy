# TQ Academy LMS 3.3 — Functional Browser Gate (Wave 3–5) & Bàn giao Redesign (Wave 6.1–6.3)

- **Ngày cập nhật:** 2026-12-25 01:10 (+07:00)
- **Phụ trách tệp:** Frontend (Antigravity)
- **Kho mã nguồn:** `C:\Users\quan\Desktop\web tq\tq-p02`
- **Nhánh / Commit nghiệm thu cuối:** `feat/lms-3.3-advanced-assessment` @ `8750db425375b248bfdfc714b1847c60e0715d1b`
- **URL Preview 3.3 đã kiểm thử thật:**
  - Frontend alias: `https://tq-academy-git-feat-lms-33-advanced-assessment-tq-academy.vercel.app`
  - Backend alias: `https://tq-academy-bhx2-git-feat-lms-33-advanced-assessment-tq-academy.vercel.app` (Supabase staging pooler schema `lms33`, 110 bảng RLS, cô lập hoàn toàn với Production/`public`/`lms32`)
- **Trạng thái Gate trình duyệt Wave 3–5:** **`PASS (25/25 KỊCH BẢN ĐẠT THẬT TRÊN PREVIEW 3.3)`**
- **Trạng thái Redesign 3 Portal (Wave 6.1–6.3):** **`CHƯA TRIỂN KHAI` (Sẵn sàng mở khóa sau khi Main chốt duyệt Giai đoạn 2)**

---

## 1. Xác minh Môi trường, Auth/SSO/RBAC & Dữ liệu Staging

### 1.1. Phạm vi & Kỷ luật an toàn
- **Trình duyệt sử dụng:** Toàn bộ kiểm thử chạy trên trình duyệt tích hợp sẵn (`built-in browser`) ở tab riêng trỏ tới FE Preview 3.3 alias. Không thao tác trên tab Production `https://www.tqacademy.click/`, không chạm `main`/Production/domain/3.1/3.2, không mở trình duyệt ngoài qua shell/CDP.
- **Bảo mật thông tin đăng nhập:** Đọc tệp tài khoản staging của Data qua lệnh cục bộ để lấy mã SSO dùng một lần (`/api/auth/handoff`), tuyệt đối không in mật khẩu/JWT token ra chat, log, ảnh chụp hay báo cáo.

### 1.2. Xác minh Đăng nhập, Đăng xuất, SSO & Phân quyền 3 vai trò trên trình duyệt
| Hạng mục | Vai trò / Đối tượng | Kết quả | Bằng chứng thực tế trên Preview 3.3 |
|---|---|---|---|
| **Trang `/login`** | Ẩn danh | **PASS** | Render sạch form VI/EN, Turnstile tắt trên Preview 3.3, không lỗi console. |
| **SSO Handoff & Exchange** | `ADMIN`, `INSTRUCTOR`, `HOC_VIEN` | **PASS** | `/sso?code=...&next=...` đổi mã 1 lần thành công, lưu `tq_token` + cookie `tq_session`, chuyển hướng đúng cổng từng vai trò (`Trung tâm điều hành đào tạo`, `Bàn làm việc giảng viên`, `Trung tâm Luyện tập cá nhân`). Menu Admin không có *"Ghi danh & Duyệt đơn"*. |
| **Chống dùng lại mã SSO (Replay)** | `ADMIN` | **PASS** | Mở lại đúng URL `/sso?code=...` đã dùng → `POST /api/auth/handoff/exchange` trả `401`, chuyển về `/login?redirect=%2Fdashboard`, `tq_token` rỗng. |
| **Đăng xuất trên trình duyệt** | `ADMIN`, `INSTRUCTOR` | **PASS** | Bấm `Đăng xuất` xóa `tq_token` + cookie `tq_session`, chuyển về `/login`, `GET /api/auth/me` trả `401`. |
| **Phân quyền trình duyệt & API (RBAC)** | 3 vai trò + Thu hồi mềm + GV khóa khác | **PASS** | `INSTRUCTOR` truy cập `/dashboard/admin/users` bị chuyển về `/dashboard`; `HOC_VIEN` gọi `/api/admin/competency/overview` trả `403`; `INSTRUCTOR` truy cập khóa ngoài phạm vi (Course B) trả `403`; `HOC_VIEN` bị thu hồi mềm (`GUEST`/`REVOKED`) bị chặn `403` trên `/api/practice/overview`, `/api/my/competency`, `/api/my/exams` kèm UI *"Chưa mở quyền vào giao diện Học viên"* không vỡ trang; cấp lại khóa khôi phục nguyên vẹn lịch sử & mã HV `588892`. |

### 1.3. Bộ dữ liệu kiểm thử tổng hợp trên schema `lms33` (đã gắn nhãn `[STAGING-FIXTURE]`)
Do schema `lms33` ban đầu chỉ có 3 tài khoản test và chưa có khóa học/lớp/câu hỏi/đề thi, Frontend đã khởi tạo bộ dữ liệu kiểm thử cô lập qua API quản trị của Preview 3.3 (100% gắn nhãn `[STAGING-FIXTURE]`, chỉ nằm trong schema `lms33`):
- **Khóa học chính:** `[STAGING-FIXTURE] Toán Ứng dụng & Khảo thí LMS 3.3` (`4b90fabb-2d9f-4b46-926d-9c494974c65a`), 2 chương (`Chương 1: Đại số cơ bản`, `Chương 2: Xác suất & Phân tích`), lớp `[STAGING-FIXTURE] Lớp LMS 3.3 K01` (`FIX-LMS33-K01`) giao cho `teacher-lms33`, ghi danh `student-lms33` (mã HV `588892`).
- **Khóa phụ RBAC:** `[STAGING-FIXTURE] Khóa Riêng Admin (RBAC Cross-Course)` (`ed10cbad-3562-4996-819f-7f41b2b712e2`, không gán `teacher-lms33`).
- **Rubric:** `[STAGING-FIXTURE] Rubric Tự luận & Thực hành LMS 3.3` (`4d24ac32-793f-43d0-9190-858d986ea418`, 2 tiêu chí × 5 điểm = 10 điểm).
- **Ngân hàng câu hỏi (`PUBLISHED`):** 8 câu đủ 6 dạng (`SINGLE_CHOICE`, `MULTI_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`, `ESSAY`, `PRACTICAL`) đủ 4 chủ đề, 3 độ khó, 5 mức Bloom.
- **4 Đề thi (`PUBLISHED`):**
  1. `[STAGING-FIXTURE] Đề thi Tổng hợp 6 dạng câu (Wave 3 & 5)` (`dcace504-d26f-4d7d-afae-5c852e595860`, 30 phút, `MANUAL`, `AFTER_RELEASE`, 6 câu / 12đ).
  2. `[STAGING-FIXTURE] Đề Kiểm thử Hết giờ tự chốt (1 phút)` (`17f34ca8-6b7a-4b5d-95a3-e636a59fe6ef`, 1 phút, `IMMEDIATE`, 2 câu / 4đ).
  3. `[STAGING-FIXTURE] Đề Đánh giá Đầu vào (PRE_TEST)` (`765d8588-40b7-4a64-b70c-d592b323a4d2`, `PRE_TEST`, `IMMEDIATE`, 4 câu / 8đ).
  4. `[STAGING-FIXTURE] Đề Đánh giá Đầu ra (POST_TEST)` (`af28f70b-d7c8-4e84-b05b-408a130643eb`, `POST_TEST`, `IMMEDIATE`, 4 câu / 8đ).

---

## 2. Lỗi thật phát hiện trong Browser Gate & Kết quả tự sửa / kiểm thử lại

| Mã lỗi | Thành phần | Mô tả & Tái hiện | Khắc phục & Commit | Xác minh lại |
|---|---|---|---|---|
| **BUG-W5-FE-01** | Frontend | Mở `/dashboard/competency` ở vai trò Giảng viên khi hàng chờ chấm có dữ liệu gây trắng màn hình (`Minified React error #310`). Nguyên nhân: `GradingAppealQueuePanel.tsx` có 3 lệnh `useMemo(...)` dư đặt bên trong các vòng `.map()` (dòng 349, 482, 576). | Frontend xóa 3 hook đặt sai chỗ (`+3/-15`), `npx tsc --noEmit` & `npm run build` (`53/53`) PASS; Backend commit/push SHA `9c7074d39149032b9511c268f95e9a712d97119f`. | **PASS** trên Preview 3.3: `/dashboard/competency` render đủ 3 tab, 0 lỗi console/React. |
| **BUG-W5-BE-01** | Backend | Ở `BG-W5-01`, `PATCH /api/admin/exams/:id/assessment-meta` trả `200` lưu `rubricId`, nhưng `GET /api/admin/competency/overview` (`backend/src/routes/lms33CompetencyRoutes.ts:150`) thiếu `rubricId` trong `exams[]`, khiến dropdown Rubric quay về *"Chưa gắn Rubric"* sau khi tải lại trang. | Chuyển Backend sửa bổ sung `rubricId: e.rubricId`, chạy test Backend Wave 5 PASS, commit/push SHA `8750db425375b248bfdfc714b1847c60e0715d1b`. | **PASS** trên Preview 3.3: sau reload, dropdown hiển thị đúng `[STAGING-FIXTURE] Rubric Tự luận & Thực hành LMS 3.3 (2 tiêu chí)`. |
| **OBS-BE-XSS-01** *(Không chặn Gate)* | Backend (cũ) | Middleware toàn cục `xss(obj[key])` tại `backend/src/server.ts:479-495` mã hóa ký tự toán học `>` / `<` thành `&gt;` / `&lt;` trong nội dung câu hỏi/đáp án khi lưu. | Đã ghi chú bàn giao cho Backend xem xét ở vòng bảo trì riêng; không ảnh hưởng luồng kiểm thử chức năng Wave 3–5. | Ghi nhận theo dõi. |

---

## 3. Ma trận Kết quả Kiểm thử Trình duyệt Wave 3–5 (25/25 PASS trên Preview 3.3)

### 3.1. Wave 3 — Professional Exam Room (`7/7 PASS`)

| Mã TC | Kịch bản kiểm thử trình duyệt | Vai trò | Trạng thái | Bằng chứng thực chạy trên Preview 3.3 |
|---|---|---|---|---|
| `BG-W3-01` | Toàn quy trình thi 6 dạng câu + gắn cờ + xác nhận nộp + ẩn đáp án khi `released=false` | Student | **PASS** | Hoàn thành đủ 6 câu (Single/Multi/TF/Short/Essay/Practical) trên Đề 1 (`22df5479-4bfb-4510-84fd-3778d1a9384e`), gắn cờ Câu 1, hộp thoại xác nhận báo đúng `6/6 đã làm · 0 chưa làm · 1 gắn cờ`; sau nộp hiện *"Đang chờ giảng viên chấm tự luận"*, `leakedExplanation=false`, ẩn hoàn toàn đáp án & nút phúc khảo. |
| `BG-W3-02` | Đồng hồ server & Heartbeat 20s → hết giờ tự chốt `AUTO_EXPIRED` | Student | **PASS** | Chạy Đề 2 (1 phút), trả lời Câu 1 (`Đã lưu`). Quan sát 3 nhịp `/heartbeat` cách đều 20s (`remainingMs: 39660 → 19607 → 0, expired: true`), bắt được banner *"Đã hết giờ — hệ thống đang tự chốt bài của bạn…"*, tự chốt giữ nguyên đáp án Câu 1 (`Đạt · 2/4 điểm · 50%`). |
| `BG-W3-03` | Autosave debounce 600ms & khôi phục sau reload (`F5`) | Student | **PASS** | Sau khi nhập đủ 6 câu và trạng thái `Đã lưu`, thực hiện `agent_browser_reload`: tự khôi phục đúng phòng thi (`tq_exam_active_attempt_exam_id`), giữ nguyên 100% 6/6 câu đã làm + cờ Câu 1 (`Câu 1: đã làm, đã đánh dấu`), 0 lỗi console/network. |
| `BG-W3-04` | Mất mạng (Offline) → sửa đáp án → mở lại / kết nối lại (`RECONNECTED`) | Student | **PASS** | Ngắt lưu mạng + phát `offline`, sửa Câu 6 thêm `[OFFLINE-EDIT]`: hiện cảnh báo *"Chưa lưu — mất kết nối..."*, lưu nháp cục bộ `tq_exam_draft_v33:22df5479-...` (`dirty=true`); khi mở lại & phát `online`, bản nháp `[OFFLINE-EDIT]` tự khôi phục và đồng bộ lên server (`Đã lưu`, `dirty=false`), ghi nhận `OFFLINE_DETECTED` & `RECONNECTED`. |
| `BG-W3-05` | Chống nộp trùng (Idempotent submit) | Student | **PASS** | Bấm lặp `Xác nhận nộp bài` + gọi lại `POST /api/exam-attempts/:id/submit` cùng `submissionKey`: trả `200 { duplicate: true }`, 0 lỗi 5xx, đúng 1 bản chốt bài. |
| `BG-W3-06` | Đa phiên / Nhiều tab (`409 SESSION_SUPERSEDED` & tiếp quản lại) | Student | **PASS** | Mở cùng lượt thi trên Tab 2 & Tab 3 (`tabSessionId` khác nhau): tab không nắm phiên hiện banner *"Lượt thi này đang được mở ở một tab hoặc thiết bị khác..."*, ghi bằng `sessionId` cũ bị chặn `409 SESSION_SUPERSEDED`; bấm **"Tiếp tục trên tab này"** khôi phục quyền phiên sạch sẽ. |
| `BG-W3-07` | Nhật ký sự kiện kỹ thuật phía Giảng viên (`/dashboard/instructor/exams` → `Chấm thi & Công bố`) | Instructor | **PASS** | Mở `ExamGradingTab` → `Nhật ký sự kiện thi · 11`: hiển thị `Số lần mở phiên: 4`, `Cách nộp: Nộp thủ công`, chuỗi 11 sự kiện khách quan (`ATTEMPT_STARTED`, `OFFLINE_DETECTED`, `RECONNECTED`, `SESSION_CONFLICT`, `SESSION_TAKEN_OVER`, `MANUAL_SUBMIT`...) và ghi chú trung lập *"không ghi hình webcam, không thu âm và không tự kết luận gian lận"*. |

### 3.2. Wave 4 — Personalized Practice Center (`7/7 PASS`)

| Mã TC | Kịch bản kiểm thử trình duyệt | Vai trò | Trạng thái | Bằng chứng thực chạy trên Preview 3.3 |
|---|---|---|---|---|
| `BG-W4-01` | Trạng thái rỗng trung thực (tài khoản mới chưa luyện tập) | Student | **PASS** | Kiểm tra ngay sau khi ghi danh trước mọi phiên luyện: `Phiên đã hoàn thành: 0`, `Độ chính xác trung bình: Chưa có dữ liệu`, `Câu cần ôn lại: 0`, toàn bộ chủ đề hiện `Chưa luyện`, 0 dữ liệu giả, 0 lỗi API. |
| `BG-W4-02` | Luyện chuyên đề (`TOPIC_DRILL`) & cập nhật bản đồ thành thạo | Student | **PASS** | Lọc chủ đề `Bất đẳng thức` (2 câu), làm 1 câu sai + 1 câu đúng kiểm tra ngay hiện đúng/sai & giải thích chi tiết; sau hoàn thành cập nhật `Phiên đã hoàn thành: 1`, `Câu cần ôn lại: 1`, độ thành thạo `Bất đẳng thức: Đang tiến bộ 50%` và xuất hiện đề xuất ôn câu sai. |
| `BG-W4-03` | Ôn lại câu làm sai (`WRONG_REVIEW`) | Student | **PASS** | Mở phiên `Ôn câu sai` kéo đúng câu sai (`Q8_SINGLE3`), `leakedBeforeAnswer=false`; trả lời đúng → hoàn thành phiên: `Câu cần ôn lại` giảm từ `1 → 0`, độ chính xác tăng `77.8% → 80%`. |
| `BG-W4-04` | Đề thi thử (`MOCK_EXAM`) & nộp lặp idempotent | Student | **PASS** | Trong lúc làm đồng hồ đếm ngược chạy (`27:22`), không có nút kiểm tra đáp án (`hasCheckBtn=false`), `leakedDuringMock=false`; nộp xong mở đủ `Phân tích thành thạo theo chủ đề` & `Xem lại chi tiết từng câu (8)`; gọi lặp `/complete` trả `200 { duplicate: true }`. |
| `BG-W4-05` | Lịch nhắc ôn tập cá nhân (Reminders CRUD & phân quyền) | Student + Staff | **PASS** | Tạo đủ 3 nhắc lịch (`ONCE`, `DAILY`, `WEEKLY`) trên UI; đánh dấu `ONCE → DONE`, `DAILY → DISMISSED`, xóa `WEEKLY`; dữ liệu lưu bền vững; `teacher-lms33` gọi `PATCH`/`DELETE` lịch của học viên bị chặn `403`. |
| `BG-W4-06` | Tách biệt 100% điểm thi chính thức | Student | **PASS** | Đối chiếu `/api/my/exams` (`POST_TEST=6, PRE_TEST=4, Timer=2, Main=null`), `/api/my/grades` (`totalSubmissions=0`) và trang `/dashboard/grades` trước & sau cả 3 chế độ luyện tập: khớp 100%, không lẫn bất kỳ phiên luyện tập nào. |
| `BG-W4-07` | Phân quyền & Thu hồi mềm (`GUEST` / `REVOKED`) | Revoked Student | **PASS** | Thu hồi mềm `student-lms33` sang `GUEST` (`revokedEnrollments=1`): `/api/practice/overview` trả `403`, mở `/dashboard/practice` hiện màn hình chặn *"Chưa mở quyền vào giao diện Học viên"* gọn gàng (`overflow=0`, 0 crash); khôi phục lại `HOC_VIEN` + ghi danh giữ nguyên lịch sử. |

### 3.3. Wave 5 — Grading & Competency Analytics (`8/8 PASS`)

| Mã TC | Kịch bản kiểm thử trình duyệt | Vai trò | Trạng thái | Bằng chứng thực chạy trên Preview 3.3 |
|---|---|---|---|---|
| `BG-W5-01` | Gắn Rubric & giai đoạn đánh giá (`PRE_TEST` / `POST_TEST` / `REGULAR`) | Instructor | **PASS** | Gắn `[STAGING-FIXTURE] Rubric Tự luận & Thực hành LMS 3.3` & `REGULAR` cho Đề 1 qua `PATCH /api/admin/exams/:id/assessment-meta` (`200`). Sau bản sửa Backend `8750db4`, tải lại `/dashboard/competency` giữ nguyên đúng Rubric đã chọn cùng badge `[Pre-test]`/`[Post-test]`. |
| `BG-W5-02` | Hàng chờ chấm hợp nhất & chấm tự luận theo Rubric | Instructor | **PASS** | Mở lượt thi Đề 1 trong hàng chờ: nhập `6 > 5` bị chặn trên UI (*"Điểm tiêu chí ... phải trong khoảng 0 – 5"*); chấm Q5 (`4/5 + 4/5 → 9.6đ`) và Q6 (`5/5 + 4/5 → 11.4đ`) cập nhật điểm thực & ghi đủ 2 dòng `Chấm điểm` trong `Lịch sử điều chỉnh điểm`. |
| `BG-W5-03` | Công bố điểm (Publish / Release) | Instructor + Student | **PASS** | Khi Q6 chưa chấm, `POST /release` bị chặn `409` (*"Còn câu tự luận chưa chấm nên chưa thể công bố"*); sau khi chấm đủ Q6, công bố thành công (*"Đã công bố kết quả cho [STAGING-FIXTURE] Học viên LMS33"*), học viên thấy ngay `Đạt · 11.4/12 (95%)` trên `/dashboard/competency`. |
| `BG-W5-04` | Luồng Phúc khảo (Appeals) hai chiều | Student + Instructor | **PASS** | Trước công bố bị chặn `400 ATTEMPT_NOT_RELEASED`; sau công bố gửi phúc khảo thành công, gửi trùng bị chặn `409 APPEAL_ALREADY_OPEN`; phía GV để trống lý do bị chặn cảnh báo bắt buộc (≥ 3 ký tự); duyệt `RESOLVED` với `11.8` + lý do → cập nhật điểm `11.4 → 11.8`, ghi `Điều chỉnh điểm (REGRADE)` trong Audit Log; phía HV thấy ngay `Đã chấp nhận · 11.8/12` kèm phản hồi GV. |
| `BG-W5-05` | Phổ điểm 7 khoảng & Item Analysis ($p$, $D$, phương án nhiễu) | Instructor | **PASS** | Kiểm chứng cả `n = 0` (`sampleSize=0, mean=null, smallSampleWarning=true`) và `n = 1 < 15`: hiện cảnh báo *"Cảnh báo cỡ mẫu nhỏ (n = 1 < 15)"*, biểu đồ SVG 7 khoảng (`0–2` đến `9–10`) trục tung từ 0, bảng Item Analysis 6 câu & bộ lọc cờ chất lượng hoạt động đúng. |
| `BG-W5-06` | Hồ sơ năng lực, So sánh Trước/Sau & Nhóm cần hỗ trợ | Instructor + Student | **PASS** | Staff xem đủ hồ sơ năng lực theo chủ đề/chương, đối chiếu `PRE_TEST` (`50%`) vs `POST_TEST` (`75%`) hiện `+25%` (`improvedCount=1`) kèm cảnh báo cỡ mẫu `< 10`, danh sách `atRiskStudents` hiện đúng học viên có bài chưa đạt; Student chỉ thấy hồ sơ cá nhân (`/api/my/competency`). |
| `BG-W5-07` | Xuất báo cáo `.csv` & `.xlsx` | Instructor | **PASS** | Bấm nút UI `Xuất CSV` & `Xuất Excel (.xlsx)` báo tải thành công (`competency.csv`, `competency.xlsx`); xác minh đủ 3 bộ dữ liệu (`competency`, `item-analysis`, `at-risk`): cả 3 `.csv` trả `200` có UTF-8 BOM + đúng cột thật, cả 3 `.xlsx` trả `200` chuẩn ZIP PK (`2.5–3.5 KB`). |
| `BG-W5-08` | Kiểm soát truy cập theo vai trò (RBAC) | Admin / GV / GV khóa khác / HV / Thu hồi mềm | **PASS** | Học viên vào `/dashboard/competency` chỉ thấy `CompetencyStudentView` và gọi `/api/admin/competency/overview` bị `403`; `teacher-lms33` gọi overview/grading-queue của Course B (không phụ trách) bị `403`; học viên thu hồi mềm (`GUEST`/`REVOKED`) bị `403` trên toàn bộ endpoint. |

### 3.4. Ma trận Hiển thị, Responsive, Light/Dark & Toàn vẹn dữ liệu (`3/3 PASS`)

| Mã TC | Màn hình kiểm tra | Viewport × Giao diện | Trạng thái | Bằng chứng đo thực tế trên Preview 3.3 |
|---|---|---|---|---|
| `BG-VIS-01` | `/dashboard/exams` (danh sách + phòng thi đang làm + kết quả) | `1440×900`, `768×1024`, `390×844` × Light & Dark (6 tổ hợp) | **PASS** | 6/6 tổ hợp `overflow = 0` (`scrollWidth === innerWidth`), `hasRawLigature = false`, `0` lỗi console, bố cục `ExamRoomView` (`e3fb217`) nguyên vẹn. |
| `BG-VIS-02` | `/dashboard/practice` (tổng quan + phiên luyện tập + nhắc lịch) | `1440×900`, `768×1024`, `390×844` × Light & Dark (6 tổ hợp) | **PASS** | 6/6 tổ hợp `overflow = 0`, `hasRawLigature = false`, `0` màu tím, `0` dữ liệu giả, tương phản Light/Dark rõ. |
| `BG-VIS-03` | `/dashboard/competency` (Staff 3 tab + Student View) | `1440×900`, `768×1024`, `390×844` × Light & Dark (24 tổ hợp: 18 Staff + 6 Student) | **PASS** | 24/24 tổ hợp `overflow = 0`, `hasRawLigature = false`, bảng cuộn gọn trong `overflow-x-auto`, biểu đồ SVG đọc rõ ở cả Light/Dark, `0` lỗi console sau bản sửa `9c7074d`. |

---

## 4. Kế hoạch Bàn giao Giai đoạn 2 — Thiết kế lại 3 Portal (CHƯA TRIỂN KHAI — CHỜ CHỐT MỞ GIAI ĐOẠN 2)

> **Cổng điều kiện:** Browser Gate Wave 3–5 đã **PASS 25/25** trên Preview 3.3 (`8750db4`). Giai đoạn 2 (Wave 6.1 → Wave 6.2 → Wave 6.3) vẫn giữ trạng thái **CHƯA TRIỂN KHAI** theo kỷ luật bàn giao, sẵn sàng triển khai tuần tự ngay khi Main xác nhận CI xanh & mở khóa Giai đoạn 2.

### 4.1. Quy tắc thương hiệu & nghiệp vụ bất biến cho cả 3 Wave Redesign
1. **Hệ màu thương hiệu TQ Academy (áp từ `lam-giao-dien-web-tq` & chỉ đạo người dùng):**
   - Xanh dương chủ đạo `#086fb5` / `#0a54c2` (nền nhẹ `#eaf2ff`), Navy `#182033`, Xanh lá trạng thái `#0e7a5f`, Điểm nhấn cam `#f05a28` / `#ec6a31` (nền nhẹ `#fff0e7`), nền trang `#f7f9fc`, chữ phụ `#5f6b7e`, viền `#e4eaf2`; giữ nguyên logo TQ Academy màu gốc.
   - Hỗ trợ đầy đủ **Light & Dark mode** với tương phản đạt chuẩn và điều hướng bàn phím (`focus-visible`, `Esc`, `Tab`).
2. **Loại bỏ tuyệt đối khỏi mọi màn hình (dù xuất hiện trên ảnh tham chiếu):**
   - Toàn bộ tông **tím / violet / hồng / indigo** (bao gồm việc dọn `#4338CA`/`indigo-*` đang tồn tại ở `PORTAL_TEACHER` trong `frontend/src/lib/constants.ts`).
   - Toàn bộ **ảnh người / avatar ảnh thật**, **ảnh phong cảnh**, **hình minh họa 3D/trang trí nền**.
   - Toàn bộ **số liệu mẫu / giả lập** và **tính năng không có trong hệ thống** (Chat AI *Meet Nova AI*, *AI Admission Prediction*, *AI Fee Defaulter Risk Alerts*, *AI-powered Inquiry Follow-up*, *AI Insights of the Day*, *Smart Automation Status*, *AI Magic credits*, *Storage quota*, nút *Try Pro Free*).
3. **Quy tắc nghiệp vụ Web TQ bắt buộc giữ nguyên:**
   - **Không hiển thị** mục *"Ghi danh & Duyệt đơn"* trên menu quản trị; giữ gọn, không lặp thẻ lối tắt dư thừa đã có sẵn trên thanh điều hướng.
   - **Không cho học viên tự chọn ca học** trên bất kỳ màn hình nào (trung tâm sắp xếp toàn bộ ca học/lớp học).
   - Chỉ hiển thị module gắn với **API/dữ liệu thật**; khi chưa có dữ liệu phải hiển thị trạng thái rỗng minh bạch.
   - **Responsive theo tỉ lệ & phân cấp:** chuyển cột mượt từ Desktop (`1440`) → Tablet (`768`) → Mobile (`390`), không nhồi bố cục desktop vào mobile, 0 tràn ngang.
   - **Bảo toàn 100% chức năng hiện hữu** (bao gồm toàn bộ LMS 3.0–3.3 Wave 1–5 và 4 màn hình Khảo thí & Phân tích).

### 4.2. Ánh xạ 3 ảnh tham chiếu "Giao diện mục tiêu"

| Wave | Portal mục tiêu | Ảnh tham chiếu (đã đọc trực tiếp) | Khung bố cục giữ từ ảnh mẫu | Module thật TQ Academy & API nguồn | Thành phần mẫu BẮT BUỘC LOẠI BỎ |
|---|---|---|---|---|---|
| **Wave 6.1** | **Admin Command Center** (`/dashboard` vai trò `ADMIN`, `Sidebar.tsx`, `DashboardNav.tsx`, `AdminCommandCenter.tsx`) | **REF-A** — EduNova Admin (`1147×860`) | Sidebar trái nhóm gọn + Topbar tìm kiếm toàn cục, hàng KPI vận hành, khu quản lý khóa/lớp + hành động nhanh không trùng sidebar, cột phải lịch hôm nay & việc cần xử lý. | `GET /api/admin/stats`, `/api/admin/schedules/timetable`, `/api/admin/grading-queue`, `/api/admin/competency/overview`, `/api/my/notifications` | *Ghi danh & Duyệt đơn*, *Meet Nova AI*, thẻ dự đoán/cảnh báo AI, avatar ảnh người, tím/violet, số liệu mẫu. |
| **Wave 6.2** | **Teacher Workspace** (`/dashboard` vai trò `INSTRUCTOR`, `Sidebar.tsx`, `DashboardNav.tsx`, `PORTAL_TEACHER` trong `constants.ts`) | **REF-T** — EMStudio (`1530×860`) | Sidebar trái chia nhóm rõ, cột trái banner chào mừng tối giản + lớp/bài dạy/kỳ thi tuần, cột giữa lịch dạy theo khung giờ hôm nay, cột phải lịch tháng + việc cần làm. | `GET /api/instructor/dashboard-summary`, `/api/admin/schedules`, `/api/admin/grading-queue`, `/api/admin/exams`, `/api/my/notifications` | Ảnh phong cảnh núi, *Try Pro Free*, *AI Magic credits*, *Storage*, avatar ảnh người, tím/hồng & `#4338CA`/`indigo-*` cũ. |
| **Wave 6.3** | **Student Learning Home** (`/dashboard` vai trò `HOC_VIEN`, `Sidebar.tsx`, `DashboardNav.tsx`, `StudentDashboardSchedule.tsx`) | **REF-S** — Ace Academy (`1147×860`) | Sidebar trái gọn, cột giữa tiếp tục học + lưới khóa học tiến độ thật + thành tích/năng lực/chứng nhận, cột phải lịch tháng + hạn bài & nhắc lịch luyện tập. | `useCourses` + `enrollments`, `StudentDashboardSchedule`, `/api/my/exams`, `/api/practice/overview`, `/api/my/competency`, `/api/my/certificates` | Hình 3D tím-hồng, gradient tím/hồng, avatar ảnh người, mọi UI chọn ca học, số liệu giả. |

### 4.3. Checklist ảnh Trước / Sau (Before / After) cho Wave 6.1, 6.2, 6.3
*(Giữ nguyên đầy đủ 6 bộ ảnh `W61-ADM-HOME`, `W61-ADM-NAV`, `W62-TCH-HOME`, `W62-TCH-FLOW`, `W63-STU-HOME`, `W63-STU-FLOW` trên cùng tài khoản staging, URL Preview 3.3, bộ viewport `1440×900` / `768×1024` / `390×844` và Light/Dark để người dùng duyệt trực quan.)*

---

## 5. Nhật ký thực thi & Tệp thay đổi

- **2026-12-25 00:34–00:39 (+07:00):** Nhận bàn giao Preview 3.3 `READY` + isolation schema `lms33` từ Data; kiểm tra thực tế đăng nhập/đăng xuất/SSO/replay 401/RBAC 3 vai trò trên built-in browser (không chạm tab Production).
- **2026-12-25 00:39–00:42 (+07:00):** Phát hiện schema `lms33` chưa có khóa/lớp/câu hỏi/đề thi; khởi tạo bộ fixture cô lập gắn nhãn `[STAGING-FIXTURE]` qua API quản trị trên Preview 3.3.
- **2026-12-25 00:42–00:54 (+07:00):** Chạy đạt 7/7 Wave 3 (`BG-W3-01..07`) và 6/7 Wave 4 (`BG-W4-01..06`). Phát hiện lỗi `React error #310` tại `GradingAppealQueuePanel.tsx`, sửa (`+3/-15`), kiểm tra `npx tsc --noEmit` & `npm run build` (`53/53`) PASS, đo 18/18 tổ hợp responsive phía Học viên (`0` overflow), phối hợp Backend đẩy SHA `9c7074d`.
- **2026-12-25 01:00–01:05 (+07:00):** Xác minh Preview 3.3 chạy bản `9c7074d` hết lỗi React #310; chạy đạt `BG-W5-02..08`, `BG-W4-07` (thu hồi mềm + khôi phục giữ lịch sử & mã HV `588892`), `BG-VIS-03` Staff (18/18 tổ hợp `0` overflow). Phát hiện `GET /api/admin/competency/overview` thiếu `rubricId` (`lms33CompetencyRoutes.ts:150`), chuyển Backend sửa & đẩy SHA `8750db4`.
- **2026-12-25 01:09 (+07:00):** Xác minh lại `BG-W5-01` trên Preview 3.3 (`8750db4`) PASS sau reload → chốt **25/25 PASS**.
- **Tệp thay đổi thuộc sở hữu Frontend:**
  - `frontend/src/components/assessment/GradingAppealQueuePanel.tsx` (đã commit/push bởi Backend tại `9c7074d`).
  - `docs/lms-3/LMS-3.3-BROWSER-GATE.md` (cập nhật kết quả cuối **25/25 PASS**, chưa commit để Backend/Main quản lý).
