# TQ Academy LMS 3.2 — Tiến độ Triển khai (PROGRESS)

- **Nhánh phát triển LMS 3.2:** `feat/lms-3.2-advanced-learning` (tách từ LMS 3.1 `f730a18` đã vượt CI 3/3 job và Preview 3.1 `READY`).
- **Môi trường dữ liệu 3.2 tách biệt:** Schema riêng `lms32` trên `tq-academy-staging` (giữ nguyên 100% schema `public` của Preview 3.1 và không chạm Production `main` `75a9f03`).
- **Quy tắc Gate:** Chỉ chuyển Wave tiếp theo khi toàn bộ tiêu chí bắt buộc của Wave hiện tại đạt thực tế (schema, migration, API/RBAC, unit/integration/E2E, build, trình duyệt Desktop/Tablet/Mobile Light/Dark, hồi quy 26/26 LMS 3.1).

## Bảng tổng hợp 3 Wave

| Wave | Tên giai đoạn | Phạm vi mã tiêu chí | Trạng thái | Checkpoint Commit | Ghi chú |
|---|---|---|---|---|---|
| **Wave 1** | Smart Learning Room | `LR01–LR05`, `Gate W1` | **PASS** | `d338c6c` | 28/28 Backend suites + PG PGlite RLS + Frontend build 51/51 + Chrome CDP E2E (Desktop/Tablet/Mobile, Light/Dark, Focus Mode, Notebook reload persistence, Offline/Online). |
| **Wave 2** | Interactive Lesson Builder | `LB01–LB05`, `Gate W2` | **PASS** | Checkpoint Wave 2 | 31/31 Backend suites + PG PGlite RLS (4 bảng) + Frontend build 51/51 + Chrome CDP E2E (Builder 3 vùng → Template → Auto-save → Preview → Publish v1 → History → Student Quick Check lưu bền sau reload, bài cũ giữ nguyên, 0 ghi `ExamAttempt`, Desktop/Tablet/Mobile Light/Dark 0 overflow). |
| **Wave 3** | Live Teaching Cockpit | `TC01–TC05`, `Gate W3` | **IN_PROGRESS** | — | Đang triển khai Data → Backend & Frontend song song. |

## Nhật ký thực thi
- **2026-12-21 18:18 (+07:00):** Khởi tạo nhánh `feat/lms-3.2-advanced-learning` từ `f730a18`; triển khai Data → Backend & Frontend Wave 1.
- **2026-12-21 18:40 (+07:00):** **Gate W1 PASS 100%** (commit `d338c6c`).
- **2026-12-21 18:59 (+07:00):** **Gate W2 PASS 100%.** Main phát hiện & đồng bộ 3 điểm lệch hợp đồng FE↔BE trước khi dựng bản (`QuickCheckBlockCard` đọc đủ `latestAttempt`/`revealed*` & gửi `answerText`, `TemplatesModal` gửi `title`, `QuestionBankModal` đọc `prompt`). Đã kiểm chứng toàn phần: Backend `31/31` bộ test PASS (`exit 0`), `PGlite` PostgreSQL PASS (`PASS_PG_W2`, idempotent 2 lần + RLS trên `LessonNote`, `LessonVersion`, `LessonTemplate`, `LessonQuickCheckAttempt`), Frontend `tsc` + `next build` (`51/51` trang + `/dashboard/instructor/lesson-builder/[lessonId]`), và Chrome CDP thật (`GATE_W2_BROWSER_PASS`, `overflow: false` 1440/768/390 Light/Dark, `qcPersisted: true`, `legacyIntact: true`, `examCountBefore === examCountAfter`, `pageErrors: []`, `failedApis: []`). Chuyển tiếp ngay sang Wave 3.
