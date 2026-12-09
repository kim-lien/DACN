# Triển khai yêu cầu đầy đủ

Giữ header, footer, bố cục và phong cách giao diện hiện tại. Mở rộng ngay trên dự án Next.js/NestJS/PostgreSQL.

- [x] Mã cây cố định, tình trạng, bảo dưỡng, lịch sử và ảnh kiểm tra.
- [x] Vai trò giao nhận; phân công, giao mua/thuê, thất bại, thu hồi, ảnh và lịch sử.
- [x] GIS cho bốn vai trò; lưu tọa độ, chọn điểm, tìm địa chỉ, lọc ngày/trạng thái/khu vực, bán kính và chỉ đường.
- [x] Chăm sóc từng cây; lịch, phân công, xác nhận, kết quả, chi phí và lịch sử.
- [x] Tài khoản cá nhân, đổi mật khẩu và địa chỉ.
- [x] Gia hạn thuê có báo phí, duyệt, lịch thu hồi và thanh toán bổ sung.
- [x] Thông báo công việc, yêu cầu mới, trạng thái và nhắc lịch.
- [x] Bộ lọc sản phẩm, sản phẩm nổi bật và khuyến mãi áp dụng vào báo giá/đặt hàng.
- [x] Dashboard theo vai trò, báo cáo, biểu đồ và xuất CSV.
- [x] Migration dữ liệu hiện có, kiểm thử phân quyền, giao dịch, trình duyệt và build.

Tìm kiếm địa chỉ dùng Photon qua proxy có giới hạn tốc độ và cache; bản đồ Leaflet 1.9.4 với lớp nền OpenStreetMap, hiển thị ghi nguồn. Có thể thay nhà cung cấp bằng biến môi trường. Không tải hàng loạt bản đồ và không triển khai tự động gợi ý mỗi phím gõ.

## Dùng các chức năng mới

| Vai trò | Đường dẫn chính |
|---|---|
| Quản trị | `/admin/dashboard`, `/admin/assets`, `/admin/health`, `/admin/care`, `/admin/delivery`, `/admin/gis`, `/admin/extensions`, `/admin/reports` |
| Nhân viên | `/staff/dashboard`, `/staff/orders`, `/staff/rentals`, `/staff/assets`, `/staff/care`, `/staff/gis` |
| Giao nhận | `/delivery/dashboard`, `/delivery/tasks`, `/delivery/history`, `/delivery/gis` |
| Khách hàng | `/customer/profile`, `/customer/addresses`, `/customer/rentals`, `/customer/care`, `/customer/locations` |

- Tài khoản giao nhận: quản trị vào **Nhân viên giao nhận → Thêm mới**. Mật khẩu mới tối thiểu 10 ký tự. Tài khoản này có `NhanVien`, không tạo hồ sơ khách hàng.
- Giao/thu hồi: chuẩn bị hoặc xác nhận đơn → quản trị phân công → giao nhận nhận nhiệm vụ → bắt đầu → ghi hiện trạng từng cây thuê và hoàn tất. Công việc thất bại có lý do, có thể phân công giao lại. Khi đã giao cho bộ phận giao nhận, cập nhật trạng thái từ hồ sơ công việc.
- Sau thu hồi, cây ở **Chờ nhận kho**, rồi **Chờ kiểm tra** sau khi nhân viên hoàn tất hồ sơ trả. Chỉ khi xác nhận đủ điều kiện sử dụng cây mới trở lại tồn khả dụng.
- Chăm sóc: quản trị tạo lịch cho từng mã cây; địa điểm theo hợp đồng đang thuê hoặc kho. Phí phải được khách đồng ý trước khi thực hiện. Hoàn tất có kết quả, hiện trạng và chi phí đưa vào quyết toán. Cây chăm sóc tại kho chuyển sang bảo dưỡng khi bắt đầu; hoàn tất chăm sóc vẫn cần kiểm tra và xác nhận đủ điều kiện trước khi cho thuê lại.
- Lịch và phân công: kiểm tra trùng trong khoảng một giờ giữa chăm sóc, hậu mãi và giao nhận; kiểm tra cả trùng mã cây. Nhân viên/cây đang có việc thực hiện phải kết thúc việc trước. Không bắt đầu sớm quá một giờ trước lịch. Thu hồi bị chặn nếu còn chăm sóc đang làm; sau thu hồi tự hủy lịch chăm sóc chưa thực hiện và thông báo các bên.
- Quyền cập nhật gắn với hợp đồng hiện tại. Phân công kho cũ không cho phép sửa cây sau khi cây sang hợp đồng khác. Nhân viên chăm sóc chỉ được dẫn tới hồ sơ chăm sóc được giao, không được xem tài chính của hợp đồng do nhân viên khác phụ trách.
- Gia hạn: khách xem báo phí và xác nhận → quản trị duyệt → cập nhật ngày kết thúc, tạo khoản tiền thuê bổ sung, hủy lịch thu hồi chưa nhận và thông báo nhân viên. Không gia hạn khi thu hồi đã bắt đầu.
- GIS: lưu tọa độ từ bản đồ, tìm địa chỉ hoặc nhập số. Quản trị có thể sửa tọa độ địa chỉ, hợp đồng và kho. Sau thu hồi không tiếp tục tính cây ở địa chỉ khách. Lọc loại điểm, ngày, trạng thái; tìm khu vực bằng ô tìm kiếm, hoặc chọn tâm và bán kính.
- Địa chỉ đơn hàng là bản sao riêng. Khách sửa sổ địa chỉ không làm thay đổi đơn đã đặt. Chuyển địa điểm sử dụng hợp đồng là thao tác riêng của quản trị.
- Khuyến mãi: tạo chương trình trong **Khuyến mãi**, thêm điều kiện tại **Ưu đãi áp dụng**, khách chọn khi thanh toán. Backend kiểm tra thời gian, số lượt, số lượng và giá; hủy đơn chưa thu tiền hoàn lại lượt sử dụng.
- Thông báo nằm ở chuông và trang thông báo từng vai trò. Backend kiểm tra nhắc lịch mỗi phút, có chống tạo trùng cho cả lịch chăm sóc và lịch hậu mãi; không nhắc thu hồi lại cây đã thu hồi xong. Chưa gửi email/SMS ra ngoài.
- Báo cáo có khoảng ngày và xuất CSV; doanh thu không tính tiền cọc là doanh thu bán/thuê. Dòng tiền ròng thể hiện tiền thực thu trừ hoàn tiền.

## Kiểm chứng ngày 19–20/11/2026

- 37 kiểm thử PostgreSQL/API đạt, bao gồm giao dịch đồng thời, ảnh, phân quyền, kho, khuyến mãi, gia hạn, chăm sóc, quyết toán, GIS, trùng lịch, công việc kéo dài, lịch cũ sau đổi hợp đồng và dashboard trên 500 bản ghi. Bộ kiểm thử cũng qua với `TZ=UTC`; chuẩn hóa ghi ngày giờ theo giờ Việt Nam.
- Build backend/frontend đạt; 69 trang được tạo. Lint backend sạch; ngày 20/11 đã sửa hết lỗi cũ, `npm run lint` toàn frontend đạt 0 lỗi và 0 cảnh báo.
- Chạy dev được tách khỏi build; 19 lượt gọi API liên tục trong khi build đều thành công, mã dev không bị ghi đè.
- Trình duyệt: mở các trang của 4 vai trò, tạo danh mục, đặt thuê gói Cao cấp, phân quyền/hết phiên, hiển thị điện thoại. Kiểm tra thao tác tạo địa chỉ/tọa độ, giao nhận hoàn tất, chăm sóc hoàn tất, tải CSV và sửa tọa độ GIS; không còn lỗi runtime trong các lượt này.
- Database local `quanlycaycanh` đã nâng cấp lên 36 bảng; migration chạy lại thành công. Bản sao trước nâng cấp: `.migration-backup/before-full-workflows-1795089353227.dump`.
- Chưa tự động chuyển dữ liệu từ SQL Server cũ. Thanh toán và hoàn tiền vẫn cần đối soát giao dịch thực tế; bản đồ/tìm địa chỉ cần kết nối nhà cung cấp.
