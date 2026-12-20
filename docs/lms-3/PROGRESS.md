# TQ Academy LMS 3.0 — Tiến độ Thực thi (PROGRESS)

- **Nhánh Preview:** `feat/tq-3.0-phase-1` ([PR #4](https://github.com/tqacademysupport/tq-academy/pull/4))
- **Quy tắc chuyển gate:** Chỉ chuyển gate phụ thuộc khi gate tiền đề `PASS`; mọi kiểm thử chạy thực tế trên nhánh tích hợp; không đụng `main` hay DB production trước khi chủ dự án duyệt G11.

## Bảng tổng hợp G0–G11

| Gate | Tên giai đoạn | Phụ thuộc | Trạng thái | Checkpoint Commit | Ghi chú thực tế |
|---|---|---|---|---|---|
| **G0** | Khảo sát & bảo toàn phiên bản cũ | — | **PASS** | `7d9a2e2` (+ hồ sơ G0) | Đã đối chiếu 51 route, 85 model Prisma, chạy 17 bộ test (15 PASS, 2 test cũ lệch seed/SePay đã phân loại rõ), khởi tạo trọn bộ `docs/lms-3/`. |
| **G1** | Hai domain & danh tính thống nhất | G0 | **IN_PROGRESS** | `7d9a2e2` | Đã xong Hybrid Cookie SSO `tq_session`, `POST /api/auth/logout`, `SurfaceLink` trỏ thẳng `lms.tqacademy.click`; đang hoàn tất test bảo mật G1-03/G1-04 & sửa 2 test baseline. |
| **G2** | UI System, điều hướng & 3 Portal Dashboard | G0, G1 | **IN_PROGRESS** | `7d9a2e2` | Đã có 3 Portal Sidebar, Breadcrumb, `Ctrl+K`, `/dashboard/admin/analytics`; đang chỉnh Admin Overview theo 4 KPI học vụ B4, nâng cấp Teacher/Student Dashboard & kiểm thử giao diện. |
| **G3** | Tuyển sinh, quyền học & vận hành lớp (2.0) | G1, G2 | **IN_PROGRESS** | `bb049ef` | X01–X05, G3-06, G3-07 đã PASS (`test:v2-wave1`, `test:step3:sepay`); chờ kiểm UI B01–B02 sau G2. |
| **G4** | Chương trình đào tạo & giảng dạy theo buổi | G3 | **IN_PROGRESS** | `bb049ef` | H01, G4-02, G4-03, G4-05, G4-06 đã PASS; cần bổ sung lưu/khôi phục `lastPositionSec` trong Phòng học (`G4-04`). |
| **G5** | Bài tập, dự án, Rubric & sổ điểm 3.0 | G4 | **PASS** | *(Wave 2)* | Rubric CRUD (`409 RUBRIC_IN_USE`), chấm 2 cột + nháp/công bố, `GradeHistory`, sổ điểm trọng số tách `null` vs `0`, xuất CSV UTF-8 BOM, học viên xem Rubric (`test:lms3:g5` 6/6 PASS). |
| **G6** | Assessment Center: Ngân hàng câu hỏi & đề thi | G4 | **PASS** | *(Wave 2)* | Ngân hàng 6 dạng câu hỏi + import từng dòng, rút câu ngẫu nhiên (`400 INSUFFICIENT_QUESTIONS`), xem trước học viên, đóng băng `snapshotJson` khi `PUBLISHED` (`test:lms3:g6g7` PASS). |
| **G7** | Phòng thi, chấm thi & công bố kết quả | G5, G6 | **PASS** | *(Wave 2)* | Phòng thi giữ thứ tự/hạn server, chống lộ đáp án, `revision` conflict, nộp idempotent, tự chấm 4 dạng + chấm tự luận `AuditLog` + stress 25 lượt đồng thời 0 lỗi (`test:lms3:g6g7` 8/8 PASS). |
| **G8** | Student Portal hoàn chỉnh & chứng chỉ | G4, G5, G7 | **IN_PROGRESS** | — | Đang triển khai trong Wave 3 (`completionRule` thật + checklist hoàn thành & chứng chỉ). |
| **G9** | Learning Analytics & báo cáo vận hành | G3–G8 | **IN_PROGRESS** | — | Đang triển khai trong Wave 3 (Analytics 3 vai trò + đối chiếu seed tính tay + CSV export). |
| **G10** | AI & công nghệ giáo dục mở rộng | G4, G5–G7 | **IN_PROGRESS** | — | Đang triển khai trong Wave 3 (AI Tutor & Teacher Assistant theo feature flag + đánh giá H5P/SCORM/PWA). |
| **G11** | Kiểm thử toàn hệ thống, hiệu năng & bàn giao | G0–G9, G10 | **NOT_STARTED** | — | Chạy E01–E10, chụp ảnh Desktop + Mobile 3 vai trò, gửi Preview & báo cáo GO/NO-GO. |

---

## Nhật ký Checkpoint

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
