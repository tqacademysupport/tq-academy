# TQ Academy LMS 3.0 — UI Specification & Design System

## 1. Hệ màu & Token (Light / Dark)
- **Thương hiệu gốc:** Xanh dương chính `#0A54C2` / `#086FB5` (Primary CTA), Cam nhấn `#F05A28` (Accent/Alert nhẹ). Logo TQ ACADEMY luôn giữ nguyên màu gốc.
- **Trạng thái (luôn kèm nhãn chữ, không chỉ dựa vào màu):**
  - Thành công / Đạt: `#146B34` / `#E6F5F0`
  - Chờ xử lý / Nháp: `#B45309` / `#FEF3C7`
  - Lỗi / Quá hạn / Cảnh báo: `#DC2626` / `#FEF2F2`
  - Công nghệ / Hỏi đáp / AI: `#4338CA` / `#EEF2FF`
- **Bề mặt:** Nền canvas `#F7F9FC` (dark `#0B1120`), Card `#FFFFFF` (dark `#111827`), viền nhẹ `#E4EAF2` (dark `#1E293B`).
- **Quy tắc Light Mode:** Mọi phần tử dùng `text-white` trên nền màu đậm (`#0A54C2`, `#0844A0`, `#0F2350`, `#146B34`, `#4338CA`, `rose-600`) phải nằm trong whitelist của `frontend/src/app/globals.css`.

## 2. Typography & Bố cục
- Font chính: `Inter` (hỗ trợ đầy đủ dấu tiếng Việt), `tabular-nums` cho toàn bộ số KPI, điểm số, giờ học, bảng dữ liệu.
- Tỷ lệ chữ: Tiêu đề trang `24px` (`font-bold tracking-tight`), tiêu đề mục `16–18px`, thân văn bản `14–16px`, nhãn nghiệp vụ `13–14px`, metadata `11–12.5px`.
- Bố cục chuẩn: Sidebar rộng `256px` (thu gọn `72px`), Topbar `64px` (Breadcrumb + nút điều hướng nhanh `Ctrl+K` + tìm kiếm + chuông thông báo + tài khoản + `Đăng xuất`), vùng nội dung tối đa `1400px`.

## 3. Phân tách 3 Portal & Sitemap

| Portal | Huy hiệu | Nhóm Sidebar | Màn hình trọng tâm |
|---|---|---|---|
| **Admin Portal** | Navy/Blue `#0A54C2` | Điều hành · Học vụ & Lớp học · Đào tạo & Khảo thí · Vận hành & Hệ thống (thu gọn mặc định) | Admin Overview (4 KPI vận hành học vụ ưu tiên, KHÔNG đặt doanh thu làm trọng tâm LMS), Learning Analytics, Lịch & Lớp học (xếp/chuyển lớp/phản hồi lịch), Khóa học & Giáo trình, Đề thi & Ngân hàng câu hỏi, Chấm bài & Rubric, Chứng nhận, Thành viên & Phân quyền |
| **Teacher Portal** | Indigo `#4338CA` | Giảng dạy · Lớp học & Điểm danh · Khảo thí & Chấm bài · Học liệu & Thông báo | Teacher Workspace (Lớp dạy hôm nay, hàng chờ chấm bài, câu hỏi chưa trả lời, buổi thiếu link/tài liệu), Session Workspace (mở phòng, điểm danh 1 chạm, video/tài liệu, giao bài), Ngân hàng câu hỏi & Đề thi, Chấm bài 2 cột + Rubric & Sổ điểm, Learning Analytics lớp phụ trách |
| **Student Portal** | Brand Blue `#086FB5` + chấm tiến độ xanh lục | Học tập · Khảo thí & Kết quả · Học liệu & Hỗ trợ | Student Dashboard (Buổi tiếp theo + Vào học ưu tiên số 1, 4 trạng thái placement), Lớp học của tôi, Phòng học bài giảng (video/tài liệu/tiến độ/ghi chú/AI Tutor khi bật), Lịch học & Báo vướng lịch (2.0), Bài tập, Phòng thi trực tuyến, Bảng điểm & Rubric, Chứng nhận |

## 4. Quy tắc trạng thái & Responsive
- Mọi màn hình dữ liệu bắt buộc đủ 5 trạng thái: **Đang tải (Skeleton)**, **Rỗng (EmptyState có hành động rõ)**, **Lỗi + Thử lại**, **Không đủ quyền (403)**, **Dữ liệu thật (giá trị 0 hiển thị rõ `0`, không ẩn hoặc thay số giả)**.
- Kiểm tra không vỡ layout / không cuộn ngang toàn trang ở 7 mốc: `390px`, `768px`, `1024px`, `1280px`, `1366px`, `1440px`, `1920px`.
- Không dùng ảnh người hay ảnh stock trang trí trên giao diện nền; không dùng emoji làm icon điều hướng.

## 5. Chuẩn hóa LMS 3.1 (Design System, Duotone SVG & Trực quan hóa)
- **Token thống nhất (`globals.css`):** Khai báo biến `--lms-bg`, `--lms-surface`, `--lms-border`, `--lms-accent`, `--ease-out` cùng lớp tái sử dụng `.tq-card`, `.tq-kpi`, `.tq-badge`, `.tq-section-title` đồng nhất cả Light & Dark Mode.
- **Icon Duotone & Hình minh họa KPI (`DuotoneIcon.tsx`):** Chuẩn hóa bộ 36+ icon SVG Duotone 2 lớp (`fill` mờ 16% + `stroke` 1.75px sắc nét) dùng đồng bộ cho Sidebar 3 Portal, Topbar, Quick Actions và KPI Learning Analytics; cùng 8 hình minh họa vector `<KpiIllustration />` cho KPI Admin Command Center & Teacher Workspace.
- **Sidebar 3 Portal:** Thanh nhấn trái `border-l` khi mục đang mở, nhóm điều hướng gọn, tooltip khi thu gọn (`72px`), drawer mobile hỗ trợ `Escape` và `aria-expanded`.
- **Biểu đồ & Chấm điểm:** Learning Analytics dùng biểu đồ xu hướng SVG (`TrendChart`, trục tung số nguyên sạch không lặp mốc) + biểu đồ so sánh theo khóa học (`CourseGroupChart`) kèm drill-down và bảng số liệu truy cập được; Grading Workspace hỗ trợ chip chọn nhanh mức Rubric & phím tắt `Escape`; Phòng học bài giảng tự làm sạch thẻ HTML thừa, chuẩn hóa tiêu đề `Chương/Bài` và breadcrumb `Phòng học bài giảng`.
