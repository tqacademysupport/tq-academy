# TQ Academy LMS 3.2 — Ma trận Nghiệm thu (TEST-MATRIX)

> **Nguyên tắc:** Không đánh dấu `PASS` chỉ dựa vào ảnh chụp, dữ liệu hardcode hay API chưa nối. Mọi `PASS` phải có lệnh kiểm thử thực tế, mã thoát `0` và kiểm chứng hồi quy LMS 3.1 (`26/26`).

## Tổng hợp theo Wave

### Wave 1 — Smart Learning Room (`LR01–LR05` · `Gate W1`)
| Mã | Hạng mục bắt buộc | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|
| `LR01` | Giao diện phòng học: trình phát lớn, danh sách chương/bài thu gọn, thời lượng/tiến độ/trạng thái, bài trước/sau, Chế độ tập trung, Desktop/Tablet/Mobile + Light/Dark | **PASS** | `next build` 51/51 trang + Chrome CDP thật (`w1-01-learn-desktop-light.png`, `w1-02-learn-focus-mode.png`, `w1-05-learn-desktop-dark.png`, `w1-06-learn-tablet-light.png`, `w1-07-learn-mobile-light.png`), `overflow: false` trên 1440/768/390, `pageErrors: []`, `failedApis: []` |
| `LR02` | Trình phát video thông minh: tốc độ phát, toàn màn hình, lưu vị trí, tiếp tục thiết bị khác, mốc chương video, phụ đề khi có `.vtt`, tự động lưu, xử lý mất mạng & đồng bộ lại, không giả lập telemetry iframe | **PASS** | `SmartVideoPlayer.tsx` + `test:lms32:w1` (`playbackRate`, `lastDeviceLabel`, `chapters`, `subtitles`) + Chrome CDP thật (`hasVideo: true`, `hasChapters: true`, `offlineBanner: true`, thanh điều khiển 1 hàng gọn trên Desktop) |
| `LR03` | Sổ tay cá nhân (`LessonNote`): tạo ghi chú tại giây video, bấm tua đúng giây, sửa/tìm/xóa, đánh dấu quan trọng (`isBookmark`), cô lập tuyệt đối theo học viên & bài giảng | **PASS** | `test:lms32:w1` (CRUD + lọc từ khóa/bookmark + học viên B nhận `403`/`404`) + Chrome CDP thật (`w1-03-learn-notebook-light.png`, `notePersisted: true` sau `Page.reload({ ignoreCache: true })`) |
| `LR04` | 5 tab học liệu liên kết: Nội dung bài học, Tài liệu, Ghi chú cá nhân, Bài tập thực hành, Hỏi đáp giảng viên | **PASS** | `LessonContextTabs.tsx` + Chrome CDP thật (`w1-04-learn-assignments-tab.png`, `hasGoodAssignmentDeepLink: true` trỏ `/dashboard/assignments?id=...`, đầy đủ 5 tab không dữ liệu giả) |
| `LR05` | Kiểm soát tiến độ: lưu Backend, không cộng trùng thời lượng khi mở nhiều tab (hợp nhất khoảng đã xem), không tự đánh dấu hoàn thành sai khi tua, tôn trọng điều kiện hoàn thành, thu hồi quyền học khóa `403` tức thì | **PASS** | `test:lms32:w1` (`mergeWatchedRanges` unit + 2 tab song song `Promise.all` không cộng trùng, tua đến cuối không tự `COMPLETED` khi `<85%`, thu hồi ghi danh `REVOKED` trả `403 LMS_ACCESS_REQUIRED`) + `PGlite` RLS chặn `anon`/`authenticated` |
| `Gate W1` | Schema + migration + API/RBAC + Unit/Integration/E2E + Build + Desktop/Tablet/Mobile Light/Dark + mất mạng/phục hồi + hồi quy 26/26 LMS 3.1 | **PASS** | `backend` 28/28 bộ kiểm thử PASS (`exit 0`), `PGlite` PASS (`PASS_PG_W1`), `frontend` `tsc` + `build` PASS, Chrome CDP `GATE_W1_BROWSER_PASS` |

### Wave 2 — Interactive Lesson Builder (`LB01–LB05` · `Gate W2`)
| Mã | Hạng mục bắt buộc | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|
| `LB01` | Trình soạn bài dạng khối (10 loại khối: Văn bản, Ảnh, Video, Tiêu đề, Tài liệu, Bảng dữ liệu, Hộp lưu ý, Ví dụ thực hành, Câu hỏi tương tác, Bài tập) + thêm/sửa/xóa/nhân bản/sắp xếp/kéo-thả & bàn phím | **PASS** | `LessonBuilderWorkspace.tsx` + `BlockInspectorPanel.tsx` + `test:lms32:w2` + Chrome CDP thật (`w2-01-builder-desktop-light.png`, `w2-04-builder-desktop-dark.png`, `w2-05-builder-tablet-light.png`, `w2-06-builder-mobile-light.png`, 0 overflow) |
| `LB02` | Quản lý xuất bản: lưu nháp tự động, xem trước như học viên, công bố, quản lý & khôi phục phiên bản, không mất tiến độ/bài nộp cũ, tương thích bài cũ | **PASS** | `test:lms32:w2` (draft không đè bản công bố, v1→v2→restore v1 giữ nguyên `LessonProgress`/`AssignmentSubmission`) + Chrome CDP thật (`w2-02-builder-preview.png`, `w2-03-builder-versions.png`, `legacyIntact: true`) |
| `LB03` | Quick Knowledge Check (4 dạng: 1 đáp án, nhiều đáp án, Đúng/Sai, điền ngắn) + phản hồi & giải thích + làm lại theo cấu hình, tách biệt hoàn toàn với đề thi/sổ điểm chính thức | **PASS** | `test:lms32:w2` (cả 4 dạng, ẩn đáp án trước khi nộp, `409` khi hết lượt/đã đúng, `ExamAttempt` không đổi) + Chrome CDP thật (`w2-07-student-quickcheck-light.png`, `qcPersisted: true` sau tải lại, `examCountBefore === examCountAfter === 1`) |
| `LB04` | Nhân bản bài giảng, mẫu bài giảng, tái sử dụng nội dung/câu hỏi được phân quyền, nhập từ giáo trình cũ | **PASS** | `test:lms32:w2` (duplicate, templates CRUD + 3 mẫu hệ thống, import-legacy, reusable-questions phân quyền đúng khóa) + Chrome CDP thật (áp mẫu hệ thống trong trình soạn bài) |
| `LB05` | An toàn nội dung: làm sạch HTML/XSS, kiểm định dạng & kích thước tệp, kiểm quyền, không thực thi mã người dùng, chặn công bố bài không hợp lệ | **PASS** | `test:lms32:w2` (`sanitizeRichHtml` gỡ `<script>`/`onerror`/`javascript:`/`<iframe>`, chặn `.exe`/quá 50MB, chặn công bố thiếu dữ liệu `400 validationErrors`, giảng viên khóa khác `403`, thu hồi học viên `403 LMS_ACCESS_REQUIRED`) + `PGlite` RLS chặn `anon`/`authenticated` |
| `Gate W2` | Toàn trình tạo → nháp → xem trước → công bố → học viên học & làm Quick Check lưu thật + giữ dữ liệu cũ + hồi quy 3.1 + W1 | **PASS** | `backend` 31/31 bộ kiểm thử PASS (`exit 0`), `PGlite` PASS (`PASS_PG_W2`), `frontend` `tsc` + `build` PASS, Chrome CDP `GATE_W2_BROWSER_PASS` (`pageErrors: []`, `failedApis: []`) |

### Wave 3 — Live Teaching Cockpit (`TC01–TC05` · `Gate W3`)
| Mã | Hạng mục bắt buộc | Trạng thái | Bằng chứng thực tế |
|---|---|---|---|
| `TC01` | Không gian 1 màn hình: thông tin lớp, nút Google Meet, danh sách học viên, giáo án, nội dung buổi, ghi chú, giao bài | **NOT_RUN** | Chờ Gate W2 |
| `TC02` | Điểm danh nâng cao (Có mặt/Đi muộn/Vắng có phép/Vắng không phép), ghi chú, lịch sử chỉnh sửa, tỷ lệ chuyên cần (không giả lập auto-Meet) | **NOT_RUN** | Chờ Gate W2 |
| `TC03` | Tương tác buổi học: câu hỏi nhanh, khảo sát, kiểm tra kiến thức, phản hồi, thống kê theo lớp | **NOT_RUN** | Chờ Gate W2 |
| `TC04` | Công cụ hỗ trợ chấm bài: hàng chờ chấm, Kho nhận xét mẫu Rubric, thư viện Rubric 3.0, chấm theo tiêu chí, bài nộp lại, nháp/công bố, xuất bảng điểm | **NOT_RUN** | Chờ Gate W2 |
| `TC05` | Báo cáo tổng kết buổi giảng: chuyên cần, hoàn thành nội dung, kết quả tương tác, học viên cần hỗ trợ, bài tập sau buổi, ghi chú tổng kết, lưu trữ & chia sẻ đúng quyền | **NOT_RUN** | Chờ Gate W2 |
| `Gate W3` | Toàn trình buổi dạy thật + phân quyền giữa các lớp + giữ nguyên trung tâm xếp lớp + hồi quy 3.1 + W1 + W2 + Preview 3.2 cô lập + PR riêng + CI xanh | **NOT_RUN** | Chờ Gate W2 |
