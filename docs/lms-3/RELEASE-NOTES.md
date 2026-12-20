# TQ Academy LMS 3.0 — Release Notes & Rollback Plan (Preview)

> **Lưu ý:** Toàn bộ thay đổi hiện chỉ nằm trên nhánh Preview `feat/tq-3.0-phase-1` ([PR #4](https://github.com/tqacademysupport/tq-academy/pull/4)). **Chưa phát hành lên `main`, 2 domain production (`www.tqacademy.click`, `lms.tqacademy.click`) và chưa chạy migration lên Supabase production.**

## 1. Thay đổi đã tích hợp trên Preview
- **G0:** Chuẩn hóa bộ hồ sơ `docs/lms-3/` và đối soát baseline 51 route / 85 model / 17 bộ test.
- **G1 (đợt đầu `7d9a2e2`):**
  - Backend: Hybrid Cookie SSO `tq_session` (`HttpOnly; SameSite=Lax; Secure`; `Domain=.tqacademy.click` trên domain thật), `POST /api/auth/logout`, hỗ trợ song song Bearer + Cookie, đồng bộ `getLmsSiteOrigin()`.
  - Frontend: `RoleContext`, `DashboardNav` (chuông thông báo), `checkout/result` hỗ trợ Cookie SSO; tách 3 Portal (**Admin / Teacher / Student Portal**), Breadcrumb + `Ctrl+K`, mở `/dashboard/admin/analytics`.

## 2. Thứ tự phát hành chuẩn khi chủ dự án duyệt GO (G11)
1. Sao lưu snapshot Supabase PostgreSQL.
2. Chạy các file SQL migration cộng dồn idempotent trong `backend/prisma/postgresql/` (tạo bảng/cột mới + `CREATE INDEX CONCURRENTLY`).
3. Gộp PR vào `main` để Vercel triển khai Backend (`tq-academy-bhx2`) trước, Frontend (`tq-academy`) ngay sau đó.
4. Xác minh khói trên `www.tqacademy.click` và `lms.tqacademy.click` (đăng nhập SSO, kiểm tra 3 Portal, SePay config, không lỗi console).

## 3. Chiến lược Rollback an toàn
- Do toàn bộ migration 3.0 là **additive-only** (không xóa/đổi kiểu cột 2.0), nếu cần hoàn tác nhanh chỉ cần revert commit ứng dụng trên Vercel về `bb049ef` mà không gây lỗi dữ liệu cũ; các bảng mới (`Rubric*`, `GradeHistory`, `AiUsageLog`) vẫn nằm an toàn không ảnh hưởng phiên bản 2.0.
