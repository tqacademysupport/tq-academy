# TQ Academy LMS 3.2 — Tiến độ Triển khai (PROGRESS)

- **Nhánh phát triển LMS 3.2:** `feat/lms-3.2-advanced-learning` (tách từ LMS 3.1 `f730a18` đã vượt CI 3/3 job và Preview 3.1 `READY`).
- **Môi trường dữ liệu 3.2 tách biệt:** Schema riêng `lms32` trên `tq-academy-staging` (giữ nguyên 100% schema `public` của Preview 3.1 và không chạm Production `main` `75a9f03`).
- **Quy tắc Gate:** Chỉ chuyển Wave tiếp theo khi toàn bộ tiêu chí bắt buộc của Wave hiện tại đạt thực tế (schema, migration, API/RBAC, unit/integration/E2E, build, trình duyệt Desktop/Tablet/Mobile Light/Dark, hồi quy 26/26 LMS 3.1).

## Bảng tổng hợp 3 Wave

| Wave | Tên giai đoạn | Phạm vi mã tiêu chí | Trạng thái | Checkpoint Commit | Ghi chú |
|---|---|---|---|---|---|
| **Wave 1** | Smart Learning Room | `LR01–LR05`, `Gate W1` | **PASS** | `d338c6c` | 28/28 Backend suites + PG PGlite RLS + Frontend build 51/51 + Chrome CDP E2E (Desktop/Tablet/Mobile, Light/Dark, Focus Mode, Notebook reload persistence, Offline/Online). |
| **Wave 2** | Interactive Lesson Builder | `LB01–LB05`, `Gate W2` | **PASS** | `039cea6` | 31/31 Backend suites + PG PGlite RLS (4 bảng) + Frontend build 51/51 + Chrome CDP E2E (Builder 3 vùng → Template → Auto-save → Preview → Publish v1 → History → Student Quick Check lưu bền sau reload, bài cũ giữ nguyên, 0 ghi `ExamAttempt`, Desktop/Tablet/Mobile Light/Dark 0 overflow). |
| **Wave 3** | Live Teaching Cockpit | `TC01–TC05`, `Gate W3` | **PASS** | `03acba0` | 33/33 Backend suites + PG PGlite RLS (9/9 bảng mới) + Frontend build 51/51 + Chrome CDP E2E + bản ghi tương tác 25 khung hình (`GATE_W3_BROWSER_PASS`, điểm danh thủ công + lịch sử chỉnh sửa, giáo án & ghi chú, Poll 4 loại + học viên phản hồi + biểu đồ `1 · 100%`, Kho nhận xét mẫu Rubric, Báo cáo tổng kết chia sẻ đúng quyền). |
| **UI Polish** | 4 Màn hình Khảo thí & Phân tích | Exam Room, Split-Pane Builder, Practice Visuals, Analytics | **PASS** | Checkpoint UI Polish | Nâng cấp giao diện 4 màn hình theo mẫu thiết kế trên hệ màu TQ Academy (`#0A54C2` / `#0E7A5F` / `#17325C`, không tím, không ảnh người, 100% API thật): `tsc` 0 lỗi, `next build` 51/51 đạt, Chrome CDP Desktop/Tablet/Mobile Light & Dark `UI4_POLISH_BROWSER_PASS` (0 lỗi trang, 0 API lỗi, 0 tràn ngang). |

## Nhật ký thực thi
- **2026-12-21 18:18 (+07:00):** Khởi tạo nhánh `feat/lms-3.2-advanced-learning` từ `f730a18`; triển khai Data → Backend & Frontend Wave 1.
- **2026-12-21 18:40 (+07:00):** **Gate W1 PASS 100%** (commit `d338c6c`).
- **2026-12-21 18:59 (+07:00):** **Gate W2 PASS 100%** (commit `039cea6`).
- **2026-12-21 19:47 (+07:00):** **Gate W3 PASS 100%** (commit `03acba0`). Main đối chiếu & đồng bộ 7 điểm hợp đồng FE↔BE (`availableSessionDates`, `roster.attendance`, `attendanceAuditLogs`, `poll.stats`, `contentCompletion`/`interactionSummary`, `myAttendance`/`completedTopics`) và vá lỗi thông báo điểm danh tự ẩn sau reload. Đã kiểm chứng: Backend `33/33` bộ test PASS (`exit 0`), `PGlite` PostgreSQL PASS (`PASS_PG_W1_W2_W3`, 9/9 bảng mới bật RLS), Frontend `tsc` + `next build` PASS, Chrome CDP thật `GATE_W3_BROWSER_PASS` (Desktop/Tablet/Mobile Light/Dark 0 tràn ngang, điểm danh + lịch sử + poll + học viên phản hồi + báo cáo chia sẻ đúng quyền + biểu đồ `1 · 100%` + bản ghi tương tác `lms32-live-cockpit-interaction.gif`).
- **2026-12-21 20:13 (+07:00):** Hoàn tất hạ tầng Preview 3.2 độc lập trên schema `lms32` (`99/99` bảng RLS verified, 0 đồng), PR #6 (`7/7` CI xanh), Preview 3.2 live `READY` (`HTTP 200` Cookie-only E2E Wave 1–3 đạt); Preview 3.1 (`public`) & Production (`main` `75a9f03`) nguyên vẹn 100%.
- **2026-12-21 20:30 (+07:00):** **UI Polish 4 màn hình Khảo thí & Phân tích PASS 100%:** nâng cấp Phòng thi trực tuyến (`ExamRoomView.tsx`), Trình dựng đề 2 cột (`QuestionBankPickerModal.tsx`), Tổng quan & Báo cáo điểm luyện tập (`StudentPracticeVisuals.tsx`, `ExamResultView.tsx`) và Bảng phân tích 3 tab (`AnalyticsCharts.tsx`, `admin/analytics/page.tsx`); kiểm chứng trình duyệt thật Light/Dark & Desktop/Tablet/Mobile (`UI4_POLISH_BROWSER_PASS`, 0 tràn ngang, 0 lỗi API/console).
