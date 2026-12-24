# TQ Academy LMS 3.2 — Release Notes (Preview / Staging Only)

- **Phiên bản:** LMS 3.2 — Advanced Learning Experience (Wave 1 + Wave 2 + Wave 3)
- **Nhánh phát triển:** `feat/lms-3.2-advanced-learning` (tách từ LMS 3.1 `f730a18`)
- **Trạng thái triển khai:** **Preview 3.2 độc lập** — **KHÔNG** gộp vào `main`, **KHÔNG** chạy migration Production, **KHÔNG** ảnh hưởng Preview 3.1 (`feat/lms-3.1-ux-qa`, schema `public`) hay Production (`www.tqacademy.click` / `lms.tqacademy.click`).
- **Tách biệt dữ liệu & chi phí:** Sử dụng schema PostgreSQL tách biệt **`lms32`** trên dự án Staging miễn phí `tq-academy-staging` (`0 đồng/tháng`), 100% dữ liệu tổng hợp `@tqacademy.test`, 100% bảng bật RLS chặn `anon`/`authenticated`.

## 1. Tính năng đã hoàn thành (Wave 1 → Wave 3)

### Wave 1 — Smart Learning Room (`LR01–LR05` · `Gate W1 PASS`)
- Phòng học bài giảng tập trung (`/dashboard/learn/[courseId]`): trình phát lớn, mục lục chương/bài thu gọn & drawer trên màn hẹp, Chế độ tập trung (`Esc` thoát), phím tắt `N`, `[`, `]`, hỗ trợ Desktop/Tablet/Mobile & Light/Dark Mode.
- Trình phát video thông minh (`SmartVideoPlayer`): tốc độ phát `0.5x–2x`, toàn màn hình, mốc chương video, phụ đề `.vtt` khi có, tự động lưu vị trí & đồng bộ đa thiết bị, hàng đợi ngoại tuyến tự gửi bù khi có mạng; nguồn nhúng YouTube/Drive hiển thị trung thực (không giả lập telemetry).
- Sổ tay học tập cá nhân (`LessonNote`): ghi chú gắn mốc giây, bấm tua video, sửa/tìm/xóa, đánh dấu quan trọng (`isBookmark`), cô lập tuyệt đối theo học viên & bài giảng.
- 5 tab học liệu liên kết: Nội dung bài học, Tài liệu, Ghi chú cá nhân, Bài tập thực hành (deep-link `/dashboard/assignments?id=...`), Hỏi đáp giảng viên.
- Kiểm soát tiến độ phía Backend: hợp nhất khoảng xem (`mergeWatchedRanges`) chống cộng trùng khi mở nhiều tab với khóa lạc quan `sessionRevision`, ngưỡng xem ≥85% chống tua giả, thu hồi quyền học trả `403 LMS_ACCESS_REQUIRED` tức thì.

### Wave 2 — Interactive Lesson Builder (`LB01–LB05` · `Gate W2 PASS`)
- Trình soạn bài trực quan 3 vùng (`/dashboard/instructor/lesson-builder/[lessonId]`): đủ **10 loại khối** (`HEADING`, `RICH_TEXT`, `IMAGE`, `VIDEO`, `ATTACHMENT`, `TABLE`, `CALLOUT`, `EXAMPLE`, `QUICK_CHECK`, `ASSIGNMENT`), kéo-thả + nút/phím lên-xuống (`Alt+↑/↓`), nhân bản & xóa khối, mở trực tiếp từ `CurriculumManagerModal`.
- Xuất bản & quản lý phiên bản (`LessonVersion`): tự lưu nháp sau 1.5s không đè bản công bố, xem trước như học viên (Máy tính/Điện thoại), chặn công bố bài lỗi (`400 validationErrors`), lịch sử & khôi phục phiên bản, giữ nguyên 100% `LessonProgress` / `AssignmentSubmission` và tương thích ngược hoàn toàn với bài giảng cũ (`publishedVersion = 0`).
- **Quick Knowledge Check (`LessonQuickCheckAttempt`)**: chấm server-side đủ 4 dạng (`SINGLE_CHOICE`, `MULTI_CHOICE`, `TRUE_FALSE`, `SHORT_ANSWER`), phản hồi & giải thích tức thì, giới hạn số lần làm lại, ẩn đáp án trước khi nộp và **tách biệt tuyệt đối khỏi `ExamAttempt` / sổ điểm chính thức**.
- Tái sử dụng & an toàn: nhân bản bài giảng, mẫu bài giảng (`LessonTemplate` + 3 mẫu hệ thống), nhập nội dung bài cũ, chèn câu hỏi từ ngân hàng đúng khóa; lọc HTML/XSS phía server (`sanitizeRichHtml`), kiểm định dạng/kích thước tệp (chặn `.exe`/quá 50MB).

### Wave 3 — Live Teaching Cockpit (`TC01–TC05` · `Gate W3 PASS`)
- Buồng lái giảng dạy 1 màn hình (`/dashboard/instructor/cockpit/[scheduleId]`): mở trực tiếp từ trang Quản lý lịch & lớp (`InstructorScheduleWorkspace`), tích hợp nút Google Meet, bộ chọn buổi, Giao bài nhanh, Báo cáo tổng kết và liên kết Bảng điểm/Xuất CSV.
- Điểm danh nâng cao & trung thực (`AttendanceAuditLog`): 4 trạng thái (`Có mặt`, `Đi muộn`, `Vắng có phép`, `Vắng không phép`), ghi chú, đánh dấu nhanh, tỷ lệ chuyên cần và lịch sử mọi thay đổi; **không giả lập điểm danh tự động từ Google Meet**.
- Tương tác trực tiếp buổi học (`LiveSessionPoll`, `LiveSessionPollResponse`): 4 loại (`Câu hỏi nhanh`, `Khảo sát`, `Kiểm tra kiến thức`, `Phản hồi`), biểu đồ thống kê theo lớp; học viên lớp đó trả lời ngay trong `/dashboard/schedule` (`StudentLiveSessionCard`).
- Hỗ trợ chấm bài (`RubricCommentBank`): hàng chờ chấm bài & danh sách học viên cần hỗ trợ (`atRiskStudents`), Kho nhận xét mẫu tích hợp 1 chạm trực tiếp vào `GradingWorkspace` & thư viện Rubric 3.0.
- Báo cáo tổng kết buổi giảng (`LiveSessionNote`): chuyên cần, % hoàn thành chủ đề giáo án, thống kê tương tác, học viên cần hỗ trợ, bài tập sau buổi, ghi chú tổng kết, lưu trữ, In/PDF và chia sẻ **bản rút gọn đúng quyền** cho học viên lớp đó (không lộ PII học viên khác).

### Nâng cấp UI/UX 4 màn hình Khảo thí & Phân tích (Assessment & Analytics UI Polish)
- **Phòng thi trực tuyến (`ExamRoomView.tsx`):** lưới điều hướng câu hỏi + đồng hồ đếm ngược theo server ở cột trái, cột trạng thái `CÂU HỎI #` nền navy `#17325C` kèm cờ đánh dấu, khung đáp án A/B/C/D rộng thoáng và thanh điều hướng `< Câu trước / 1/N / Câu tiếp > / Nộp bài`.
- **Trình dựng đề thi 2 cột (`QuestionBankPickerModal.tsx`):** bố cục chia đôi Ngân hàng câu hỏi (`#0A54C2`) ↔ Đề thi của bạn (`#0E7A5F`), tìm/lọc, mở rộng xem đáp án, kéo-thả/đổi thứ tự, sửa điểm trực tiếp từng câu, thống kê đề thi và lưu thẳng qua `PUT /api/admin/exams/:id/bank-questions`.
- **Tổng quan luyện tập & Báo cáo kết quả (`StudentPracticeVisuals.tsx`, `ExamResultView.tsx`):** thanh hiệu suất 30 vạch phân đoạn, đồng hồ bán nguyệt `ScoreGauge`, biểu đồ cột hoạt động luyện tập `ActivityBars` và thẻ xem lại bài làm 2 cột kèm dấu kiểm và lời giải thích.
- **Phân tích hiệu suất đào tạo (`AnalyticsCharts.tsx`, `/dashboard/admin/analytics`):** tách 3 tab (`Tổng quan`, `Hiệu suất`, `Hồ sơ học viên`), cụm 2×2 thẻ KPI + biểu đồ `DonutChart`, đường xu hướng mượt `TrendAreaChart` kèm đường trung bình và biểu đồ thanh ngang `HBarList` lọc theo khóa học — giữ nguyên 100% dữ liệu API thật, hỗ trợ Light/Dark Mode và 0 tràn ngang trên Desktop/Tablet/Mobile.

## 2. Giới hạn hiện tại (trung thực & minh bạch)
- **Video nhúng ngoài (YouTube/Google Drive iframe):** không cung cấp telemetry từng giây đáng tin cậy nên hệ thống hiển thị rõ giới hạn và không giả lập tiến độ xem hay tự hoàn thành.
- **Điểm danh buổi trực tiếp:** thực hiện thủ công bởi giảng viên/học vụ (Google Meet Free/Workspace không cung cấp webhook điểm danh miễn phí); mọi chỉnh sửa được ghi dấu vết trong `AttendanceAuditLog`.
- **Tương tác buổi học (Live Poll):** cập nhật qua tải lại / nút `"Làm mới kết quả"` (HTTP polling thân thiện serverless Vercel thay vì WebSocket stateful), đủ ổn định trên môi trường Vercel 0 đồng.
- **AI tính năng phụ trợ:** tiếp tục tắt mặc định trên Preview/Staging (`ai_tutor_enabled=false`, `ai_teacher_assist_enabled=false`) để không phát sinh chi phí API.

## 3. Kế hoạch phát hành & Rollback (chỉ thực hiện khi người dùng phê duyệt riêng)
1. **Phát hành Production (khi được duyệt):** sao lưu DB Production → chạy tuần tự 3 tệp SQL PostgreSQL cộng dồn idempotent (`20261221183000`, `20261221190000`, `20261221200000`, 0 `DROP`, có sẵn `ENABLE ROW LEVEL SECURITY` + `REVOKE ALL`) → chạy kiểm chứng RLS → gộp PR LMS 3.2 sau khi LMS 3.1 đã ổn định.
2. **Rollback an toàn:** mọi thay đổi schema LMS 3.2 đều **chỉ cộng dồn (additive-only)** với giá trị mặc định an toàn; khi cần quay lui, chỉ cần rollback mã/deployment về phiên bản trước mà **không cần `DROP` bảng hay cột**, bảo toàn 100% dữ liệu học viên, điểm danh, tiến độ và sổ điểm.
