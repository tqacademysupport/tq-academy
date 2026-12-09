# Audit Backend LMS (2026-12-09)

Phạm vi: `backend/src/server.ts` và Prisma client hiện tại. Không thay đổi `prisma/schema.prisma`, migration hoặc `prisma/dev.db`.

## Bằng chứng từ source

- Backend là modular monolith chưa tách module: toàn bộ HTTP, Socket.IO, auth, LMS, thanh toán, analytics và tích hợp nằm trong `src/server.ts` (hơn 4.600 dòng, hơn 100 route).
- Auth dùng JWT bearer. Token phiên có `{ id, role }`; token thử thách email/2FA cũng được ký bằng cùng secret nhưng chỉ có `pendingEmail` hoặc `pending2FA` (`server.ts`: luồng register/login/verify).
- RBAC Admin/Instructor/Technician truy vấn lại role từ DB, tránh chỉ tin role cũ trong JWT (`requireAdmin*`).
- `admin/users`, `courses`, `enrollments?all=true` và `documents` đã có pagination opt-in dùng chung; các danh sách `orders` vẫn trả toàn bộ mảng và cần xử lý ở đợt sau.
- Validation và error response là thủ công theo route, có cả `{ error }`, `{ success, message }`, và `{ reply }`; chưa có error middleware hoặc schema validator tập trung.
- `/api/admin/analytics` thực hiện nhiều query tuần tự và nạp toàn bộ order/enrollment/resource-order/transaction của khoảng thời gian vào memory để `reduce`; chi phí tăng tuyến tính theo dữ liệu.
- `/api/courses` dùng Prisma `_count` cho enrollment, không có N+1 tại phần đếm này. Các include enrollment/course/user cũng là eager-load của Prisma, không phải loop query ở tầng Node.
- Socket.IO cho phép client chưa xác thực gửi `join(room)` tùy ý; cần thiết kế handshake auth và allowlist room trước khi dùng cho lớp học/chat có dữ liệu riêng.

## Cải thiện đã triển khai

1. Thêm `src/security/authClaims.ts` làm policy thuần (pure function) cho JWT claims.
2. Middleware auth thông thường và optional auth chỉ chấp nhận token phiên có `id`, `role`, không mang cờ `pendingEmail`/`pending2FA`. Việc này đóng lỗ hổng token tạm có thể truy cập route người dùng hoặc mở tài liệu STUDENT.
3. Tách middleware riêng cho `/api/auth/send-verification` và `/api/auth/verify-email`, nên luồng xác minh email cũ vẫn tương thích với temp token.
4. Instructor không thể đổi `instructorId` để chuyển quyền sở hữu khóa học khi PUT course.
5. Instructor chỉ có thể xóa enrollment trong khóa học do chính mình phụ trách; Admin giữ nguyên quyền hiện tại.
6. Thêm test hồi quy `src/security/authClaims.test.ts` và script `npm run test:auth`.
7. Thêm helper `src/http/queryOptions.ts` và pagination opt-in cho bốn endpoint danh sách. Khi thiếu `page`/`pageSize`, response vẫn là mảng cũ; khi có phân trang, response là `{ items, page, pageSize, total, totalPages }`. Tìm kiếm, filter, sort allowlist chạy trong Prisma; `items` và `count` chạy song song.

## Hợp đồng API bị ảnh hưởng

- Không đổi JSON response thành công.
- Token phiên bình thường tiếp tục hoạt động.
- Token tạm email/2FA khi gửi vào API phiên nay nhận `403`; đây là siết đúng ranh giới auth. Hai endpoint xác minh email vẫn nhận temp token như cũ.
- Instructor PUT course không còn được thay owner; instructor DELETE enrollment ngoài course của mình nhận `403`.
- Bốn endpoint danh sách chỉ đổi response shape khi client chủ động gửi `page` hoặc `pageSize`; mặc định `page=1`, `pageSize=20`, tối đa 100.

## Việc nên làm tiếp theo (không triển khai trong audit này)

1. Tách dần theo module `auth`, `courses`, `enrollments`, `documents`, `analytics`; giữ Express + Prisma trong một deployable modular monolith.
2. Chuẩn hóa envelope lỗi có `code`, `message`, `requestId`, `details`; giữ field `error` trong giai đoạn chuyển tiếp để Frontend không vỡ.
3. Thêm validation schema tại biên HTTP, bắt đầu từ auth/course/enrollment; từ chối field lạ và giới hạn độ dài.
4. Mở rộng pagination opt-in sang `orders`, `transactions`, `resources` sau khi Frontend chuyển sang envelope mới.
5. Chuyển analytics sang aggregate/group-by và chạy các query độc lập bằng `Promise.all`; index DB cần phối hợp Data vì ảnh hưởng schema/migration.
6. Thêm auth cho Socket.IO handshake và kiểm tra membership trước `join`.

## Kiểm tra

- `npm run test:auth`: pass.
- `npm run test:query-options`: pass.
- Type-check riêng helper/test: pass.
- Type-check toàn `server.ts`: chưa pass do nhiều lỗi kiểu tồn tại sẵn (chủ yếu `req.params` có kiểu `string | string[]` và relation Prisma); các dòng mới đã dùng `String(req.params...)` để không bổ sung lỗi cùng loại.
