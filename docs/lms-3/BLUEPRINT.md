# TQ Academy LMS 3.0
## Master Blueprint — đặc tả sản phẩm, chỉ thị triển khai và tiêu chí nghiệm thu

**Ngày:** 21/12/2026  
**Đối tượng thực hiện:** MausBot Main, Frontend, Backend, Data và người phụ trách kiểm thử.  
**Mục tiêu:** Nâng cấp sản phẩm hiện hữu thành LMS chuyên nghiệp. Main tự triển khai, kiểm tra, sửa lỗi và tiếp tục từng giai đoạn trên môi trường thử nghiệm cho đến khi hoàn thành. Không dừng giữa các giai đoạn để chờ những xác nhận thông thường.

---

# A. CHỈ THỊ CHUNG CHO MAUSBOT MAIN

## A1. Mục tiêu cuối cùng

Xây dựng hệ sinh thái TQ Academy gồm hai domain hiện có:

| Domain | Vai trò |
|---|---|
| https://tqacademy.click (có www) | Website thương mại: giới thiệu, tuyển sinh, danh mục khóa học, lịch tham khảo, học phí, giỏ hàng, thanh toán, đơn hàng và liên hệ. |
| https://lms.tqacademy.click | LMS: quản trị đào tạo, giảng dạy, học tập, khảo thí, đánh giá, học liệu, thông báo, hỗ trợ và phân tích chất lượng. |

Người học có một danh tính thống nhất. Sau khi xác nhận thanh toán, quyền học được cấp đúng một lần. Với khóa theo lớp, trung tâm xếp lớp và công bố lịch. Học viên vào LMS học, xem video, làm bài tập, thi, xem nhận xét và kết quả. Học viên có thể báo lịch không phù hợp, chỉ học vụ có quyền giải quyết. Chứng chỉ chỉ được cấp khi đạt điều kiện thật.

Đợt 0–3 của kế hoạch 2.0 là nền tảng. Theo báo cáo trước đó, nhánh feat/p03-dat-mua-duyet trong tq-p02 đã có công việc Data, Frontend và Backend liên quan đến xếp lớp. Phải xác minh trạng thái mới nhất của nhánh, migration và test. Không coi báo cáo cũ là bằng chứng đã nghiệm thu, không làm lại phần đã đạt.

Quan sát giao diện ngày 21/12/2026: LMS mở trang đăng nhập, trang thương mại có nút Vào cổng LMS trỏ đến đường dẫn /dashboard ở domain thương mại. Kiểm tra điều hướng và redirect thực tế. Chưa có bằng chứng về cấu trúc nội bộ mới nhất của LMS; mã nguồn và kiểm thử quyền truy cập sẽ xác nhận.

## A2. Tổ chức đội

| Vai trò | Trách nhiệm |
|---|---|
| Main | Sở hữu toàn bộ đặc tả, phân công, kiến trúc, thứ tự phụ thuộc, hợp đồng API, giải quyết xung đột và nghiệm thu độc lập. |
| Product/UI/UX | Mô tả thao tác theo vai trò, Sitemap, component, mẫu giao diện độ trung thực cao. Main hoặc Frontend đảm nhiệm nếu chưa có agent riêng. |
| Frontend | Triển khai UI, kết nối API, trạng thái, responsive, accessibility, kiểm thử tương tác. |
| Backend | Quy tắc nghiệp vụ, API, quyền, đồng bộ, tính nguyên tử, thông báo, test tự động. |
| Data | Schema, migration, index, ràng buộc, seed test, khả năng hoàn tác, so sánh trước/sau. |
| QA | Kiểm thử độc lập bằng tài khoản và dữ liệu thử, E2E, hồi quy, đối chiếu kết quả với dữ liệu lưu. Main đảm nhiệm nếu chưa có QA. |

Dùng các skill hiện có theo nhiệm vụ. Không cần cài thêm agent hay đổi framework chỉ để có tên vai trò. Main có thể giao Frontend, Backend và Data chạy song song khi đã chốt hợp đồng và phạm vi tệp; tích hợp theo thứ tự phụ thuộc. Không tự ghi đè công việc của người khác. Giao nhiệm vụ cụ thể theo mã giai đoạn, đầu vào, tệp thuộc trách nhiệm, tiêu chí đạt và bằng chứng bàn giao.

## A3. Quy trình tự động làm → kiểm → sửa → tiếp tục

1. Khảo sát trạng thái thực tế, đọc quy định repository, xác định nhánh và môi trường thử nghiệm. Bảo toàn thay đổi hiện có của người dùng.
2. Chuẩn bị checklist và dữ liệu giả lập tách biệt. Chốt hợp đồng dữ liệu/API trước khi sửa các lớp phụ thuộc. Xác định phần tái sử dụng.
3. Triển khai hạng mục thuộc giai đoạn và kết nối thành luồng thực tế.
4. Người triển khai chạy unit test, migration test (nếu có), integration test, typecheck và build theo bộ lệnh hiện tại. Chạy kiểm tra quyền và các tình huống lỗi.
5. Main/QA chạy lại các kiểm thử bắt buộc trên trạng thái tích hợp mới nhất, dựa vào trình duyệt và các API thử nghiệm. So sánh dữ liệu thật của môi trường thử, không chỉ nhìn giao diện. Kiểm tra hồi quy của các giai đoạn đã đạt.
6. Nếu lỗi: tìm nguyên nhân, tái hiện bằng test, sửa đúng nơi phát sinh, chạy lại test lỗi và bộ test liên quan. Không xóa test, bỏ assertion, đổi dữ liệu để che lỗi, tắt kiểm tra quyền hoặc dùng mock để chứng minh E2E đã đạt.
7. Nếu đạt: cập nhật bảng tiến độ, ghi commit/checkpoint cục bộ chỉ gồm thay đổi thuộc đợt, lưu bằng chứng và tự bắt đầu giai đoạn phụ thuộc tiếp theo. Không cần nhắn hỏi chủ dự án mỗi lần.
8. Nếu có phụ thuộc ngoài chưa sẵn sàng: ghi rõ BLOCKED, tiếp tục phần độc lập, cô lập chức năng chưa hoàn thành bằng trạng thái phù hợp hoặc feature flag an toàn. Quay lại khi phụ thuộc được giải quyết. Không đánh dấu đạt cho phần chưa thử. Chỉ yêu cầu chủ dự án khi thực sự cần quyền truy cập, lựa chọn nghiệp vụ không thể suy ra, chi phí mới hoặc duyệt phát hành.

### Trạng thái nghiệm thu

| Trạng thái | Định nghĩa |
|---|---|
| NOT_STARTED | Chưa làm hoặc chưa xác minh từ hiện trạng. |
| IN_PROGRESS | Đang triển khai. |
| FAIL | Có kiểm thử bắt buộc không đạt. |
| BLOCKED | Thiếu phụ thuộc thực sự, đã ghi bằng chứng và cách khắc phục. |
| PASS | Tất cả tiêu chí bắt buộc trong phạm vi đợt được xác minh trên đúng phiên bản tích hợp. |

Chỉ mở giai đoạn phụ thuộc khi giai đoạn tiền đề PASS. Các nhánh công việc độc lập có thể tiếp tục. Test chưa chạy không được tính PASS. Build thành công không thay thế kiểm thử nghiệp vụ. Nếu phát hiện lỗi hồi quy, mở lại giai đoạn liên quan, sửa và nghiệm thu lại. Vấn đề thẩm mỹ nhỏ không ảnh hưởng chức năng có thể ghi backlog, nhưng lỗi che chữ, thiếu thao tác, sai trạng thái hoặc sai quyền phải sửa trước khi đạt.

### Hồ sơ duy trì trong repository

Dùng cấu trúc tài liệu thực tế của dự án; nếu chưa có, đề xuất thư mục docs/lms-3 chứa:
- BLUEPRINT.md — bản đặc tả này và quyết định đã chốt.
- CURRENT-STATE.md — bản đồ route, component, schema, API, job, quyền, môi trường và kết quả baseline.
- UI-SPEC.md — Sitemap, wireframe/ảnh mẫu, design token, trạng thái, quy tắc responsive.
- API-CONTRACT.md và DATA-MAP.md — hợp đồng hiện hành, thay đổi và migration.
- TEST-MATRIX.md — mã test, kịch bản, điều kiện, kết quả và bằng chứng.
- PROGRESS.md — trạng thái từng giai đoạn, commit, test, blocker, công việc kế.
- RELEASE-NOTES.md — thay đổi, ảnh hưởng, thứ tự phát hành và rollback.

Một bản ghi tiến độ phải có: mã đợt, commit/base, phạm vi, test bắt buộc PASS/FAIL/NOT_RUN, lệnh chạy thực tế và exit code, dữ liệu test, ảnh hoặc log đã loại thông tin riêng tư, lỗi đã sửa, rủi ro còn lại, quyết định chuyển bước và đợt tiếp theo.

### Giới hạn môi trường

- Giữ nguyên công nghệ và repo hiện có nếu đáp ứng mục tiêu. Đọc nhánh, schema, script trước khi đề xuất thay đổi.
- Môi trường local/test/Preview dùng tài khoản và dữ liệu thử, mailbox thử, thanh toán sandbox. Kiểm tra tên database và đích kết nối trước migration.
- Không gửi email hoặc thông báo cho học viên thật, không phát sinh thu tiền, không xóa/ghi đè dữ liệu production, không tự thay DNS, quyền truy cập, OAuth hoặc bí mật.
- Tôn trọng phạm vi đang được cấp. Nếu chưa được phép push GitHub hoặc deploy Vercel thì giữ checkpoint cục bộ và Preview phù hợp. Chỉ push/deploy ở nơi đã được chủ dự án cho phép; production cần duyệt riêng một lần cuối.
- Không sao chép giao diện thương mại của bên khác. Có thể tham khảo chức năng Moodle, Canvas, Coursera, Google Classroom để thiết kế riêng.
- Không tạo doanh thu, đánh giá sao, lượt học viên hoặc điểm giả trên hệ thống thật. Chỉ dùng dữ liệu demo có ghi nhãn trong môi trường thử.

---

# B. SẢN PHẨM VÀ THIẾT KẾ

## B1. Phân định hai domain và dữ liệu gốc

Domain thương mại tiếp tục xử lý nội dung bán hàng, danh mục, giá, giỏ, đơn hàng, thanh toán và tuyển sinh. Domain LMS gồm toàn bộ luồng học và quản trị đào tạo. Học phí/đơn hàng trong LMS có thể là màn hình đọc hoặc liên kết quản lý dành cho người có quyền, tránh tạo quy trình thanh toán thứ hai.

Dùng chung dịch vụ danh tính theo kiến trúc đang có. Xác minh đăng nhập một lần, phiên hết hạn, đăng xuất, redirect sau login, Google OAuth, quên mật khẩu và thông báo. Không buộc tạo tài khoản mới khi đổi domain. Hạn chế mở rộng phạm vi cookie hoặc chia sẻ token; chọn cơ chế tương thích hệ thống và kiểm tra CSRF, CORS, redirect allowlist, bảo mật phiên. Backend xác định quyền theo danh tính và phạm vi, không dựa vào domain hoặc menu.

Nguồn dữ liệu thống nhất: danh tính; khóa học và chương trình; đơn hàng/thanh toán; quyền học; lớp/lịch; nội dung học; bài nộp/điểm; thông báo. Không sao chép hai bộ dữ liệu độc lập giữa domain. Nút Vào LMS, Khóa học của tôi, Lịch học, Video trên storefront phải dẫn tới LMS tương ứng hoặc redirect chuẩn. Nút Xem/mua khóa mới trên LMS về storefront. Giữ deep link an toàn qua login; URL cũ vẫn dẫn đến đúng màn hình khi hợp lệ.

## B2. Sitemap theo vai trò (tên mục đích; giữ route đã có khi có thể)

| Vai trò | Nhóm menu | Màn hình |
|---|---|---|
| Admin/Học vụ | Tổng quan | Điều hành, công việc cần xử lý, lịch hôm nay, cảnh báo |
| Admin/Học vụ | Đào tạo | Chương trình & khóa học, đợt khai giảng, lớp học & thời khóa biểu, chờ xếp lớp, phản hồi lịch |
| Admin/Học vụ | Người dùng | Học viên, giảng viên, phân công, hồ sơ quá trình học |
| Admin/Học vụ | Học vụ | Học liệu, buổi học/video, điểm danh, đơn xin vắng, hỏi đáp |
| Admin/Học vụ | Khảo thí | Ngân hàng câu hỏi, đề kiểm tra, lịch thi, giám sát trạng thái, chấm bài, sổ điểm, chứng chỉ |
| Admin/Học vụ | Phân tích | Tiến độ, chuyên cần, kết quả, lớp cần hỗ trợ, báo cáo xuất dữ liệu |
| Admin được quyền | Hệ thống | Vai trò/quyền, cấu hình, nhật ký, thông báo, tích hợp |
| Giảng viên | Tổng quan & Giảng dạy | Lớp của tôi, lịch dạy, buổi học, giáo án, điểm danh, đăng video/tài liệu |
| Giảng viên | Đánh giá | Bài tập, bài nộp, ngân hàng câu hỏi thuộc quyền, đề thi, hàng chờ chấm, sổ điểm |
| Giảng viên | Hỗ trợ | Hỏi đáp học viên, thông báo, phân tích lớp, trợ lý AI khi được bật |
| Học viên | Học tập | Tổng quan, khóa học của tôi, tiếp tục học, lịch, buổi học, video, tài liệu, ghi chú |
| Học viên | Đánh giá | Bài tập, bài kiểm tra, kết quả, tiến độ, chứng chỉ |
| Học viên | Hỗ trợ | Hỏi đáp, báo lịch không phù hợp, xin vắng theo buổi, thông báo, AI Tutor khi được bật |
| Các vai trò | Tài khoản | Hồ sơ, bảo mật tài khoản theo chức năng hiện có, hướng dẫn, đăng xuất |

Không làm menu cấp đầu quá dài. Dùng nhóm mở/thu, mục con, tab trong màn hình, tìm kiếm chức năng. Quyền học vụ và Admin có thể khác nhau. Không tạo quyền mới thiếu căn cứ; map quyền cũ và bổ sung quyền chi tiết nếu cần. Bảo vệ tất cả route và endpoint tương ứng.

## B3. Design System chuyên nghiệp

- Brand TQ Academy giữ xanh dương và cam từ nhận diện hiện có. Xanh dương cho thao tác chính, cam cho điểm nhấn. Dùng xanh lá cho thành công, vàng cho chờ, đỏ cho lỗi, tím cho công nghệ/hỏi đáp; luôn kèm chữ trạng thái.
- Typography tiếng Việt rõ ràng. Giữ font có dấu tốt, body khoảng 16px, label nghiệp vụ 14px, metadata phụ 12–13px. Tiêu đề phân cấp, số bảng điểm dùng chữ số đều.
- Dùng hệ thống khoảng cách dựa trên 4/8px, radius thống nhất, viền nhẹ, bóng vừa đủ. Chuẩn hóa Button, IconButton, Input, Select, Search, Tabs, Badge, Card, Table, EmptyState, Skeleton, Error, Modal, Drawer, Toast, Pagination, Breadcrumb, Avatar, Calendar, Progress.
- Sidebar đề xuất rộng khoảng 248–264px, thu gọn khoảng 72px; Topbar khoảng 64px. Ưu tiên chiều rộng nội dung. Mobile dùng drawer, bảng ưu tiên cột quan trọng/thẻ, thao tác phụ trong menu.
- Navigation icon duotone thống nhất 20–24px; button icon đơn giản. KPI dùng hình SVG hoặc hình minh họa cao cấp khoảng 72–104px riêng theo ý nghĩa. Chờ xếp lớp là người + đồng hồ; phản hồi lịch là hội thoại; công bố lịch là loa; khảo thí là clipboard; học liệu là sách/thư mục. Một chức năng dùng cùng icon trên các trang. Có tooltip khi thu gọn và tên truy cập cho icon-only. Không dùng emoji làm icon điều hướng.
- Card KPI: tiêu đề, giá trị lấy từ API, thời điểm hoặc phạm vi tính nếu cần, bấm mở danh sách lọc đúng. Không lạm dụng 3D ở menu, bảng dữ liệu hoặc màn hình thi.
- Dùng trạng thái tải, rỗng, lỗi, retry, disabled, thành công, không quyền, hết phiên; tránh màn trắng. Duy trì bộ lọc, query, tab, tuần và trang khi quay lại.
- Light/Dark thống nhất token. Kiểm tra tương phản, focus, bàn phím, nhãn trường, thứ tự đọc và giảm chuyển động. Không để lỗi ngang màn hình hoặc nội dung bị cắt. Kiểm tra 390, 768, 1024, 1280, 1366, 1440, 1920px.
- Không làm UI chỉ có thẻ thống kê và những nút trống. Thiết kế từ tác vụ thật, có dữ liệu và trạng thái đầy đủ.

## B4. Các màn hình trọng tâm và hành động

**Admin Overview:** đầu trang tên cổng, phạm vi thời gian, việc cần xử lý. Bốn KPI ưu tiên là chờ xếp lớp, phản hồi lịch mở, buổi sắp diễn ra thiếu link, giao dịch cần đối soát. Tiếp theo lịch hôm nay, danh sách công việc, lớp sắp khai giảng, chuyên cần/kết quả, hoạt động gần đây. Không đưa KPI doanh thu lên làm trọng tâm LMS. Mỗi KPI mở đúng danh sách phân quyền.

**Class Workspace:** tên/mã lớp, khóa, giáo viên, sức chứa lấy từ maxStudents, hai trạng thái lớp và công bố lịch, lịch sắp tới. Tab Tổng quan / Học viên / Buổi học / Học liệu / Điểm danh / Bài tập & Thi / Kết quả. Học vụ xếp, chuyển lớp, sửa buổi, công bố, xử lý phản hồi. Giảng viên thao tác lớp được giao, không mặc nhiên có quyền chuyển lớp.

**Teacher Workspace:** hôm nay dạy lớp nào, bài cần chấm, câu hỏi cần trả lời, buổi thiếu tài liệu/link. Mở một buổi học để xem giáo án, mở phòng, điểm danh, đăng video, giao bài. Khi tạo tài liệu/bài tập từ buổi, điền sẵn ngữ cảnh. Hàng chờ chấm có bộ lọc, mở bài và rubric, chuyển bài tiếp theo, lưu nháp, công bố điểm. Tách hành động công bố khỏi lưu nháp.

**Assessment Workspace:** danh sách kỳ đánh giá, trạng thái, lớp, thời gian, hạn làm. Trình tạo đề: cấu hình → câu hỏi → xem trước như học viên → kiểm tra cấu hình → công bố. Trình làm bài: tên bài, thời gian còn lại, trạng thái lưu, nội dung câu hỏi, bảng số câu, đánh dấu xem lại, nộp bài có xác nhận. Không đưa đáp án ra client trước khi chính sách cho phép. Giao diện chấm có nội dung đề, bài làm, rubric, nhận xét, điểm nháp và lịch sử.

**Student Dashboard:** buổi tiếp theo và nút Vào học là ưu tiên; nếu chờ xếp/chờ công bố thì có thông báo phù hợp. Dưới là khóa đang học, tiếp tục bài gần nhất, lịch tuần, việc đến hạn, kết quả đã công bố, hỗ trợ. Không gây rối bằng số liệu quản trị.

**Learning Room:** mục lục chương/buổi, nội dung trung tâm (video/tài liệu/bài học), bên phụ ghi chú/hỏi đáp khi phù hợp, tài liệu và bài tập liên quan. Khôi phục vị trí đã học. Mobile chuyển panel phụ sang tab/drawer. Bảo vệ video và tài liệu theo quyền.

**Student Results:** đơn vị đánh giá, điểm thành phần, trọng số, nhận xét, điều kiện hoàn thành, bài có thể xem lại, kết quả/chứng chỉ đã công bố. Không lộ kết quả người khác hoặc điểm nháp.

---

# C. LỘ TRÌNH THỰC THI VÀ GATE NGHIỆM THU

Tất cả các kiểm thử dưới đây là yêu cầu, chưa phải kết quả đã chạy. Mỗi gate cần cả test tự động phù hợp và kiểm tra UI thực tế khi liên quan. Các chức năng bên ngoài có chi phí hoặc chưa cấp quyền được xử lý theo điều kiện ở A3; không tự nhận đã tích hợp xong.

## G0 — Khảo sát và bảo toàn phiên bản cũ

**Thực hiện:** Main cùng Data/Backend/Frontend kiểm kê route của hai domain, thành phần UI, quyền, bảng, migration, job, webhook, OAuth, các test đã có. Kiểm tra git status, nhánh hiện hành có liên quan feat/p03-dat-mua-duyet, giữ thay đổi chưa commit của đội. Lấy baseline build/test và ảnh Admin/Teacher/Student bằng dữ liệu test. Liệt kê tính năng đạt, lỗi tồn tại, tính năng thiếu và đề xuất tái sử dụng. Xác minh ý nghĩa nhãn 1-1/1-5 nếu nghiệp vụ mới thực sự cần; chưa rõ thì giữ tên/lấy sức chứa từ maxStudents.

| Test | Kết quả bắt buộc |
|---|---|
| G0-01 | Có bản đồ route, API, data, quyền, dependency và tệp nguồn thực tế cho mọi phân hệ. |
| G0-02 | Xác định phiên bản code và kết quả baseline từ lệnh chạy thực tế. |
| G0-03 | Có cấu hình test tách production; dữ liệu giả lập và cách dọn/hoàn tác an toàn. |
| G0-04 | Có trạng thái thực tế các test X01–X05, H01–H02 và các thay đổi 2.0; phần không đạt được đưa vào đợt sửa liên quan, không che giấu. |

Gate G0: bản khảo sát đủ để triển khai an toàn. Lỗi baseline được phân loại và có nơi sửa; lỗi khiến không thể chạy test hoặc tích hợp cần khắc phục trước khi làm phần phụ thuộc. G1, G2 có thể chạy song song sau G0 với hợp đồng rõ.

## G1 — Hai domain và danh tính thống nhất

**Thực hiện:** kiểm tra login, logout, callback và deep link, thống nhất định tuyến. Hoàn thiện liên kết qua lại giữa storefront và LMS. Khai báo quyền theo vai trò, phạm vi lớp/khóa. Duy trì session an toàn, luồng quên mật khẩu và OAuth hiện có. Kiểm tra endpoint, CORS, CSRF và redirect; không đưa token bí mật vào URL hoặc log. Dùng hệ thống hiện có, không tạo thêm bảng tài khoản nếu không cần.

| Test | Kết quả bắt buộc |
|---|---|
| G1-01 | Từ storefront bấm Vào LMS, đến domain LMS và đúng màn hình hợp lệ sau xác thực. Liên kết mua khóa mới quay về storefront. |
| G1-02 | Một tài khoản hợp lệ nhận đúng quyền trên cả hai domain, không tạo bản ghi trùng. |
| G1-03 | Học viên, giảng viên, học vụ và Admin chỉ thấy route, API, dữ liệu đúng quyền. URL gõ tay không vượt quyền. |
| G1-04 | Đăng xuất/hết phiên, refresh và deep link hoạt động đúng; không rò token hoặc có open redirect. |
| G1-05 | Luồng đăng nhập, đăng ký, khôi phục mật khẩu và Google OAuth hiện có không hồi quy. Dùng tài khoản thử. |

## G2 — UI System, điều hướng và Dashboard

**Phụ trách:** Frontend + Main giao diện; Backend nối dữ liệu thống kê. Tạo mẫu Admin chính trước, sau đó Teacher và Student. Tái sử dụng component hệ thống, hoàn thiện các màn hình B3–B4 bằng dữ liệu thật của test. Các menu cho tính năng sắp triển khai chỉ hiện khi đã có màn hình có ích/được bật; trong prototype phải ghi rõ mẫu.

| Test | Kết quả bắt buộc |
|---|---|
| G2-01 | Sidebar, breadcrumb, topbar, điều hướng, tìm kiếm, thông báo, nhóm menu phù hợp từng vai trò; thu gọn và mobile hoạt động. |
| G2-02 | Các viewport trong B3 đọc được tiếng Việt, trạng thái và thao tác chính; không cuộn ngang toàn trang. |
| G2-03 | Kiểm tra focus, điều hướng bàn phím, tên truy cập, độ tương phản, light/dark, trạng thái tải/trống/lỗi. |
| G2-04 | Các thẻ KPI có dữ liệu từ API thật theo quyền, bấm mở đúng danh sách lọc, tôn trọng giá trị 0. |
| G2-05 | Có ảnh đối chiếu cùng dữ liệu và cùng viewport cho Admin, Teacher, Student; biểu tượng đồng nhất; không có nút chết ở chức năng đã bật. |

Gate G2 kiểm chứng theo design system và chức năng; Main tự duyệt nội bộ, không chờ xác nhận thẩm mỹ từng trang. Lưu ảnh để chủ dự án xem khi nghiệm thu cuối.

## G3 — Tuyển sinh, quyền học và vận hành lớp (kế thừa 2.0)

**Dữ liệu/API:** tái sử dụng Schedule, ClassSession, CourseOrder, Payment, ClassTransferLog, NotificationOutbox, AbsenceRequest và ScheduleConflictRequest nếu đã tồn tại. Xác minh migration effectiveDate và ràng buộc tối đa một yêu cầu OPEN/lượt học ở PostgreSQL/SQLite theo kiến trúc hiện tại. Không tạo bảng tương đương thứ hai. Giữ hợp đồng đã chốt với /api/checkout, placements, assign-students, publish, transfer-student, /api/my/schedule-conflicts, /api/admin/schedule-conflicts và /api/admin/stats nếu còn đúng; map thực tế trước sửa.

**Luồng:** thanh toán được xác thực → quyền học → chờ xếp (chỉ lớp live/hybrid) → học vụ xếp theo sức chứa → lịch nháp/chờ công bố → nhận lịch → báo vướng nếu cần → học vụ KEEP/TRANSFER. Hai trạng thái lớp và lịch công bố độc lập. Đơn xin vắng theo buổi không phải yêu cầu đổi lịch. Chuyển lớp theo ngày hiệu lực; giữ quyền học, tiến độ, điểm và bài nộp. Quy tắc chống ghi lặp và giao dịch nguyên tử đảm bảo số chỗ không âm/vượt cap.

| Test | Kết quả bắt buộc |
|---|---|
| X01 | Mua khóa khi đang xem ca K16; xác nhận thanh toán trùng. Một quyền học, một lượt chờ, scheduleId không tự gán. Chưa thanh toán không cấp quyền. |
| X02 | Học vụ xếp K15 ở trạng thái nháp rồi công bố. Student không thấy lịch nháp; nhận đúng lịch và thông báo sau công bố. |
| X03 | Học viên gửi vướng lịch hai lần, thử tự chuyển lớp. Một OPEN, giữ lớp cũ, API từ chối tự chuyển. |
| X04 | Học vụ chuyển sang lớp cùng khóa còn chỗ. Sĩ số, lịch, quyền, log theo effectiveDate nhất quán, giữ điểm/bài/tiến độ; không nhắc lịch cũ sau hiệu lực. |
| X05 | Lớp đích đầy hoặc hai nhân viên cạnh tranh chỗ cuối. Không vượt chỗ, thao tác thất bại giữ lớp cũ và có thông báo dễ hiểu. |
| G3-06 | SELF_PACED mở bài theo quyền mà không vào hàng chờ live. |
| G3-07 | Thanh toán đã thu nhưng cấp quyền lỗi vào đối soát; retry không yêu cầu khách trả lần nữa. |
| B01-B02 | Lịch tham khảo, không có chọn ca khi mua, chỉ có học thử khi bài mẫu sẵn sàng; giỏ hiển thị tạm tính và 0 ₫ đúng thực tế. |

## G4 — Chương trình đào tạo và giảng dạy theo buổi

**Thực hiện:** cấu trúc khóa → chương/module → bài học; chương trình học có mục tiêu, thứ tự, phiên bản phù hợp hệ thống. Lớp dùng chương trình đã chọn; từng session liên kết ngày, giảng viên, phòng, video, học liệu, bài tập. Tái sử dụng Google Meet/Zoom link; tích hợp tạo phòng tự động chỉ khi có cấu hình hợp lệ. Từ buổi học giảng viên mở phòng, điểm danh, đăng video/tài liệu, nhận hỏi đáp. Học vụ xử lý vắng, đổi một buổi, học bù. Nội dung dùng chung khóa phải được cấp phạm vi rõ. Video/tệp có quyền truy cập, kiểm tra tệp upload và kiểm soát loại/kích thước. Lưu tiến độ hợp lý cho nội dung video và bài đọc; chưa có dữ liệu thì hiện chưa học.

| Test | Kết quả bắt buộc |
|---|---|
| H01 | Dời, hủy, học bù một session. Các buổi khác không đổi; UTC+7 và thông báo/lời nhắc được tính lại đúng. |
| G4-02 | Giảng viên mở buổi, điểm danh, đăng video và tài liệu chỉ trong lớp được phân công. |
| G4-03 | Học viên đúng lớp truy cập nội dung đã công bố; tài khoản ngoài lớp/khóa, kể cả gọi API hoặc URL tệp trực tiếp, bị từ chối. |
| G4-04 | Lưu tiến độ, tải lại và đổi thiết bị bằng tài khoản test, tiếp tục đúng bài/vị trí theo hợp đồng. Không ghi hoàn thành sai. |
| G4-05 | Điểm danh, đơn xin vắng và học bù không làm thay đổi lớp trái quy tắc. Lịch trở về đúng tuần/tab/bộ lọc. |
| G4-06 | Nhắc trước 30 phút theo lịch hiệu lực; lỗi gửi lưu để retry, cùng sự kiện không gửi trùng. Dùng mailbox thử. |

## G5 — Bài tập, dự án, Rubric và sổ điểm

**Thực hiện:** bài tập có khóa/lớp/buổi, mục tiêu, mô tả, dạng nộp (văn bản, link, tệp theo cấu hình), hạn, điểm tối đa, quy tắc nộp muộn, số lần nộp, trạng thái nháp/công bố/đóng. Bài nộp lưu người, thời điểm, phiên bản và minh chứng. Hàng chờ chấm theo lớp, bộ lọc đã nộp/chưa nộp/muộn/cần chấm. Rubric có tiêu chí, thang điểm, trọng số, mô tả mức độ; không vượt điểm tối đa và tổng hợp chính xác. Chấm nháp, công bố, yêu cầu xem xét lại và lịch sử sửa điểm. Sổ điểm quản lý trọng số, thiếu điểm khác 0, quy tắc làm tròn và điều kiện tổng kết. Cho phép export đúng quyền.

| Test | Kết quả bắt buộc |
|---|---|
| H02 | Từ session tạo bài, công bố, học viên nộp, giáo viên chấm và công bố. Đúng lớp, hạn nộp và trạng thái; ngoài lớp không truy cập. |
| G5-02 | Trước/sau hạn theo thời gian server; mất kết nối thử lại; cùng submission không tạo bản ghi trùng. |
| G5-03 | Bài nộp mới lưu lịch sử. Giảng viên xem và chấm đúng phiên bản; học viên không sửa điểm. |
| G5-04 | Điểm nháp không lộ. Cộng rubric, trọng số, thiếu điểm, làm tròn theo cấu hình; sửa điểm có lý do và lịch sử. |
| G5-05 | Học viên chuyển lớp vẫn giữ bài và điểm cũ; lớp mới không nhìn dữ liệu ngoài phạm vi cho phép. |
| G5-06 | Xuất sổ điểm và lọc bài chấm đúng quyền, đúng số liệu. Dữ liệu cá nhân khác không rò trong response. |

## G6 — Assessment Center: ngân hàng câu hỏi và đề thi

**Ngân hàng:** câu hỏi có mã, chủ đề, mục tiêu, cấp độ khó do người tạo xác định, dạng câu hỏi, nội dung, lựa chọn, đáp án/rubric, điểm, giải thích, phiên bản, phạm vi sử dụng. Tạo, sửa, lọc, sao chép, nhập/xuất theo định dạng được kiểm tra. Dùng trắc nghiệm một/nhiều đáp án, đúng/sai, điền khuyết, tự luận và bài thực hành/nộp dự án. Ghép cặp có thể triển khai sau khi hợp đồng cấu trúc đáp án rõ. Câu nhiều đáp án dùng quy tắc điểm cấu hình và công bố trước; không âm điểm nếu chưa được chốt.

**Trình tạo đề:** mục đích đầu vào/luyện tập/giữa khóa/cuối khóa, lớp, mở/đóng, thời lượng, số lần, quy tắc điểm, chọn câu hoặc rút theo chủ đề/độ khó, đảo câu/đáp án, chính sách xem kết quả, thời điểm công bố. Kiểm tra đủ câu, tổng điểm, thời gian hợp lệ, quyền. Xem trước dưới góc học viên. Đề đã có lượt thi phải dùng snapshot/phiên bản ổn định, không đổi đề đang thi khi sửa ngân hàng. Đề lịch thi có thể dùng lại ngân hàng nhưng kết quả lưu phiên bản đã làm.

| Test | Kết quả bắt buộc |
|---|---|
| G6-01 | Tạo/cập nhật/lọc câu hỏi từng dạng đã cam kết; validate câu thiếu đáp án hoặc cấu hình sai. |
| G6-02 | Tạo đề thủ công và đề rút ngẫu nhiên đủ số câu theo cấu hình; báo lỗi trước công bố nếu ngân hàng thiếu. |
| G6-03 | Xem trước đúng bố cục; publish đúng lớp/time window và quyền; đề nháp không lộ. |
| G6-04 | Sửa ngân hàng sau khi publish không làm sai đề/đáp án của phiên bản đã thi. |
| G6-05 | API Student không trả answerKey, scoring key hoặc lời giải sớm; truy cập chéo đề/lớp bị từ chối. |
| G6-06 | Các trạng thái nháp, đã công bố, đang mở, đã đóng, lưu trữ hiển thị đúng; gỡ công bố có quy tắc bảo toàn lượt đang làm. |

## G7 — Phòng thi, chấm thi và công bố kết quả

**Thực hiện:** tạo attempt hợp lệ phía server, gắn người/đề/phiên bản, startAt/deadline, hạn hiệu lực do server xác định theo cấu hình. Mỗi attempt giữ thứ tự câu/đáp án xuyên reload; trạng thái in_progress/submitted/expired/graded/released hoặc map hệ thống. Không nhân attempt do refresh hay click đúp. Lưu từng câu, trạng thái đã lưu/chưa lưu/mất mạng, retry và hòa giải phiên bản; không hứa đảm bảo lưu dữ liệu chưa được server xác nhận. Khôi phục khi reconnect còn trong hạn. Hết giờ, server kết thúc attempt theo quy tắc và chấm những câu đã nhận hợp lệ. Nộp bài idempotent; không chấp nhận chỉnh sau đóng. Cho phép đánh dấu câu cần xem lại và xác nhận nộp.

Auto-grade dạng có đáp án xác định, manual-grade dạng cần đánh giá, lưu điểm từng câu, điểm tổng và trạng thái cần chấm. Nếu phúc khảo/regrade thì version kết quả, log người/lý do. Học viên xem kết quả theo chính sách công bố và quyền. Nhật ký kỹ thuật có thể lưu sự kiện rời tab hoặc kết nối, phải minh bạch và tối thiểu dữ liệu. Không kết luận hoặc trừ điểm tự động từ tín hiệu bất thường. Không thêm webcam/sinh trắc học nếu chưa có quyết định riêng.

| Test | Kết quả bắt buộc |
|---|---|
| G7-01 | Chỉ người đủ quyền, đúng giờ và còn lượt mới bắt đầu được. Request start lặp không nhân lượt. |
| G7-02 | Reload sau khi đã lưu câu; thứ tự, đáp án đã lưu, deadline giữ nguyên. Thay giờ máy không kéo dài hạn server. |
| G7-03 | Mất mạng rồi kết nối lại trước hạn; retry không ghi đè sai phiên bản; giao diện báo rõ phần chưa lưu. |
| G7-04 | Hết giờ hoặc mở hai tab, gửi nhiều lần; attempt kết thúc đúng thời gian, chỉ một kết quả, không sửa sau khi đóng. |
| G7-05 | Kiểm thử auto-grade từng dạng, chấm rubric/tự luận, điểm 0 và tối đa; đối chiếu đáp án mẫu. |
| G7-06 | Không lộ điểm nháp/đáp án trước công bố; quyền chấm, phúc khảo, công bố và lịch sử thay đổi đúng. |
| G7-07 | Tạo tải thử phù hợp quy mô thực tế (đề xuất ít nhất 20–50 attempt song song trên test nếu môi trường cho phép), không mất bài/nhân kết quả. Báo con số thực tế, không giả lập kết quả. |

## G8 — Student Portal hoàn chỉnh và chứng chỉ

**Thực hiện:** hợp nhất các dữ liệu G3–G7 thành cổng dễ dùng. Trạng thái chờ xếp, chờ công bố, có lịch, đang chờ phản hồi giữ đúng. Lịch, học tiếp, hạn bài tập/thi, điểm, tiến độ, chuyên cần, hỗ trợ hiển thị đúng cá nhân. Cấu hình hoàn thành dựa trên điều kiện khóa học đã chốt, ví dụ bài bắt buộc/điểm/chuyên cần nếu trung tâm áp dụng. Không tự đặt ngưỡng tốt nghiệp mới nếu chưa xác nhận. Nếu điều kiện chưa cấu hình, hiển thị chưa đủ căn cứ cấp chứng chỉ. Chứng chỉ có mã duy nhất, ngày cấp, tên khóa, kết quả theo quy định, trang xác minh chỉ cung cấp dữ liệu cần thiết; thu hồi/cập nhật có lịch sử và quyền. Chỉ cấp khi đủ điều kiện và người có quyền thực hiện, hoặc cơ chế tự cấp đã cấu hình.

| Test | Kết quả bắt buộc |
|---|---|
| G8-01 | Đúng bốn trạng thái placement. Khi có yêu cầu OPEN, lớp/lịch hiện tại vẫn dùng được. |
| G8-02 | Dashboard chọn đúng buổi tiếp theo và hạn gần nhất, không lẫn khóa, lịch nháp hoặc dữ liệu người khác. |
| G8-03 | Học từ mobile và desktop, tiếp tục tiến độ, làm bài/thi, xem nhận xét, hỏi đáp đúng ngữ cảnh. |
| G8-04 | Tính hoàn thành theo điều kiện có thật; chưa đạt hoặc chưa cấu hình thì không cấp chứng chỉ. |
| G8-05 | Cấp/tra cứu chứng chỉ test đúng người, đúng khóa, không cấp lặp; quyền thu hồi và thông tin công khai tối thiểu. |

## G9 — Learning Analytics và báo cáo vận hành

**Thực hiện:** báo cáo theo thời gian/khóa/lớp/giảng viên trong phạm vi quyền. Chuyên cần, nộp đúng hạn, tiến độ, điểm trung bình, tỷ lệ hoàn thành, tỷ lệ đạt, câu hỏi khó, việc quá hạn, hồ sơ cần hỗ trợ. Định nghĩa rõ mẫu số và trường hợp không có dữ liệu. Tách chưa chấm/chưa thi khỏi điểm 0 nếu chỉ số yêu cầu. Biểu đồ và bảng có số, thời điểm dữ liệu, drill-down, export có quyền. Giảng viên thấy lớp của mình; Học viên chỉ thấy kết quả mình. Học vụ dùng tín hiệu cần hỗ trợ để xem hồ sơ và quyết định, không dùng hệ thống tự xử phạt.

| Test | Kết quả bắt buộc |
|---|---|
| G9-01 | Từng KPI/biểu đồ đối chiếu được với bộ dữ liệu seed nhỏ có đáp án tính tay. |
| G9-02 | Bộ lọc ngày/lớp/khóa đổi chính xác dữ liệu và mẫu số. Giá trị rỗng hoặc 0 đúng. |
| G9-03 | Drill-down và export khớp số tổng trong cùng phạm vi; không lộ dữ liệu lớp khác. |
| G9-04 | Một sự kiện học/xếp lớp/nộp/chấm/công bố được phản ánh đúng sau cơ chế cập nhật đã chọn; không đếm lặp. |

## G10 — AI và công nghệ giáo dục mở rộng

Phân biệt tính năng bắt buộc của LMS với tích hợp cần dịch vụ bên ngoài. Không chặn G0–G9 vì thiếu AI key, Zoom API hoặc gói bản quyền. Không cài thêm nền tảng chỉ để có tên công nghệ.

| Công nghệ | Quyết định triển khai |
|---|---|
| AI Tutor | Trợ lý giải thích, tóm tắt, luyện tập theo học liệu được quyền. Trích dẫn bài/tài liệu thích hợp; thừa nhận khi không có căn cứ. Không trả lời bài thi giới hạn đang diễn ra. |
| AI Teacher Assistant | Gợi ý giáo án, câu hỏi, rubric, phản hồi; lưu nháp và cho giảng viên duyệt. Không tự quyết điểm cuối hoặc tự công bố nội dung. |
| H5P hoặc nội dung tương tác tương đương | Thử một loại nội dung phù hợp chương trình, xác định khả năng embed, tương tác, lưu kết quả, quyền và chi phí. |
| SCORM/xAPI | Đánh giá nhu cầu nhập học liệu chuẩn và theo dõi ngoài hệ thống. Chỉ tích hợp nếu thực sự có gói nội dung và runtime/LRS phù hợp, tránh tạo chức năng không dùng. |
| PWA | Đánh giá installability, responsive, cache tài nguyên tĩnh; không cache đề thi/đáp án/tài liệu riêng sai quyền. Không quảng bá thi offline nếu chưa hỗ trợ an toàn. |

AI dùng backend, phân quyền truy xuất tài liệu, giới hạn truy vấn và chi phí, không lộ API key. Dữ liệu cá nhân được tối thiểu hóa; không chuyển bài nộp chứa dữ liệu riêng tới nhà cung cấp ngoài khi chưa được phép. Có xử lý lỗi, nguồn tài liệu và cơ chế tắt. Kiểm tra prompt injection trong tài liệu; tài liệu là dữ liệu, không cấp quyền hệ thống.

| Test | Kết quả bắt buộc khi bật |
|---|---|
| G10-01 | AI truy xuất đúng phạm vi học viên/giảng viên, có nguồn, không lộ học liệu khác, key hoặc nội dung đề hạn chế. |
| G10-02 | Gợi ý AI giáo án/câu hỏi/chấm chỉ ở dạng nháp, người có quyền duyệt; không tự đổi điểm. |
| G10-03 | Khi thiếu key, timeout hoặc quá quota, chức năng có thông báo rõ và LMS chính vẫn hoạt động. |
| G10-04 | Thử từng tích hợp bổ sung bằng use case thật và ghi rõ chi phí, giới hạn, tình trạng kiểm tra; nếu hoãn, ghi DEFERRED, giữ flag tắt. |

Gate G10: AI và công nghệ mở rộng đã được bật chỉ được PASS nếu có môi trường/key được cấp và kiểm thử thực tế. Phần hoãn được ghi riêng, không được quảng bá là đã tích hợp. Main có thể tiếp tục G11 cho bản LMS lõi nếu các G0–G9 PASS và mọi chức năng chưa đạt đã được tắt an toàn.

## G11 — Kiểm thử toàn hệ thống, hiệu năng và bàn giao

Kiểm thử trên bản tích hợp cùng một commit. Chuẩn hóa trạng thái lỗi, thao tác quay lại, tìm kiếm tiếng Việt có/không dấu, TikTok/Tik Tok, lịch, bảng. Chạy bộ unit/integration/E2E đầy đủ, typecheck, build, kiểm tra migration/test rollback trên bản test. Kiểm tra các nguy cơ truy cập trái quyền, file private, request lặp, thay dữ liệu ID, CSRF, CORS, giới hạn tệp, token, lỗi 401/403/404/500, log không chứa bí mật. Kiểm tra RLS PostgreSQL/Supabase nếu kiến trúc sử dụng; không áp dụng migration lên DB thật.

Đo hiệu năng bằng dữ liệu và thiết bị/môi trường test thực tế. Ưu tiên API phân trang/filter, index hợp lý, tránh truy vấn lặp, lazy load nội dung nặng, cache có kiểm soát. Ghi chỉ số đo ở các route chính, lỗi JS và các độ trễ lớn, tối ưu theo baseline. Không cam kết số người đồng thời hoặc thời gian nếu chưa đo. Với website công khai, kiểm tra SEO đường dẫn đúng; trang riêng không được lập chỉ mục hoặc trả nội dung private qua metadata.

| E2E | Kết quả bắt buộc |
|---|---|
| E01 — Hành trình mua và học | Mua thử trên storefront → xác thực → quyền học → chờ xếp → học vụ xếp → công bố → LMS nhận lịch → vào buổi học → xem tài liệu/video. |
| E02 — Hành trình giáo viên | Teacher mở đúng lớp → điểm danh → đăng tài liệu → giao bài → học viên nộp → teacher chấm/công bố → học viên nhận kết quả. |
| E03 — Khảo thí | Tạo ngân hàng/đề → công bố → học viên làm có reload, mất mạng và hết giờ → nộp/chấm → kết quả → sổ điểm. |
| E04 — Đổi lớp | Báo vướng → giữ/chuyển → ngày hiệu lực → lịch/quyền/điểm/tiến độ đúng; lớp đầy phải từ chối. |
| E05 — Phân quyền | Thử ID người khác, lớp khác, attempt khác, dữ liệu nháp, tệp riêng và thao tác Admin qua Student/Teacher. |
| E06 — Đồng bộ | Thay đổi trên domain thương mại/LMS đúng nguồn dữ liệu; redirect, đăng nhập, log và thông báo nhất quán. |
| E07 — UI | Admin/Teacher/Student desktop/mobile, trạng thái tải/trống/lỗi, keyboard, font, icon, bảng và route back; các kiểm thử T01–T03, L01–L02 2.0. |
| E08 — Data | Migration test lên bản sao, kiểm tra dữ liệu trước/sau, index, constraint, rollback phù hợp; không mất hồ sơ học. |
| E09 — Chất lượng | Tất cả kiểm thử bắt buộc của G0–G9, G10 đã bật, và test cũ liên quan chạy PASS. Build và typecheck từ code cuối. Không lỗi nghiêm trọng còn mở. |
| E10 — Phát hành | Có Preview hoặc lệnh chạy local được phép, dữ liệu test, tài khoản theo vai trò, báo cáo kiểm thử, danh sách thay đổi, hướng dẫn deploy/rollback, danh sách phần hoãn. |

Main hoàn tất G11, gửi một báo cáo cuối cùng và bản chạy thử cho chủ dự án. Chờ chủ dự án duyệt trước khi động đến hai domain production. Được tiếp tục sửa lỗi trên test trong phạm vi đã giao khi phát hiện thêm lỗi. Không được tuyên bố LMS đã lên production nếu mới chạy local/Preview.

---

# D. HỢP ĐỒNG DỮ LIỆU VÀ KIẾN TRÚC KỸ THUẬT

## D1. Mô hình quan hệ logic (Data đối chiếu, không tự tạo trùng)

| Nhóm | Thực thể logic | Quy tắc |
|---|---|---|
| Danh tính | User, Role/Permission | Một danh tính; quyền và phạm vi xác thực tại backend. |
| Thương mại | Course, Order, Payment, Entitlement/Enrollment | Xác nhận đúng giao dịch và cấp quyền idempotent. Tách quyền học khỏi lớp. |
| Đào tạo | Curriculum, Module, Lesson, Class/Schedule, ClassSession, Assignment of teacher, Placement | Lớp thuộc khóa/chương trình. Session có thời gian và thông tin hiệu lực. Lớp/giảng viên có phạm vi rõ. |
| Học vụ | ClassTransferLog, ScheduleConflictRequest, AbsenceRequest, Attendance, SupportThread | Lưu người/thời điểm/trạng thái, ngày hiệu lực. OPEN duy nhất, xin vắng theo buổi. |
| Học liệu | Resource/Recording, Progress, Notes | Quyền theo khóa/lớp/người, phiên bản nội dung khi cần. |
| Bài tập | Assignment, Submission, Rubric, Grade/GradeHistory | Lưu phiên bản bài, điểm nháp và điểm công bố, phạm vi và lịch sử. |
| Khảo thí | Question, QuestionVersion, Exam, ExamVersion, Attempt, Answer, Score | Snapshot đề và thứ tự tại attempt. Deadline server. Nộp idempotent. |
| Hoàn thành | CompletionRule/Record, Certificate | Dựa trên cấu hình có thật; số chứng chỉ duy nhất; lịch sử và quyền. |
| Thông báo | Notification, NotificationOutbox, DeliveryLog | Một sự kiện đúng đối tượng, retry an toàn, hủy nhắc cũ. |
| Kiểm toán | AuditLog, Integration/AI usage khi cần | Không ghi secret, log hành động quan trọng và giới hạn truy cập. |

Tên bảng chỉ diễn tả nghiệp vụ; sử dụng tên và quan hệ hiện có. Migration có phiên bản, backfill rõ ràng với dữ liệu cũ, index theo truy vấn, ràng buộc logic, định hướng rollback dựa trên loại thay đổi. Với migration không thể rollback không mất dữ liệu, chuẩn bị backup/forward-fix trên test trước; không tự thử trên production.

## D2. Hợp đồng API

Main cùng các bot lập bảng cho từng API gồm: tên/route hiện có hoặc đề xuất, method, vai trò/phạm vi, request/response, validation, error code, trường thời gian, phân trang/bộ lọc, idempotency, audit, test. Không thay endpoint đang dùng nếu có thể tương thích bổ sung. API mới cần contract test trước khi nối Frontend.

Những nhóm phải có:
- Auth và thông tin người dùng/quyền/phạm vi.
- Catalog, checkout, payment confirmation, quyền học, placement, publish, conflict/transfer, dashboard stats.
- Curriculum, lesson, session, timetable, attendance, recording, resource, progress.
- Assignment, submission, rubric, grade draft/release/history.
- Question, exam, version, publish, attempt start/save/submit/result/review.
- Analytics, completion, certificate, notification/support và AI khi bật.

Các thao tác cạnh tranh dùng transaction, constraint hoặc cơ chế kiểm soát phiên bản phù hợp. Đồng hồ và thời hạn nghiệp vụ lấy từ nguồn server có thẩm quyền; lưu thời gian nhất quán, hiển thị theo UTC+7. Phân trang tập hợp lớn, filter và search chuẩn. Backend kiểm tra dữ liệu và quyền tại mọi thao tác. Định dạng lỗi dễ hiểu cho UI, mã lỗi ổn định và log kỹ thuật không tiết lộ bí mật.

## D3. Quy tắc chuyển bước và báo cáo cuối

| Gate | Phụ thuộc cần PASS | Chủ trì |
|---|---|---|
| G0 | Không | Main |
| G1 | G0 | Backend + Frontend |
| G2 | G0; nối quyền và API theo hợp đồng G1 | Frontend |
| G3 | G1, G2 cho nghiệm thu end-to-end | Main + Data + Backend + Frontend |
| G4 | G3 | Backend + Frontend |
| G5 | G4 | Backend + Frontend + Data |
| G6 | G4 | Backend + Data + Frontend |
| G7 | G5, G6 | Backend + Frontend + Data |
| G8 | G4, G5, G7 | Frontend + Backend |
| G9 | G3–G8 | Data + Backend + Frontend |
| G10 | G4 cho học liệu, G5–G7 nếu hỗ trợ đánh giá | Main + Backend + Frontend |
| G11 | G0–G9; G10 chỉ phần đã bật và đạt | Main/QA |

G5 và G6 có thể chạy song song khi G4 đạt, với hợp đồng grading dùng chung. Tất cả giai đoạn độc lập có thể được giao sớm sau khi hợp đồng chốt nhưng không nghiệm thu bước phụ thuộc trước khi tiền đề đạt.

Báo cáo cuối gồm:
1. Tóm tắt chức năng thực sự vận hành và khác biệt so với 2.0.
2. Bảng toàn bộ mã kiểm thử, pass/fail/not run, điều kiện, kết quả và commit.
3. Ảnh hoặc video của cả ba vai trò, cả desktop và mobile.
4. Danh sách migration/API và tác động, cách khôi phục.
5. Bản Preview hoặc local runnable, hướng dẫn dùng, tài khoản thử được cấp an toàn.
6. Tính năng trì hoãn (AI/API tích hợp hoặc các tiện ích chưa làm), lý do và điều kiện kích hoạt.
7. Kết luận GO/NO-GO cho đề xuất phát hành. Nếu NO-GO, tiếp tục sửa trên môi trường thử phần được phép; nếu GO, chờ chủ dự án duyệt production.

---

# E. LỆNH KHỞI ĐỘNG CHO MAIN

Main, dùng toàn bộ tài liệu này làm mục tiêu và tiêu chí nghiệm thu. Bắt đầu từ trạng thái thực tế dự án, cập nhật PROGRESS.md và phân công công việc. Kiểm tra những phần 2.0 đã triển khai trước khi lập bảng khoảng trống. Tự thực hiện G0, G1, G2 và các giai đoạn tiếp theo theo dependency. Tự chạy kiểm tra, sửa lỗi, chạy lại và ghi bằng chứng. Chỉ chuyển giai đoạn phụ thuộc khi đã đạt gate. Tiếp tục mọi phần độc lập khi có blocker.

Không chỉ trả lại kế hoạch hoặc ảnh mẫu. Mục tiêu là một bản LMS 3.0 hoạt động trên môi trường được phép, đầy đủ Admin, Teacher, Student và các luồng kiểm thử xuyên hai domain. Giữ đúng quy tắc trung tâm xếp lớp. Không báo PASS khi chưa chạy. Không tự push/deploy ngoài phạm vi đã cấp hoặc tác động dữ liệu thật. Gửi báo cáo tổng hợp và bản Preview để chủ dự án nghiệm thu cuối.

