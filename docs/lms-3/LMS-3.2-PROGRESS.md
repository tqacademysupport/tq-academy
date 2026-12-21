# TQ Academy LMS 3.2 — Tiến độ Triển khai (PROGRESS)

- **Nhánh phát triển LMS 3.2:** `feat/lms-3.2-advanced-learning` (tách từ LMS 3.1 `f730a18` đã vượt CI 3/3 job và Preview 3.1 `READY`).
- **Môi trường dữ liệu 3.2 tách biệt:** Schema riêng `lms32` trên `tq-academy-staging` (giữ nguyên 100% schema `public` của Preview 3.1 và không chạm Production `main` `75a9f03`).
- **Quy tắc Gate:** Chỉ chuyển Wave tiếp theo khi toàn bộ tiêu chí bắt buộc của Wave hiện tại đạt thực tế (schema, migration, API/RBAC, unit/integration/E2E, build, trình duyệt Desktop/Tablet/Mobile Light/Dark, hồi quy 26/26 LMS 3.1).

## Bảng tổng hợp 3 Wave

| Wave | Tên giai đoạn | Phạm vi mã tiêu chí | Trạng thái | Checkpoint Commit | Ghi chú |
|---|---|---|---|---|---|
| **Wave 1** | Smart Learning Room | `LR01–LR05`, `Gate W1` | **PASS** | Checkpoint Wave 1 | 28/28 Backend suites + PG PGlite RLS + Frontend build 51/51 + Chrome CDP E2E (Desktop/Tablet/Mobile, Light/Dark, Focus Mode, Notebook reload persistence, Offline/Online). |
| **Wave 2** | Interactive Lesson Builder | `LB01–LB05`, `Gate W2` | **IN_PROGRESS** | — | Đang triển khai Data → Backend & Frontend song song. |
| **Wave 3** | Live Teaching Cockpit | `TC01–TC05`, `Gate W3` | **PENDING** | — | Chờ Gate W2 PASS 100%. |

## Nhật ký thực thi
- **2026-12-21 18:18 (+07:00):** Khởi tạo nhánh `feat/lms-3.2-advanced-learning` từ `f730a18`; triển khai Data → Backend & Frontend Wave 1.
- **2026-12-21 18:40 (+07:00):** **Gate W1 PASS 100%.** Đã vá 2 lỗi thật phát hiện trong QA (`LessonContextTabs` liên kết bài tập `?id=` và `SmartVideoPlayer` thanh âm lượng không bị CSS toàn cục đẩy xuống dòng). Đã chạy kiểm chứng: Backend `28/28` bộ test (`tsc --noEmit` 0 lỗi, `test:lms32:w1`, `lms32-wave1-migration.test.ts` và toàn bộ 26 bộ LMS 3.1), PostgreSQL `PGlite` (migration 2 lần idempotent + RLS `LessonNote`), Frontend `tsc` + `next build` (`51/51` trang), và trình duyệt Chrome thật (`GATE_W1_BROWSER_PASS`, `overflow: false` trên 1440/768/390 Light/Dark, `hasToken: false`, ghi chú lưu bền sau tải lại, biểu ngữ ngoại tuyến/phục hồi, `pageErrors: []`, `failedApis: []`). Chuyển tiếp ngay sang Wave 2.
