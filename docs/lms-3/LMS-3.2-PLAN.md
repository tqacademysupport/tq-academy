# TQ Academy LMS 3.2 — Kế hoạch Triển khai: Advanced Learning Experience

**Trạng thái:** Đề xuất kiến trúc & lộ trình triển khai (CHỈ khởi chạy sau khi LMS 3.1 được nghiệm thu và phát hành ổn định).  
**Trọng tâm:** Nâng cấp trải nghiệm học tập & giảng dạy thực chất trên nền tảng LMS 3.1 hiện có (không phá vỡ 2 domain `www.tqacademy.click` / `lms.tqacademy.click`, giữ nguyên quy tắc trung tâm xếp lớp và bảo toàn dữ liệu mềm).

---

## 1. Mục tiêu sản phẩm & 3 Trụ cột LMS 3.2

| Trụ cột | Vấn đề hiện tại trên 3.1 | Mục tiêu nâng cấp ở LMS 3.2 |
|---|---|---|
| **1. Phòng học bài giảng nâng cao (Interactive Learning Room)** | Học viên xem video/văn bản tuyến tính, chưa có ghi chú gắn mốc thời gian, chưa chia mục lục video (chapters) và chưa hỏi đáp gắn trực tiếp vào phút bài giảng. | Trải nghiệm phòng học 2 cột tập trung: video có mốc chương (timestamps), **Ghi chú cá nhân theo giây video**, tài liệu tải nhanh & bài tập liên quan ở tab phụ, hỏi đáp gắn đúng bài/mốc thời gian, tự lưu vị trí & phím tắt học tập. |
| **2. Soạn bài tương tác (Interactive Curriculum Authoring)** | Quản lý giáo trình mới là danh sách chương/bài dạng văn bản + link video đơn giản, chưa có khối nội dung giàu cấu trúc hay câu hỏi kiểm tra nhanh giữa bài. | Trình soạn giáo trình theo **khối nội dung (Block Builder)**: video, văn bản có cấu trúc, hộp lưu ý/checklist thực hành, tệp đính kèm, **Quick Knowledge Check (1–3 câu trắc nghiệm nhỏ cuối bài)** không tính điểm thi, kèm **nhân bản bài/khóa** và **xem trước góc nhìn học viên**. |
| **3. Công nghệ giảng dạy (Live Teaching Studio)** | Giảng viên thao tác rời rạc qua nhiều màn hình (Lịch dạy, Điểm danh, Tài liệu, Giao bài, Chấm bài). | **Bảng điều khiển trực tiếp theo buổi học (`Live Session Cockpit`)**: 1 màn hình gom đủ nút mở Meet, điểm danh nhanh 1 chạm + thống kê vắng/muộn, phát học liệu/link buổi học tức thì, giao bài tập gắn ngữ cảnh buổi, gửi nhận xét nhanh từ thư viện câu mẫu Rubric, và nút gợi ý AI (chỉ hiện khi Admin bật cờ AI). |

---

## 2. Thiết kế Dữ liệu Cộng dồn (Additive-Only, 0 `DROP`)

Đồng bộ song song `schema.prisma` (SQLite) & `schema.postgresql.prisma` + SQL idempotent PostgreSQL:

1. **`LessonNote` (Ghi chú học viên theo mốc video):**
   - `id`, `userId` (FK `User`, `Cascade`), `courseId` (FK `Course`, `Cascade`), `lessonId` (FK `Lesson`, `Cascade`), `timestampSec Int?`, `content String`, `createdAt`, `updatedAt`.
   - Index: `@@index([userId, lessonId])`.
2. **`LessonBlock` (Khối nội dung bài giảng tương tác — tương thích ngược với `Lesson.content`/`videoUrl` cũ):**
   - `id`, `lessonId` (FK `Lesson`, `Cascade`), `orderNo Int`, `blockType String` (`VIDEO_CHAPTERS | RICH_TEXT | CALLOUT | CHECKLIST | RESOURCE | QUICK_CHECK`), `payloadJson String`, `createdAt`, `updatedAt`.
   - Index: `@@unique([lessonId, orderNo])`.
3. **`LessonQuickCheckResponse` (Phản hồi câu hỏi tự kiểm tra nhanh trong bài — tách hoàn toàn với `ExamAttempt`):**
   - `id`, `blockId` (FK `LessonBlock`, `Cascade`), `userId` (FK `User`, `Cascade`), `selectedJson String`, `isCorrect Boolean`, `answeredAt DateTime`.
   - Unique: `@@unique([blockId, userId])`.
4. **`RubricCommentBank` (Kho mẫu nhận xét nhanh của giảng viên theo khóa/tiêu chí):**
   - `id`, `courseId?`, `createdById` (FK `User`, `Cascade`), `tag String`, `text String`, `usageCount Int @default(0)`, `createdAt`.
5. **Mở rộng cộng dồn trên `Lesson`:** `chaptersJson String @default("[]")` (mốc thời gian video `[{ timeSec, title }]`), `version Int @default(1)`.

---

## 3. Lộ trình triển khai theo 3 Đợt (Waves) & Tiêu chí Nghiệm thu

### Đợt 1 — Phòng học bài giảng nâng cao (Tuần 1–2)
- **Data + Backend:** Migration `LessonNote` + `Lesson.chaptersJson`, API CRUD `GET/POST/PUT/DELETE /api/learn/lessons/:lessonId/notes` (kiểm tra `Enrollment.accessStatus = 'ACTIVE'`, cô lập theo `userId`), API hỏi đáp gắn `lessonId` + `timestampSec`.
- **Frontend:** Nâng cấp `dashboard/learn/[courseId]/page.tsx`:
  - Thanh mốc chương video bấm nhảy đúng giây (`seekTo`).
  - Panel phụ dạng 3 tab (**Nội dung khóa**, **Ghi chú của tôi**, **Tài liệu & Hỏi đáp**); trên Mobile (`390px`) chuyển thành ngăn kéo/tab gọn không tràn ngang.
  - Phím tắt không gây xung đột ô nhập liệu (`Space` phát/dừng, `N` thêm ghi chú tại giây hiện tại).
- **Tiêu chí đạt (AC-32-1):** Học viên ghi chú tại giây `02:15`, tải lại trang thấy nguyên ghi chú & bấm nhảy đúng giây; học viên đã thu hồi (`REVOKED`) bị chặn `403` nhưng ghi chú vẫn được bảo toàn khi cấp khóa lại.

### Đợt 2 — Soạn bài tương tác & Quick Knowledge Check (Tuần 3–4)
- **Data + Backend:** Migration `LessonBlock` + `LessonQuickCheckResponse`, API CRUD block giáo trình (phân quyền Admin/Giảng viên phụ trách khóa), API chấm tức thì `POST /api/learn/blocks/:blockId/check` (không lộ đáp án trong payload trả về trước khi trả lời), API nhân bản bài/chương.
- **Frontend:** Nâng cấp trình soạn giáo trình (`CurriculumManagerModal` → `LessonStudioDrawer` toàn màn hình nhẹ):
  - Thêm/sắp xếp lên-xuống các khối nội dung (Video + mốc chương, Văn bản định dạng, Hộp lưu ý/Checklist, Tài liệu, Câu hỏi tự kiểm tra nhanh).
  - Nút **Xem trước như học viên** trước khi xuất bản (`DRAFT → PUBLISHED`).
  - Tích hợp nút **AI gợi ý khối bài học & câu hỏi tự kiểm tra** (chỉ hiện khi cờ AI bật, luôn lưu ở bản nháp).
- **Tiêu chí đạt (AC-32-2):** Giảng viên tạo bài gồm 4 loại khối + 2 câu Quick Check, xem trước khớp học viên, xuất bản thành công; học viên khóa cũ chưa có `LessonBlock` vẫn hiển thị mượt từ `Lesson.content`/`videoUrl` cũ (tương thích ngược 100%).

### Đợt 3 — Công nghệ giảng dạy (`Live Session Cockpit`) & Kiểm thử (Tuần 5–6)
- **Backend:** API tổng hợp 1 lần gọi `GET /api/instructor/sessions/:sessionId/cockpit` (trả sĩ số, bảng điểm danh hiện hành, danh sách tài liệu/video buổi, bài tập gắn buổi, câu hỏi học viên chưa trả lời) + CRUD `RubricCommentBank` + bộ kiểm thử E2E/RLS/PostgreSQL.
- **Frontend:** Trang/ngăn `Live Session Cockpit` cho Giảng viên (mở thẳng từ nút `Chi tiết lớp & điểm danh` ở Teacher Portal):
  - Đầu trang: nút `Vào phòng Meet` (nếu link hợp lệ), đếm nhanh sĩ số Có mặt / Muộn / Vắng.
  - Điểm danh nhanh 1 chạm + gắn link video ghi hình + tải tài liệu buổi học + giao bài tập điền sẵn ngữ cảnh buổi học.
  - Tích hợp **Kho nhận xét mẫu** 1 chạm trong `GradingWorkspace.tsx` giúp giảm 50% thời gian chấm Rubric.
- **Đánh giá EdTech có chọn lọc (không ôm đồm):**
  - Chỉ tích hợp **nhúng nội dung tương tác chuẩn (`iframe` an toàn whitelist như Canva/Slides/Figma/Loom/YouTube)** trước; tiếp tục giữ **SCORM/xAPI** ở trạng thái `DEFERRED` trừ khi trung tâm có gói `.zip` SCORM cụ thể.
- **Tiêu chí đạt (AC-32-3):** Giảng viên hoàn tất quy trình 1 buổi dạy (mở Meet → điểm danh → gắn tài liệu/video → giao bài → chấm bài dùng kho nhận xét mẫu) không phải rời khỏi không gian buổi học; 100% kiểm thử hồi quy LMS 2.0/3.0/3.1 & RLS đa vai trò đạt.

---

## 4. Nguyên tắc Ràng buộc Khi Triển khai LMS 3.2
1. **Hạ tầng Preview tách biệt trước khi code Wave 1:** Hoàn tất môi trường **Vercel Preview + PostgreSQL Staging riêng** và GitHub Actions CI (`tsc`, backend tests, frontend build) để mọi PR LMS 3.2 đều có link Preview & kiểm thử tích hợp thật.
2. **Bảo toàn 100% quy tắc nghiệp vụ cốt lõi:** Trung tâm xếp lớp (học viên chỉ báo vướng lịch), thu hồi quyền mềm bảo toàn lịch sử, chỉ tài khoản Học viên tự đặt mua, logo gốc & 8 icon lối tắt Storefront giữ nguyên.
3. **Không phát sinh chi phí SaaS bên thứ ba bắt buộc** khi chưa có phê duyệt của chủ dự án.
