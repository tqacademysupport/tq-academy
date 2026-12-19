# Mã học viên — bản sửa sẵn sàng tích hợp

- Nền: c74dfe8, đã đối chiếu origin/main ngày 19/12/2026.
- Nhánh: feat/student-code-google. Tự kiểm bởi Data/Codex; chưa có review độc lập.
- Không thay schema, không chạy migration/backfill, không ghi production.
- StudentProfile.userId và studentCode tiếp tục có ràng buộc unique.
- Mã mới HV-<UUID đầy đủ>; mã cũ giữ nguyên. Một người dùng một mã cho nhiều khóa là mặc định triển khai đã thông báo, chưa được xác nhận riêng.
- Năm vị trí ghi Enrollment đã được bao phủ: đổi lịch có tạo ghi danh, mua khóa, tự ghi danh, admin cấp khóa, học vụ tạo ghi danh khi xếp lớp.
- Profile và Enrollment cùng transaction. Đường cập nhật ghi danh cũ khi xếp lớp không bổ sung mã hồi tố.

## Bằng chứng

SQLite riêng, không dùng dev.db hoặc cấu hình production. Không dùng mock database.

Lệnh từ thư mục gốc sau khi cài dependency backend:

```powershell
New-Item -ItemType Directory -Path .student-code-test -Force | Out-Null
$schema = Get-Content -Raw -Encoding UTF8 backend/prisma/schema.prisma
[IO.File]::WriteAllText((Join-Path $PWD '.student-code-test/schema.prisma'), $schema.Replace('file:./dev.db', 'file:./isolated.db'))
node backend/node_modules/prisma/build/index.js db push --schema .student-code-test/schema.prisma --skip-generate
node backend/node_modules/tsx/dist/cli.mjs backend/src/studentProfile.test.ts
node backend/node_modules/tsx/dist/cli.mjs backend/src/security/authClaims.test.ts
node backend/node_modules/tsx/dist/cli.mjs backend/src/security/googleLogin.test.ts
node backend/node_modules/typescript/bin/tsc --noEmit -p backend/tsconfig.json
```

Đạt: chưa ghi danh chưa có mã; cấp lần đầu; khóa thứ hai giữ mã; gửi lặp; hai transaction đồng thời với người chưa có mã; rollback khi FK enrollment lỗi; rollback lỗi giả lập sau tạo profile; giữ mã cũ; mã khác giữa hai người. Test tự dọn dữ liệu đã tạo. Auth, Google và TypeScript đều đạt.

Giới hạn: chưa gọi HTTP thật, chưa xác minh thanh toán đầu cuối, chưa kiểm thử đồng thời trên PostgreSQL. Lỗi giả lập không phải bằng chứng cổng thanh toán thực tế. Không thay đổi giao diện để hiện mã hoặc bổ sung mã cho toàn bộ học viên cũ.

## Phát hành

Chờ quyền push/tích hợp/phát hành. Trước khi tích hợp phải đọc lại origin/main vì bot khác có thể đã cập nhật. Xác minh production có StudentProfile và hai unique constraint bằng truy vấn chỉ đọc; không chạy db push tự động để chữa thiếu schema.

Dừng phát hành nếu schema thiếu hoặc kiểm thử hồi quy lỗi. Quay lui bằng bản phát hành trước; giữ profile/mã đã tạo, không xóa dữ liệu. Sau phát hành kiểm tra trang đăng nhập và dùng tài khoản test đã được cho phép để cấp khóa, mua thêm và đối chiếu một mã ổn định; không tự tạo giao dịch tiền thật.
