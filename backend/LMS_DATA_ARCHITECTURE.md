# Kiến trúc dữ liệu LMS — audit và nền tảng triển khai

Ngày kiểm tra: 2026-12-09. Nguồn: `prisma/schema.prisma`, `prisma/dev.db`, các route trong `src/server.ts` và truy vấn Prisma hiện tại.

## Kết luận ngắn

Source hiện tại là TQMEDIA (dịch vụ mạng xã hội và ba khóa marketing), chưa phải một LMS tiếng Anh hoàn chỉnh. Vì vậy kiến trúc mới được thêm theo kiểu modular monolith và migration cộng dồn: giữ nguyên API/bảng cũ, bổ sung các mô-đun LMS có khóa ngoại và index, sau đó chuyển từng luồng sang cấu trúc mới. Không đổi SQLite trong giai đoạn này vì dữ liệu và tải hiện tại còn nhỏ; PostgreSQL managed là bước nâng cấp production khi có tải ghi đồng thời đáng kể.

## Audit hiện trạng

- 24 bảng nghiệp vụ trước migration; 12 người dùng, 3 khóa học, 3 ca học, 6 tài liệu, 0 enrollment.
- `User.role` là chuỗi đơn, chưa hỗ trợ một người có nhiều vai trò hay quyền chi tiết.
- `Course.curriculum` và tiến độ enrollment lưu JSON string; khó JOIN, lọc, thống kê và đánh index.
- `StudyDocument.courseId` và `authorId` trước đây chỉ là chuỗi, chưa có foreign key.
- `Notification` là nội dung chung, chưa có trạng thái đã đọc theo từng người.
- Chưa có lớp học, môn học, bài học chuẩn hóa, đề thi, ngân hàng câu hỏi, lịch sử chấm điểm, từ vựng, gamification hoặc metadata file.
- Các route danh sách `admin/users`, `courses`, `enrollments?all=true` và documents hiện tải toàn bộ dữ liệu. Pagination ở giao diện chỉ giảm số hàng hiển thị, chưa giảm dữ liệu truyền từ server.
- Analytics tải nhiều tập bản ghi vào Node rồi `reduce`; chi phí tăng tuyến tính và cần chuyển sang aggregate SQL.
- Backend tập trung hơn 4.600 dòng trong `server.ts`; vẫn giữ modular monolith nhưng cần tách dần router/service/repository theo nghiệp vụ.

## ERD mục tiêu rút gọn

```mermaid
erDiagram
  User ||--o| StudentProfile : has
  User ||--o| TeacherProfile : has
  User ||--o{ UserRole : assigned
  Role ||--o{ UserRole : contains
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : defines
  Course ||--o{ AcademicClass : opens
  User ||--o{ AcademicClass : teaches
  AcademicClass ||--o{ ClassEnrollment : contains
  User ||--o{ ClassEnrollment : joins
  Course ||--o{ Lesson : contains
  Enrollment ||--o{ LessonProgress : tracks
  Lesson ||--o{ LessonProgress : measured_by
  Course ||--o{ StudyDocument : owns
  Lesson ||--o{ StudyDocument : attaches
  UploadedFile ||--o{ StudyDocument : stores
  Course ||--o{ Exam : assesses
  Exam ||--o{ ExamQuestion : contains
  Question ||--o{ ExamQuestion : reused_by
  Exam ||--o{ ExamAttempt : receives
  ExamAttempt ||--o{ AttemptAnswer : records
  ExamAttempt ||--o{ AssessmentAuditLog : audited_by
  VocabularyCategory ||--o{ VocabularyTopic : groups
  VocabularyTopic ||--o{ VocabularyItem : contains
  User ||--o{ VocabularyProgress : tracks
  VocabularyItem ||--o{ VocabularyProgress : measured_by
  User ||--o| LearningStreak : has
  User ||--o| PlantProgress : grows
```

Không tạo bảng `ExamResult` riêng: kết quả chính là trạng thái/điểm trên `ExamAttempt`; tách thêm sẽ tạo hai nguồn sự thật. Mọi lần sửa điểm được ghi append-only vào `AssessmentAuditLog`.

## Thay đổi đã triển khai

- RBAC chuẩn hóa: `Role`, `Permission`, `UserRole`, `RolePermission`; vẫn giữ `User.role` để API cũ hoạt động trong giai đoạn chuyển tiếp.
- Hồ sơ: `StudentProfile`, `TeacherProfile` tách dữ liệu nghiệp vụ khỏi tài khoản đăng nhập.
- Học thuật: `Subject`, `CourseSubject`, `AcademicClass`, `ClassEnrollment`, `Lesson`, `LessonProgress`.
- Tài liệu/file: `UploadedFile` chỉ giữ metadata/đường dẫn/checksum; file lớn không nằm trong database. `StudyDocument` có FK thật, phiên bản và liên kết bài học.
- Thi cử: danh mục câu hỏi, câu hỏi/đáp án, đề thi, attempt, answer và audit thay đổi điểm. `submissionKey` chống nộp trùng.
- Từ vựng: category/topic/item, phiên học, progress hiện tại và history append-only.
- Gamification: achievement, badge, streak và plant progress tách khỏi lịch sử học.
- Hệ thống: announcement theo course/class, notification theo người dùng và activity log.
- Thêm index cho foreign key, trạng thái + thời gian, các truy vấn user/course và lịch sử.
- `EXPLAIN QUERY PLAN` xác nhận truy vấn course, lesson, progress và document dùng index; index tài liệu được mở rộng thêm `createdAt` để bỏ B-tree sắp xếp tạm.
- Chuẩn hóa 47 mục curriculum hiện có thành 47 `Lesson`; JSON cũ vẫn giữ để frontend cũ chưa bị vỡ.
- Đồng bộ 12 người dùng sang RBAC và tạo một `TeacherProfile` cho giảng viên hiện tại.

## Quy tắc toàn vẹn và phiên bản

- Nội dung câu hỏi và từ vựng là immutable theo cặp `bankKey/itemKey + version`; cập nhật nội dung tạo phiên bản mới. Attempt/history tiếp tục trỏ ID phiên bản cũ.
- Tài liệu dùng `documentKey + version` và `replacesId`; không ghi đè file đang được lịch sử học tham chiếu.
- Điểm số chỉ cập nhật trong transaction và luôn ghi `AssessmentAuditLog` gồm người sửa, trước/sau và lý do.
- API nộp bài phải dùng `submissionKey` do client tạo; retry cùng khóa không tạo attempt thứ hai.
- `LessonProgress.progress` phải nằm 0–100; hiện được kiểm tra bằng script và cần validate tiếp tại API.

## Lộ trình API

1. Giữ response mảng cũ mặc định; thêm opt-in `page`, `pageSize`, `q`, `sort`, `order` và trả `{ items, page, pageSize, total }` khi có pagination.
2. Chỉ cho phép sort theo allowlist; giới hạn `pageSize <= 100`; dùng `select` thay vì trả toàn bộ cột.
3. Tách dần module `auth`, `academic`, `exams`, `vocabulary`, `progress`, `files`, `admin`; vẫn deploy chung một service.
4. Dashboard dùng `count`, `sum`, `groupBy` và `Promise.all`, không tải toàn bộ hàng về Node.
5. File upload kiểm tra MIME thực, phần mở rộng, kích thước, checksum, quyền sở hữu; upload trực tiếp object storage bằng URL ký hạn ngắn.

## Khả năng mở rộng

- 50–100 học viên: SQLite hiện tại đủ cho dev/pilot; backup file định kỳ và WAL mode nếu chạy production đơn máy.
- 500–1.000 học viên: chuyển production sang PostgreSQL managed, object storage và background worker cho import/export, email, xử lý file.
- 5.000–10.000 học viên: connection pool, read replica khi báo cáo thực sự cần, cache dữ liệu tham chiếu ngắn hạn, queue cho chấm/import, partition lịch sử chỉ sau khi đo được bảng lớn. Không tách microservice nếu modular monolith vẫn đáp ứng SLO.

Không cache đáp án, điểm hay tiến độ chưa hoàn tất. Cache chỉ dành cho nội dung công khai/ít đổi và phải có invalidation khi publish phiên bản mới.

## Rủi ro còn lại

- Các API CRUD cho module LMS mới chưa được triển khai đầy đủ; schema là nền tảng, không đồng nghĩa tính năng đã sẵn sàng cho người dùng.
- Server TypeScript còn nhiều diagnostic tồn tại sẵn; cần xử lý theo module trước khi bật CI bắt buộc.
- `server.ts` đang chạy giữ file Prisma engine nên `prisma generate` chưa thể thay client trên đĩa. Phải dừng/restart backend trong cửa sổ triển khai rồi chạy `npm run db:generate`.
- Chưa có dữ liệu representative để benchmark 1.000/10.000 học viên. Chỉ có kiểm tra query plan/index và smoke test; cần kịch bản tải riêng trên database staging, không bơm dữ liệu giả vào `dev.db` thật.
- SQLite là single-writer; không nên dùng cho kỳ thi có nhiều lượt nộp đồng thời ở quy mô lớn.

## Kiểm thử bắt buộc trước production

- `npm run db:migrate`, `npm run db:migrate:lms-data`, `npm run db:generate`, `npm run db:check:lms` trên staging restore từ backup production.
- So số dòng từng bảng cũ, `PRAGMA foreign_key_check`, checksum tài liệu và sample các khóa học/enrollment.
- Test phân quyền theo role/permission, nộp trùng, không xem đáp án trước submit và sửa điểm có audit.
- Load test các endpoint danh sách, dashboard, tải đề và nộp bài ở 100/500/1.000 virtual users với dữ liệu tương ứng; ghi p95/p99, error rate và lock wait.
