# LMS 4.0 — Wave 1: Design System & App Shell

Ngày thực hiện: 28/12/2026 (giờ Thái Lan).

## Phạm vi

- Worktree: `C:\Users\quan\Desktop\web tq\tq-lms4`.
- Nhánh: `feat/lms-4.0-redesign`; baseline `da61dad58ea266abc12ccf1a9da88b93ca1e27cf`.
- Chỉ sửa frontend và tài liệu trong worktree được giao. Không push/deploy.
- Thực hiện bằng Codex trong lượt này, không chạy OpenCode/DeepSeek.
- Tham chiếu: `lms4-design-concepts/index.html` và `data-domain-baseline.md` trong gói của MausBot.

## Thay đổi

- Token sáng/tối theo Phương án Lai: Oxford Navy, Academic Emerald, cam đồng; heading Lora, nội dung Inter. Dùng lại font Lora/Inter đã khai báo ở root.
- Staff shell: rail 56px + sub-nav 224px; rail đi đến nhóm chức năng bằng anchor, giữ nguyên toàn bộ mục điều hướng theo vai trò và badge API sẵn có. Mobile dùng drawer.
- Student shell: Campus masthead, điều hướng trên desktop và 5 tab dưới mobile. Danh mục “Thêm” chứa đủ các trang trong cấu hình menu hiện có; mục giới thiệu vẫn theo cờ affiliate.
- Dùng lại logo hiện có trong repository, không đổi màu asset/component logo. Avatar chữ, không thêm ảnh người.
- Giữ Command Palette sẵn có với Cmd+K/Ctrl+K, điều khiển bàn phím, focus trap và khôi phục focus.
- Thêm skip link và khoảng trống safe-area cho thanh tab; nâng nút chat phía trên tab mobile.
- Thay các màu tím còn trong source bằng xanh học thuật, xanh trời hoặc cam đồng; không thay logic nghiệp vụ trong các trang liên quan.
- Thêm `npm run typecheck` và `npm run check:palette`. Bộ quét kiểm tra tên màu và mã hex 3/4/6/8 chữ số trong `src`, `public`, `shared`; dải HSV hue 240–325°, saturation >5%.

## Xác minh

- Đối chiếu source với baseline: route/menu constants, RoleContext, SSO, middleware, role guard Admin/Giảng viên và API client không đổi.
- Các biểu thức gọi API hiện có trong Sidebar, DashboardNav và PortalCommandBar không đổi. Campus navigation dùng lại `fetchPublicSettings`.
- Không sửa backend, schema, migration, cơ chế thanh toán, phân lớp, bài thi, sổ điểm hoặc tiến độ học.
- Kết quả typecheck, palette gate, build và SHA cuối được ghi trong bản bàn giao kèm theo.

## BR-01..BR-09 và giới hạn kiểm chứng

Đây là kiểm tra phạm vi source, chưa phải kết quả end-to-end:

- BR-01: giữ menu Admin bỏ Ghi danh & Duyệt đơn; không thêm chọn ca cho học viên, không sửa thanh toán hay enrollment API.
- BR-02: giữ logic công bố lớp/ẩn Meet; các tệp lịch chỉ đổi màu.
- BR-03: không sửa báo vướng lịch, followUpNote hoặc xử lý gửi trùng.
- BR-04: giữ RBAC, trạng thái quyền truy cập, mã học viên và lịch sử.
- BR-05: giữ logic hai chế độ chat và cơ chế truyền tải hiện có; Chatbot chỉ thêm tên lớp CSS cho vị trí nút mở.
- BR-06: giữ API thông báo/đánh dấu đã đọc; không sửa outbox/mail.
- BR-07: không sửa phiên thi, submissionKey hoặc xử lý xung đột.
- BR-08: không sửa phân biệt điểm 0, chưa chấm và điểm nháp.
- BR-09: không sửa watched ranges, ngưỡng hoàn thành hoặc attendance audit.

Chưa chạy kiểm thử trình duyệt với ba tài khoản, responsive sáng/tối, đo tương phản trên toàn màn hình hay end-to-end BR-01..BR-09. Chưa xác minh các màu/ảnh có thể được nạp từ dữ liệu động. Cần môi trường backend/database LMS 4.0 cô lập được cấu hình và tài khoản test để thực hiện các bước này; không dùng môi trường Production làm bằng chứng.

Build có thể báo cảnh báo sẵn có về workspace root do nhiều lockfile và dữ liệu Browserslist cũ; các cảnh báo này không được che bằng cách tắt kiểm tra.
