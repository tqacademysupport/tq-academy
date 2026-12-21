# TQ Academy LMS 3.3 — Tiến độ Triển khai (PROGRESS)

- **Phiên bản:** LMS 3.3 — Advanced Assessment & Competency
- **Nhánh phát triển độc lập:** `feat/lms-3.3-advanced-assessment` (tách từ LMS 3.2 `cc98f5e` — đã vượt 7/7 CI xanh, Preview 3.2 `READY` và xử lý triệt để lỗi loading `progress_activity`).
- **Cam kết giao diện:** Giữ nguyên 100% 4 màn hình Khảo thí & Phân tích đã nâng cấp tại `e3fb217`.
- **An toàn hạ tầng:** Không chạm nhánh `main`, không chạm Production (`www.tqacademy.click` / `lms.tqacademy.click`), không chạm Preview 3.1 (`public`) hay Preview 3.2 (`lms32`), chi phí 0 đồng.

## Bảng tổng hợp 5 Wave

| Wave | Tên giai đoạn | Phạm vi chính | Trạng thái | Checkpoint Commit | Ghi chú |
|---|---|---|---|---|---|
| **Wave 1** | Advanced Question Bank | Phân loại khóa/chương/chủ đề/độ khó/LO/Bloom, quản lý phiên bản, quy trình duyệt, lọc nâng cao, nhập Excel/CSV mẫu + kiểm tra, phát hiện trùng, thống kê dùng & đúng/sai thật | **PASS** | `d909ef9` | 11/11 bộ test Backend (`test:lms33:w1` + 10 hồi quy LMS 3.0–3.2) + PGlite PostgreSQL idempotent & RLS + build Frontend 51/51 + Chrome CDP thật `LMS33_GATE_W1_BROWSER_PASS` (Light/Dark, Desktop/Tablet/Mobile 0 tràn ngang, 4 màn `e3fb217` nguyên vẹn). |
| **Wave 2** | Exam Design Studio | Ma trận đề thi, nhiều mã đề, xáo trộn câu/đáp án, trọng số/điểm đạt/lượt/thời gian, lịch mở/đóng, thời gian bổ sung theo học viên, đóng băng & lịch sử phiên bản đề | **PASS** | Checkpoint Wave 2 | 12/12 bộ test Backend (`test:lms33:w2` 13 PASS + 11 hồi quy) + PGlite PostgreSQL idempotent & RLS (`ExamVariant`/`ExamVersion`/`ExamAccommodation`) + build Frontend 51/51 + Chrome CDP thật `LMS33_GATE_W2_BROWSER_PASS` (sinh 3 mã đề 0 trùng câu, preview không lộ đáp án, bổ sung +15p/+1 lượt, đóng băng v1, Light/Dark & Mobile 0 tràn ngang). |
| **Wave 3** | Professional Exam Room | Nâng cấp nghiệp vụ phòng thi mới: đồng hồ server, autosave, khôi phục khi mất mạng/reload, chống nộp trùng, quản lý đa phiên, nhật ký sự kiện trung thực | **PASS** | Checkpoint Wave 3 | 13/13 bộ test Backend (`test:lms33:w3` 6/6 PASS + 12 hồi quy LMS 3.0–3.2 & W1–W2) + PostgreSQL idempotent & RLS (`ExamAttemptEvent`) + `tsc` & `next build` 51/51 + giữ nguyên 100% bố cục `ExamRoomView.tsx` (`e3fb217`). |
| **Wave 4** | Personalized Practice Center | Không gian luyện tập riêng theo chương/chuyên đề, luyện lại câu sai, đề thi thử, thành thạo từng chủ đề, đề xuất ôn tập & nhắc lịch, tách biệt hoàn toàn điểm thi chính thức | **IN_PROGRESS** | — | Bắt đầu triển khai Data Wave 4 sau khi Gate W3 đạt 100%; không tạo kết quả giả. |
| **Wave 5** | Grading & Competency Analytics | Chấm tự động + Rubric, hàng chờ chấm & phúc khảo, lịch sử điểm, phổ điểm & Item Analysis (kèm cảnh báo cỡ mẫu nhỏ), hồ sơ năng lực, trước/sau, danh sách cần hỗ trợ, xuất Excel/CSV | **PENDING** | — | Hoàn thiện chức năng LMS 3.3 & Gate W5. |
| **Giai đoạn Redesign** | Professional UI/UX Redesign (3 Portal) | Thiết kế lại bố cục, điều hướng & phân cấp thông tin tách biệt 3 trải nghiệm: Admin Command Center, Teacher Workspace, Student Learning Home — giữ nguyên thương hiệu TQ Academy (không tím, không ảnh người) & toàn bộ chức năng, kèm ảnh Trước/Sau & Preview duyệt | **QUEUED (sau Gate W5)** | — | Lưu 3 ảnh tham chiếu của người dùng; chụp ảnh **Trước** ngay trước khi redesign, bàn giao ảnh **Trước/Sau** + Preview độc lập, chưa lên Production. |

## Nhật ký thực thi
- **2026-12-21 20:39 (+07:00):** Xác minh LMS 3.2 `e3fb217` đạt 7/7 CI xanh & Preview `READY`; vá triệt để lỗi loading `progress_activity` bằng inline SVG `Spinner.tsx` + `display=block` trên `feat/lms-3.2-advanced-learning` (`cc98f5e`, 7/7 CI xanh, Preview 3.2 `READY`), sau đó tạo nhánh độc lập `feat/lms-3.3-advanced-assessment`.
- **2026-12-21 20:43 (+07:00):** Data Wave 1 hoàn tất (`schema.prisma`, `schema.postgresql.prisma`, migration SQLite + PostgreSQL idempotent + RLS verified 2 lần trên PGlite).
- **2026-12-21 20:52 (+07:00):** Backend & Frontend Wave 1 hoàn tất; Main đối chiếu & đồng bộ hợp đồng FE↔BE (`import/preview`, `import/commit`, `excludeQuestionId`, `tags[]`, `changedByName`, `totalAll`); chạy 11/11 bộ test Backend + build Frontend 51/51 đạt.
- **2026-12-21 21:15 (+07:00):** Gate W2 PASS (`0f41301`), 12/12 bộ test Backend + PGlite RLS + Frontend 51/51 + Chrome CDP đạt 100%.
- **2026-12-21 21:35 (+07:00):** Gate W3 PASS (Professional Exam Room): 13/13 bộ test Backend (`test:lms33:w3` 6/6 PASS + 12 hồi quy) + `prisma validate` 2/2 + `next build` 51/51 đạt; giữ nguyên 100% bố cục `ExamRoomView.tsx` (`e3fb217`); chuyển sang triển khai Wave 4 (Personalized Practice Center) với đội ngũ Codex (Backend, Data) & Antigravity Gemini Neon (MausBot, Frontend).
