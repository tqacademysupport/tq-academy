# TQ Academy LMS 3.2 — Tiến độ Triển khai (PROGRESS)

- **Nhánh phát triển LMS 3.2:** `feat/lms-3.2-advanced-learning` (tách từ LMS 3.1 `f730a18` đã vượt CI 3/3 job và Preview 3.1 `READY`).
- **Môi trường dữ liệu 3.2 tách biệt:** Schema riêng `lms32` trên `tq-academy-staging` (giữ nguyên 100% schema `public` của Preview 3.1 và không chạm Production `main` `75a9f03`).
- **Quy tắc Gate:** Chỉ chuyển Wave tiếp theo khi toàn bộ tiêu chí bắt buộc của Wave hiện tại đạt thực tế (schema, migration, API/RBAC, unit/integration/E2E, build, trình duyệt Desktop/Tablet/Mobile Light/Dark, hồi quy 26/26 LMS 3.1).

## Bảng tổng hợp 3 Wave

| Wave | Tên giai đoạn | Phạm vi mã tiêu chí | Trạng thái | Checkpoint Commit | Ghi chú |
|---|---|---|---|---|---|
| **Wave 1** | Smart Learning Room | `LR01–LR05`, `Gate W1` | **PASS** | `d338c6c` | 28/28 Backend suites + PG PGlite RLS + Frontend build 51/51 + Chrome CDP E2E (Desktop/Tablet/Mobile, Light/Dark, Focus Mode, Notebook reload persistence, Offline/Online). |
| **Wave 2** | Interactive Lesson Builder | `LB01–LB05`, `Gate W2` | **PASS** | `039cea6` | 31/31 Backend suites + PG PGlite RLS (4 bảng) + Frontend build 51/51 + Chrome CDP E2E (Builder 3 vùng → Template → Auto-save → Preview → Publish v1 → History → Student Quick Check lưu bền sau reload, bài cũ giữ nguyên, 0 ghi `ExamAttempt`, Desktop/Tablet/Mobile Light/Dark 0 overflow). |
| **Wave 3** | Live Teaching Cockpit | `TC01–TC05`, `Gate W3` | **PASS** | Checkpoint Wave 3 | 33/33 Backend suites + PG PGlite RLS (9/9 bảng mới) + Frontend build 51/51 + Chrome CDP E2E + bản ghi tương tác 25 khung hình (`GATE_W3_BROWSER_PASS`, điểm danh thủ công + lịch sử chỉnh sửa, giáo án & ghi chú, Poll 4 loại + học viên phản hồi + biểu đồ `1 · 100%`, Kho nhận xét mẫu Rubric, Báo cáo tổng kết chia sẻ đúng quyền). |

## Nhật ký thực thi
- **2026-12-21 18:18 (+07:00):** Khởi tạo nhánh `feat/lms-3.2-advanced-learning` từ `f730a18`; triển khai Data → Backend & Frontend Wave 1.
- **2026-12-21 18:40 (+07:00):** **Gate W1 PASS 100%** (commit `d338c6c`).
- **2026-12-21 18:59 (+07:00):** **Gate W2 PASS 100%** (commit `039cea6`).
- **2026-12-21 19:47 (+07:00):** **Gate W3 PASS 100%.** Main đối chiếu & đồng bộ 7 điểm hợp đồng FE↔BE (`availableSessionDates`, `roster.attendance`, `attendanceAuditLogs`, `poll.stats`, `contentCompletion`/`interactionSummary`, `myAttendance`/`completedTopics`) và vá lỗi thông báo điểm danh tự ẩn sau reload. Đã kiểm chứng: Backend `33/33` bộ test PASS (`exit 0`), `PGlite` PostgreSQL PASS (`PASS_PG_W1_W2_W3`, 9/9 bảng mới bật RLS), Frontend `tsc` + `next build` PASS, Chrome CDP thật `GATE_W3_BROWSER_PASS` (Desktop/Tablet/Mobile Light/Dark 0 tràn ngang, điểm danh + lịch sử + poll + học viên phản hồi + báo cáo chia sẻ đúng quyền + biểu đồ `1 · 100%` + bản ghi tương tác `lms32-live-cockpit-interaction.gif`).
- **2026-12-21 19:50 (+07:00):** Khởi tạo schema PostgreSQL tách biệt `lms32` trên Staging `tq-academy-staging` (0 đồng, giữ nguyên 100% schema `public` của Preview 3.1 và không chạm Production), cập nhật CI chạy 32 bộ Backend + PostgreSQL 16 RLS 99 bảng + Frontend build, chuẩn bị mở PR riêng cho LMS 3.2.
