# TQ Academy LMS 3.0 — Test Matrix

> Nguyên tắc: Chỉ đánh dấu `PASS` khi lệnh/kịch bản đã thực sự chạy trên phiên bản tích hợp hiện tại và có exit code / bằng chứng đối chiếu.

| Mã | Giai đoạn | Mô tả kiểm thử | Trạng thái | Lệnh / Bằng chứng |
|---|---|---|---|---|
| G0-01 | G0 | Bản đồ route, API, 85 model Prisma, quyền và dependency | PASS | `docs/lms-3/CURRENT-STATE.md`, `tq-3.0-phase2-data-spec.md` |
| G0-02 | G0 | Xác định phiên bản code & chạy baseline thực tế | PASS | `7d9a2e2`: 15/17 backend suites PASS, frontend 51/51 build PASS; 2 test cũ phân loại rõ |
| G0-03 | G0 | Cấu hình test tách production, SQLite isolated copy | PASS | Toàn bộ `scripts/*.test.ts` chạy trên `tmpdir()` copy, 0 chạm Supabase |
| G0-04 | G0 | Trạng thái thực tế X01–X05, H01–H02 và 2.0 | PASS | `test:v2-wave1` exit 0 (X01–X05 PASS); `test:v2-wave23` H01–H02 PASS (search scoped bug đưa vào G1/G3 fix) |
| G1-01 | G1 | Storefront `Vào cổng LMS` → `lms.tqacademy.click` + link mua về storefront | PASS | Live HTML `9 hits / 0 relative` + kiểm thử trình duyệt thực tế Storefront `/` & `/cart` |
| G1-02 | G1 | Một tài khoản thống nhất nhận đúng quyền trên 2 domain | PASS | `test:session-cookie` + `test:step7` + `test:lms3:g11` + đăng nhập thực tế 3 vai trò trên trình duyệt |
| G1-03 | G1 | Cô lập quyền Student/Teacher/Admin qua URL & API gõ tay | PASS | `test:p02`, `test:p03`, `test:step8`, `test:lms3:g11` (ma trận 403 Guest/Student/Instructor) PASS |
| G1-04 | G1 | Logout 2 domain, refresh, deep link, chống open redirect | PASS | `test:session-cookie` + `test:step7` + `test:lms3:g11` (chặn `https://evil.example` & `//evil.example`, chống replay code) + `credentials: 'include'` trên `/sso` |
| G1-05 | G1 | Không hồi quy login, register, reset password, Google OAuth | PASS | `test:auth`, `test:google`, `test:p01b` đều exit 0 |
| G2-01 | G2 | Sidebar, breadcrumb, Ctrl+K, thông báo, thu gọn & mobile theo vai trò | PASS | Kiểm thử trực tiếp trình duyệt 3 vai trò (Admin/Teacher/Student) + sửa lỗi xuống dòng nút `Ctrl K` trên Topbar |
| G2-02 | G2 | Responsive 390–1920px không cuộn ngang, tiếng Việt đầy đủ | PASS | Xác minh `scrollWidth <= innerWidth` trên Storefront, Admin, Teacher, Student (`overflow: false`, `wideEls: 0`) |
| G2-03 | G2 | Focus, bàn phím, tương phản, Light/Dark, loading/empty/error | PASS | Soi ảnh thực tế 3 Portal (Light mode whitelist đạt 100%, đầy đủ `StateBlocks` Skeleton/Empty/Error/403) |
| G2-04 | G2 | 4 KPI Admin học vụ thật bấm mở đúng danh sách lọc, tôn trọng giá trị 0 | PASS | Soi ảnh Admin Overview thực tế (`1 / 0 / 3 / 0`) + `test:v2-wave1` KPI PASS |
| G2-05 | G2 | Ảnh đối chiếu Admin/Teacher/Student cùng dữ liệu & viewport | PASS | Chụp và đính kèm ảnh thực tế 4 màn hình trọng tâm (Admin Overview, Learning Analytics, Teacher Grading 2 cột, Student Phòng thi) |
| X01 | G3 | Mua khóa đang xem ca, webhook lặp, SELF_PACED, NEEDS_REVIEW | PASS | `npm run test:v2-wave1` exit 0 |
| X02 | G3 | Lớp nháp không lộ lịch; công bố hiện đúng lớp/giờ/GV | PASS | `npm run test:v2-wave1` exit 0 |
| X03 | G3 | Báo vướng 2 lần chỉ 1 OPEN, giữ lớp, tự đổi lớp 403 | PASS | `npm run test:v2-wave1` exit 0 |
| X04 | G3 | KEEP/TRANSFER theo effectiveDate, giữ bài/điểm/tiến độ | PASS | `npm run test:v2-wave1` exit 0 |
| X05 | G3 | Lớp đầy / tranh chỗ cuối 409 CLASS_FULL giữ lớp cũ | PASS | `npm run test:v2-wave1` exit 0 |
| G3-06 | G3 | SELF_PACED mở bài ngay không vào hàng chờ live | PASS | `npm run test:v2-wave1` exit 0 |
| G3-07 | G3 | Thanh toán thu nhưng cấp quyền lỗi vào đối soát | PASS | `npm run test:v2-wave1` + `test:step3:sepay` exit 0 |
| B01–B02 | G3 | Lịch tham khảo không chọn ca khi mua; giỏ tạm tính 0 ₫ đúng | PASS | Kiểm tra thực tế trình duyệt Storefront `/` (8 icon lối tắt, không chọn ca) & `/cart` (`0 ₫`, `overflow: false`) |
| H01 | G4 | Dời/hủy/bù 1 buổi, UTC+7 & nhắc lại đúng | PASS | `test:v2-wave23` exit 0 (H01 + T01-T02 PASS) |
| G4-02 | G4 | Giảng viên mở buổi, điểm danh, đăng video/tài liệu đúng lớp | PASS | `test:p02` + `test:step2` + `test:v2-wave23` exit 0 |
| G4-03 | G4 | Học viên đúng lớp mở học liệu; ngoài lớp bị 403 | PASS | `test:step2` + `test:p03` exit 0 |
| G4-04 | G4 | Lưu tiến độ video/bài đọc, tải lại khôi phục vị trí | PASS | `learn/[courseId]/page.tsx` lưu/khôi phục `lastPositionSec` + `test:step2` exit 0 |
| G4-05 | G4 | Điểm danh/xin vắng/học bù không đổi lớp trái quy tắc | PASS | `test:p02` + `test:v2-wave1` |
| G4-06 | G4 | Nhắc 30 phút UTC+7, retry outbox chống trùng | PASS | `test:v2-wave23` + `test:step4` |
| H02 | G5 | Từ session tạo bài, nộp, chấm nháp/công bố | PASS | `test:v2-wave23` + `test:step2` |
| G5-02 | G5 | Hạn nộp theo server, retry chống bản ghi trùng | PASS | `npm run test:lms3:g5` exit 0 (Rubric CRUD, `409 RUBRIC_IN_USE`, nộp lại tăng `version` & giới hạn `maxAttempts`) |
| G5-03 | G5 | Lịch sử phiên bản bài nộp, học viên không sửa điểm | PASS | `npm run test:lms3:g5` exit 0 (`submissionHistory`, chặn nộp đè sau công bố, học viên 403 trên API chấm) |
| G5-04 | G5 | Ẩn điểm nháp, cộng Rubric/trọng số/làm tròn, lịch sử sửa điểm | PASS | `npm run test:lms3:g5` exit 0 (tổng Rubric làm tròn 2 chữ số, ẩn nháp trên `/api/my/grades`, `GradeHistory` có lý do) |
| G5-05 | G5 | Chuyển lớp giữ nguyên bài & điểm cũ, không rò chéo lớp | PASS | `npm run test:v2-wave1` (X04) + `npm run test:lms3:g5` (sổ điểm tách `null` khỏi `0`, cô lập lớp) |
| G5-06 | G5 | Xuất sổ điểm CSV đúng quyền, không rò dữ liệu khác | PASS | `npm run test:lms3:g5` exit 0 (UTF-8 BOM, chống CSV formula injection, chặn người ngoài lớp) |
| G6-01 | G6 | CRUD & validate 5 dạng câu hỏi trong ngân hàng | PASS | `npm run test:lms3:g6g7` exit 0 (6 dạng câu hỏi, validate đáp án, lưu trữ, import lỗi từng dòng) |
| G6-02 | G6 | Tạo đề thủ công & rút ngẫu nhiên; báo lỗi khi thiếu câu | PASS | `npm run test:lms3:g6g7` exit 0 (`draw-questions` & `400 INSUFFICIENT_QUESTIONS`) |
| G6-03 | G6 | Xem trước học viên, publish đúng lớp/window, ẩn đề nháp | PASS | `npm run test:lms3:g6g7` exit 0 (`preview` không lộ đáp án, cửa sổ `availableFrom/Until`, lọc lớp ở `/api/my/exams`) |
| G6-04 | G6 | Snapshot đóng băng phiên bản đề khi sửa ngân hàng | PASS | `npm run test:lms3:g6g7` exit 0 (`snapshotJson` giữ nguyên khi sửa câu trong ngân hàng sau `PUBLISHED`) |
| G6-05 | G6 | API Student không lộ answerKey/lời giải sớm | PASS | `npm run test:lms3:g6g7` exit 0 (kiểm tra payload đang thi không có `isCorrect`/`answerKey`/`correctOptionIds`) |
| G6-06 | G6 | Đủ trạng thái đề + quy tắc gỡ công bố an toàn | PASS | `npm run test:lms3:g6g7` exit 0 (`DRAFT/PUBLISHED/CLOSED/ARCHIVED`, chặn gỡ công bố khi có lượt đang thi) |
| G7-01 | G7 | Start attempt đúng quyền/giờ/lượt, chống click đúp | PASS | `npm run test:lms3:g6g7` exit 0 (tái sử dụng lượt `IN_PROGRESS` còn hạn, đúng lớp/cửa sổ/maxAttempts) |
| G7-02 | G7 | Reload giữ thứ tự câu/đáp án/deadline server | PASS | `npm run test:lms3:g6g7` exit 0 (`questionOrder` & `optionOrders` cố định khi tải lại) |
| G7-03 | G7 | Mất mạng/reconnect retry + hòa giải revision + báo chưa lưu | PASS | `npm run test:lms3:g6g7` (`409 REVISION_CONFLICT` + `currentRevision`) + UI `SyncBadge` tự đồng bộ lại khi online |
| G7-04 | G7 | Hết giờ / 2 tab nộp lặp idempotent, khóa chỉnh sau đóng | PASS | `npm run test:lms3:g6g7` exit 0 (`409 ATTEMPT_EXPIRED` tự chốt bài, submit lặp trả đúng 1 kết quả) |
| G7-05 | G7 | Auto-grade 4 dạng + chấm thủ công tự luận/rubric | PASS | `npm run test:lms3:g6g7` exit 0 (tự chấm 4 dạng + `PENDING_MANUAL → GRADED → RELEASED`) |
| G7-06 | G7 | Ẩn điểm nháp trước công bố, phúc khảo có audit log | PASS | `npm run test:lms3:g6g7` exit 0 (điểm ẩn trước `RELEASED`, bắt buộc `reason` khi sửa điểm đã công bố, ghi `AssessmentAuditLog`) |
| G7-07 | G7 | Kiểm tải 25–30 attempt đồng thời không mất bài/nhân kết quả | PASS | `npm run test:lms3:g6g7` exit 0 (25 lượt đồng thời start + save + submit: 0 lỗi 5xx, không mất đáp án) |
| G8-01 | G8 | 4 trạng thái placement trên Student Portal | PASS | `test:v2-wave1` (X01–X05) + kiểm tra thực tế Student Dashboard trên trình duyệt |
| G8-02 | G8 | Student Dashboard chọn đúng buổi tiếp theo & hạn gần nhất | PASS | Kiểm tra thực tế Student Dashboard (`noAdminLeak: true`, hiển thị đúng lớp `ADS-K15`) |
| G8-03 | G8 | Mobile/Desktop học tiếp, làm bài/thi, xem Rubric, hỏi đáp | PASS | Kiểm tra thực tế trình duyệt Student Grades (xem tiêu chí Rubric `4.5/5`), Phòng thi, Phòng học & Chứng nhận (`overflow: false`) |
| G8-04 | G8 | Hoàn thành theo `completionRule` thật; chưa cấu hình báo rõ | PASS | `npm run test:lms3:g8g9` exit 0 (kiểm đủ 4 tiêu chí, chặn `COMPLETION_CRITERIA_NOT_MET`, chưa cấu hình báo `configured:false` & giữ Step 8) |
| G8-05 | G8 | Cấp/tra cứu/thu hồi chứng chỉ không cấp lặp, tối thiểu dữ liệu | PASS | `npm run test:lms3:g8g9` + `npm run test:step8` exit 0 (chống cấp trùng, public verify, revoke & RBAC) |
| G9-01 | G9 | Đối chiếu KPI/biểu đồ Analytics với dữ liệu seed tính tay | PASS | `npm run test:lms3:g8g9` exit 0 (khớp 75% chuyên cần, 66.67% đúng hạn, TB 4.0 tách 1 bài chưa chấm, 50% đạt đề, câu khó 0%) |
| G9-02 | G9 | Bộ lọc ngày/lớp/khóa đổi mẫu số chính xác, tôn trọng 0 | PASS | `npm run test:lms3:g8g9` exit 0 (đổi mẫu số theo `days`/`courseId`/`scheduleId`, phân biệt `0` thật với `null`) |
| G9-03 | G9 | Drill-down & CSV export khớp số tổng, đúng quyền lớp | PASS | `npm run test:lms3:g8g9` exit 0 (Instructor 403 lớp khác, Student chỉ thấy số mình, CSV UTF-8 BOM chống formula injection) |
| G9-04 | G9 | Sự kiện học/xếp lớp/nộp/chấm phản ánh đúng không đếm lặp | PASS | `npm run test:lms3:g8g9` exit 0 |
| G10-01 | G10 | AI Tutor đúng phạm vi khóa, có trích nguồn, chặn khi đang thi | PASS | `npm run test:lms3:g10` exit 0 (`sources[]` từ bài đã công bố, chặn khóa chưa ghi danh 403, chặn khi thi `403 EXAM_IN_PROGRESS` + `AiUsageLog`) |
| G10-02 | G10 | AI Teacher Assistant chỉ tạo nháp chờ duyệt, không tự đổi điểm | PASS | `npm run test:lms3:g10` exit 0 (`draft:true`, `autoPublished:false`, `source:'AI_DRAFT'`, không tự ghi câu hỏi/điểm vào DB) |
| G10-03 | G10 | Thiếu key/timeout/quá quota có fallback rõ, LMS chính bình thường | PASS | `npm run test:lms3:g10` exit 0 (`503 AI_DISABLED`, `429 AI_QUOTA_EXCEEDED`, fallback không crash, 0 lộ API key) |
| G10-04 | G10 | Đánh giá H5P / SCORM / PWA (chi phí, giới hạn, cờ hoãn DEFERRED) | PASS | Đã ghi rõ phân tích chi phí, giới hạn & trạng thái `DEFERRED` trong `docs/lms-3/RELEASE-NOTES.md` |
| E01–E10 | G11 | Kiểm thử E2E toàn hệ thống, bảo mật, hiệu năng, ảnh 3 vai trò, báo cáo GO/NO-GO | PASS | 23/23 bộ test Backend PASS (`test:lms3:g11` E01–E06 & latency p95 < 18ms), build FE 51/51 trang 0 lỗi, kiểm thử trình duyệt & chụp ảnh 3 vai trò, đẩy Preview PR #4 |
