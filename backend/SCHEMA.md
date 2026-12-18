# Áp lược đồ DB thủ công

Vercel và Render không còn chạy `prisma db push` khi build hoặc khởi động. Khi `prisma/schema.postgresql.prisma` đổi (hoặc DB còn trống), người phụ trách áp lược đồ trước khi deploy:

1. Sao lưu DB đích.
2. Đặt `DATABASE_URL` và `DIRECT_URL` trỏ đúng DB đó (kiểm lại tên máy chủ, tên DB).
3. Trong `backend/`, xem trước thay đổi:
   `npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.postgresql.prisma --script`
4. Nếu đúng ý, chạy `npm run prisma:push:pg`. Không dùng `--accept-data-loss` khi chưa có bản sao lưu.
