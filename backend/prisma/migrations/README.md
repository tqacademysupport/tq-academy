# LMS database migrations

## Thứ tự triển khai

1. Sao lưu database hiện tại và kiểm tra file sao lưu mở được.
2. Chạy `npm run db:migrate` để áp các migration SQL đã được kiểm soát.
3. Chạy `npm run db:migrate:lms-data` để đồng bộ RBAC, hồ sơ giảng viên, bài học và khóa phiên bản tài liệu.
4. Dừng tiến trình backend đang giữ Prisma Client, chạy `npm run db:generate`, rồi khởi động lại backend.
5. Chạy `npm run db:check:lms` và smoke-test các API cũ.

Hai script dữ liệu có thể chạy lại: khóa duy nhất và `INSERT OR IGNORE` ngăn tạo bản ghi trùng.

## Rollback trên SQLite

Migration này là migration cộng dồn, nhưng có tái tạo bảng `StudyDocument` để thêm khóa ngoại. Cách rollback an toàn là khôi phục toàn bộ file database từ bản sao nhất quán, không chạy các lệnh `DROP TABLE` rời rạc:

1. Dừng backend để đóng kết nối SQLite.
2. Đổi tên `prisma/dev.db` hiện tại để giữ lại làm bản điều tra.
3. Sao chép `prisma/dev.pre-lms-20261209-1548.db` thành `prisma/dev.db`.
4. Khôi phục phiên bản source trước migration và chạy `npm run db:generate`.
5. Chạy kiểm tra số dòng và smoke-test trước khi mở lại dịch vụ.

Không khôi phục file database trong khi backend đang chạy. Các dữ liệu phát sinh sau thời điểm backup sẽ không có trong file cũ, vì vậy production cần backup ngay trước cửa sổ migration và chế độ bảo trì ngắn.

## PostgreSQL khi tăng quy mô

SQLite phù hợp giai đoạn nhỏ và môi trường dev. Chỉ chuyển production sang PostgreSQL managed khi tải ghi đồng thời, tác vụ thi cử hoặc báo cáo bắt đầu vượt khả năng một file SQLite. Việc chuyển provider phải là một migration riêng: tạo schema PostgreSQL, copy theo thứ tự khóa ngoại, đối soát số dòng/checksum rồi mới chuyển `DATABASE_URL`; không đổi provider trong các migration này.
