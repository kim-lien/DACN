# Các trang và chức năng của hệ thống NHAI's Green

Tai lieu nay liet ke cac trang hien co trong ung dung web va ung dung mobile.
He thong co cac vai tro:

- Khach hang
- Nhân viên hỗ trợ
- Nhân viên giao nhận
- Quản trị viên

## 1. Các trang công khai

### Web

| Đường dẫn | Trang | Chức năng |
|---|---|---|
| `/` | Trang chủ | Giới thiệu cửa hàng, danh mục, sản phẩm nổi bật, chương trình mua/thuê và liên kết điều hướng |
| `/about` | Giới thiệu | Thông tin về NHAI's Green, dịch vụ kinh doanh cây, cho thuê, chăm sóc và bảo hành |
| `/services` | Dịch vụ | Tư vấn chọn cây, cho thuê cây, hướng dẫn chăm sóc và yêu cầu hậu mãi/bảo hành |
| `/products` | Danh sách sản phẩm | Tìm kiếm cây, lọc danh mục/hình thức mua hoặc thuê, lọc giá, lọc tồn kho và sắp xếp |
| `/products/[id]` | Chi tiết sản phẩm | Xem ảnh, mô tả, giá mua/giá thuê, số lượng, hướng dẫn chăm sóc; chọn mua hoặc thuê |
| `/login` | Đăng nhập | Đăng nhập tài khoản |
| `/register` | Đăng ký | Tạo tài khoản khách hàng |

Ghi chú: trang `/login` có liên kết “Quên mật khẩu” đến `/forgot-password`, nhưng dự án hiện chưa có file trang `forgot-password.tsx`; khi truy cập đường dẫn này hiện chưa có trang tương ứng.

### Mobile

- Màn đăng nhập.
- Màn đăng ký tài khoản khách hàng.
- Màn dashboard cá nhân sau đăng nhập.
- Mục Khám phá cây xanh để xem danh mục, lọc mua/thuê và xem chi tiết.
- Ứng dụng mobile hiện chưa có chức năng quên mật khẩu riêng.

## 2. Các trang dành cho khách hàng

### Web

| Đường dẫn | Trang | Chức năng |
|---|---|---|
| `/account` | Hồ sơ cá nhân | Xem/sửa hồ sơ, đổi mật khẩu và truy cập địa chỉ/thông báo/đơn thuê/hỗ trợ |
| `/customer/profile` | Hồ sơ khách hàng | Route cá nhân re-export trang `/account` |
| `/customer/addresses` | Sổ địa chỉ | Thêm, sửa, xóa địa chỉ; chọn địa chỉ mặc định; nhập hoặc chọn tọa độ trên bản đồ |
| `/customer/cart` | Giỏ hàng | Xem giỏ mua/thuê, thay đổi số lượng, tính tiền cọc/tổng tiền và xóa sản phẩm |
| `/customer/checkout` | Thông tin giao nhận | Chọn địa chỉ, xem ghim bản đồ, nhập thông tin người nhận và hình thức thanh toán |
| `/customer/payment` | Thanh toán | Xem hướng dẫn thanh toán, kiểm tra trạng thái thanh toán và xác nhận giao dịch |
| `/customer/order-confirmation` | Xác nhận đơn | Xem kết quả tạo đơn mua/đơn thuê |
| `/customer/my-orders` | Đơn hàng của tôi | Xem đơn mua/thuê, tiến độ xử lý, ngày giao, thanh toán và bản đồ công việc giao nhận |
| `/customer/rentals` | Cây đang thuê | Xem hợp đồng, ngày thuê, cây thuê, gia hạn, trả cây và quyết toán |
| `/customer/appointments` | Lịch hẹn | Xem lịch hẹn chăm sóc/bảo hành/hậu mãi |
| `/customer/care` | Chăm sóc cây | Xem lịch chăm sóc, trạng thái hiện tại và xác nhận lịch/chính sách liên quan |
| `/customer/after-sales` | Bảo hành/hậu mãi | Tạo và quản lý yêu cầu bảo hành, đổi trả hoặc hậu mãi |
| `/customer/support-detail?id=...` | Chi tiết hỗ trợ | Xem yêu cầu, trạng thái, SLA, lịch sử xử lý, ảnh đính kèm và phiếu bảo hành |
| `/customer/notifications` | Thông báo | Xem thông báo đơn hàng, giao nhận, chăm sóc, hỗ trợ và đánh dấu đã đọc |
| `/customer/locations` | Bản đồ vị trí | Xem bản đồ cây và công việc liên quan đến tài khoản khách hàng |

### Mobile

| Mục trong ứng dụng | Chức năng |
|---|---|
| Trang chủ | Xem tổng quan tài khoản và truy cập các phân hệ |
| Cây xanh | Xem danh sách, tìm kiếm, lọc mua/thuê, xem ảnh sản phẩm và xem chi tiết |
| Giỏ hàng | Xem giỏ hàng, điều chỉnh số lượng và tiến hành thanh toán |
| Đơn mua hàng | Xem danh sách đơn mua, chi tiết đơn, trạng thái và theo dõi công việc giao nhận trên bản đồ |
| Đơn thuê và hợp đồng | Xem hợp đồng thuê, trạng thái, gia hạn, trả cây và quyết toán |
| Gia hạn thuê | Xem yêu cầu gia hạn, báo giá và trạng thái gia hạn |
| Yêu cầu hỗ trợ | Tạo yêu cầu, xem trạng thái, chính sách, lịch sử và ảnh đính kèm |
| Bảo hành | Lọc yêu cầu thuộc nhóm bảo hành |
| Hậu mãi | Lọc yêu cầu thuộc nhóm hậu mãi |
| Đổi trả | Lọc yêu cầu thuộc nhóm đổi trả |
| Lịch hẹn hỗ trợ | Xem lịch hẹn và trạng thái lịch |
| Lịch chăm sóc cây | Xem lịch chăm sóc của từng hợp đồng/cây |
| Sổ địa chỉ | Thêm/sửa/xóa địa chỉ; lưu tọa độ và ghim vị trí trên bản đồ |
| Bản đồ | Xem địa chỉ, công việc giao nhận, chăm sóc và vị trí liên quan đến tài khoản |
| Thông báo | Xem thông báo cá nhân |
| Tài khoản | Xem/sửa hồ sơ, đổi mật khẩu và đăng xuất |

## 3. Các trang dành cho nhân viên hỗ trợ

### Web

| Đường dẫn | Trang | Chức năng chính |
|---|---|---|
| `/staff/dashboard` | Dashboard công việc | Xem công việc cá nhân, đơn mua/thuê, yêu cầu hậu mãi, SLA và lịch hôm nay |
| `/staff/gis` | Bản đồ GIS | Xem bản đồ theo đơn, khách hàng, chăm sóc, lịch hẹn, kho và công việc được phân công |
| `/staff/support` | Yêu cầu khách hàng | Tiếp nhận yêu cầu, xem danh sách, phân loại, xử lý và liên kết bảo hành |
| `/staff/supportdetail?id=...` | Chi tiết yêu cầu | Cập nhật trạng thái, gán nhân viên, SLA, lịch hẹn, ảnh và lập phiếu bảo hành |
| `/staff/warranties` | Xử lý bảo hành | Xem và cập nhật phiếu bảo hành |
| `/staff/aftersales` | Hậu mãi và chăm sóc | Xử lý yêu cầu hậu mãi, chăm sóc và đổi/trả |
| `/staff/appointments` | Lịch hẹn | Xem lịch hẹn bảo hành/hậu mãi và tạo lịch chăm sóc |
| `/staff/appointments-detail?id=...` | Chi tiết lịch hẹn | Xem thông tin, khách hàng, yêu cầu liên quan và cập nhật lịch |
| `/staff/sla` | Theo dõi SLA | Xem hạn phản hồi, hạn xử lý, yêu cầu quá hạn và tiến độ SLA |
| `/staff/orders` | Đơn mua | Xem đơn được phân công, trạng thái thanh toán, chi tiết sản phẩm và xử lý đơn |
| `/staff/rentals` | Đơn thuê | Xem hợp đồng thuê, tồn cọc, thời hạn, trạng thái và quyết toán |
| `/staff/rentals-detail?id=...` | Chi tiết đơn thuê | Xem tài sản/cây đang thuê, kiểm tra trả, phí phát sinh và quyết toán |
| `/staff/care` | Lịch chăm sóc từng cây | Xem lịch, tạo lịch mới, cập nhật hiện trạng, kết quả và lịch thực hiện |
| `/staff/assets` | Hiện trạng và mã cây | Xem mã cây, tình trạng, lịch sử và hồ sơ từng cây |
| `/staff/health` | Trạng thái sức khỏe cây | Route giao diện vận hành re-export workspace hiện trạng/chăm sóc |
| `/staff/inventory` | Kiểm tra tồn kho | Xem tồn kho khả dụng, đang thuê, giữ chỗ và bảo dưỡng |
| `/staff/customers` | Thông tin khách hàng | Tìm khách hàng phụ trách và xem thông tin liên hệ/đơn liên quan |
| `/staff/notifications` | Thông báo | Xem thông báo công việc được phân công |
| `/account` | Hồ sơ cá nhân | Cập nhật thông tin cá nhân và mật khẩu |

### Mobile

- Trang chủ/dashboard công việc.
- Đơn mua hàng và đơn thuê/hợp đồng.
- Yêu cầu hỗ trợ, bảo hành, hậu mãi, đổi trả.
- Lịch hẹn và lịch chăm sóc cây.
- Quản lý/kiểm tra hồ sơ từng cây.
- Theo dõi SLA.
- Tồn kho và thông tin khách hàng.
- Bản đồ GIS.
- Giao nhận nếu tài khoản được hiển thị theo vai trò phép.
- Thông báo và tài khoản.

## 4. Các trang dành cho nhân viên giao nhận

### Web

| Đường dẫn | Trang | Chức năng chính |
|---|---|---|
| `/delivery/dashboard` | Dashboard giao nhận | Xem công việc hôm nay, trạng thái chờ nhận/đang thực hiện/hoàn tất |
| `/delivery` | Trang mặc định giao nhận | Route gốc re-export giao diện dashboard của nhân viên giao nhận |
| `/delivery/tasks` | Giao cây và thu hồi | Nhận công việc, cập nhật trạng thái, xem địa chỉ khách hàng, ảnh và hiện trạng |
| `/delivery/history` | Lịch sử giao nhận | Xem công việc đã hoàn tất/thất bại/đã hủy |
| `/delivery/gis` | Bản đồ công việc | Xem vị trí công việc và công nhận vị trí khách hàng đã lưu |
| `/delivery/notifications` | Thông báo | Xem thông báo phân công/cập nhật công việc |
| `/account` | Hồ sơ cá nhân | Cập nhật hồ sơ và mật khẩu |

Trong công việc giao nhận, nhân viên có thể:

- Xem tên người nhận, số điện thoại và địa chỉ chi tiết.
- Xem ghim vị trí lấy từ địa chỉ đơn hàng đã lưu.
- Dùng “Chỉ đường trong hệ thống” để tính tuyến đường bằng OSRM trên bản đồ.
- Cập nhật trạng thái: chờ nhận, đã nhận, đang thực hiện, hoàn tất hoặc thất bại.
- Đính kèm ảnh giao nhận/thu hồi.
- Không chuyển sang Google Maps.

### Mobile

- Giao nhận: xem công việc được phân công và chi tiết từng công việc.
- Lịch sử giao nhận.
- Bản đồ công việc.
- Chỉ đường trong ứng dụng bằng bản đồ và định vị hiện tại.
- Cập nhật trạng thái giao nhận.
- Tải/chụp và xem ảnh giao nhận.
- Thông báo công việc.
- Tài khoản cá nhân.

## 5. Các trang dành cho quản trị viên

### Web

| Đường dẫn | Trang | Chức năng chính |
|---|---|---|
| `/admin/dashboard` | Dashboard vận hành | Thống kê đơn, thuê, hỗ trợ, kho, công việc, chăm sóc và đơn sắp hết hạn |
| `/admin/gis` | Bản đồ GIS | Xem địa chỉ khách hàng, kho, đơn đang thuê, công việc giao nhận/chăm sóc và lọc phạm vi |
| `/admin/support` | Tổng quan hậu mãi | Tổng quan yêu cầu, phân công nhân viên và quản lý luồng hỗ trợ |
| `/admin/supportdetail?id=...` | Chi tiết yêu cầu | Xem hồ sơ, phân công, xử lý trạng thái, SLA, lịch và ảnh |
| `/admin/sla` | Theo dõi SLA | Theo dõi hạn phản hồi/xử lý và yêu cầu quá hạn |
| `/admin/orders` | Đơn mua hàng | Xem, phân công nhân viên và cập nhật trạng thái đơn mua |
| `/admin/rentals` | Đơn thuê cây | Xem hợp đồng, trạng thái, thời hạn, quá hạn và chuyển sang quyết toán |
| `/admin/rentals-detail?id=...` | Chi tiết đơn thuê | Kiểm tra cây thuê, gia hạn, trả cây và quyết toán |
| `/admin/payments` | Thanh toán | Xem giao dịch, xác nhận đã nhận/đã hoàn và đối soát thanh toán |
| `/admin/delivery` | Giao nhận và thu hồi | Tạo công việc, chọn khách hàng/đơn, ghim địa chỉ đơn đã lưu và phân công nhân viên |
| `/admin/care` | Lịch chăm sóc từng cây | Tạo và cập nhật lịch chăm sóc, hiện trạng, nhân viên và kết quả |
| `/admin/appointments` | Lịch hẹn | Xem và quản lý lịch hẹn hậu mãi/bảo hành |
| `/admin/appointments-detail?id=...` | Chi tiết lịch hẹn | Cập nhật lịch, nhân viên, trạng thái và yêu cầu liên quan |
| `/admin/extensions` | Yêu cầu gia hạn | Xem và xử lý gia hạn thuê |
| `/admin/warranties` | Quản lý bảo hành | Xem phiếu bảo hành, ngày bắt đầu/hết hạn và trạng thái |
| `/admin/aftersales` | Hậu mãi và chăm sóc | Quản lý dịch vụ, yêu cầu và luồng hậu mãi |
| `/admin/assets` | Mã cây và hiện trạng | Quản lý cây trong kho, mã định danh, trạng thái, tình trạng và lịch sử |
| `/admin/health` | Hiện trạng sức khỏe cây | Route vận hành re-export workspace quản lý hiện trạng/chăm sóc |
| `/admin/reports` | Báo cáo thống kê | Xem báo cáo hoạt động, doanh thu, thuê/mua, kho và luồng hợp đồng |
| `/admin/notifications` | Thông báo | Xem thông báo hệ thống và công việc |
| `/account` | Hồ sơ cá nhân | Cập nhật tài khoản quản trị |

### Trang quản lý dữ liệu chung của admin

Các trang `/admin/[section]` tương ứng các section:

| Đường dẫn section | Dữ liệu quản lý |
|---|---|
| `/admin/products` | Sản phẩm, giá bán/thuê, mô tả, ảnh, danh mục, trạng thái và sản phẩm nổi bật |
| `/admin/categories` | Danh mục cây |
| `/admin/warehouses` | Kho/cửa hàng, địa chỉ và tọa độ GIS |
| `/admin/inventory` | Tồn kho, số lượng khả dụng, giữ chỗ, đang thuê và bảo dưỡng |
| `/admin/promotions` | Chương trình khuyến mãi |
| `/admin/promotion-rules` | Điều kiện áp dụng khuyến mãi |
| `/admin/services` | Chính sách/dịch vụ hậu mãi |
| `/admin/customers` | Tài khoản và thông tin khách hàng |
| `/admin/staff` | Tài khoản nhân viên hỗ trợ |
| `/admin/delivery-staff` | Tài khoản nhân viên giao nhận |
| `/admin/reports` | Báo cáo tổng hợp theo khoảng thời gian |

Mỗi section hỗ trợ tìm kiếm, xem danh sách phân trang, thêm mới, sửa và thao tác quản lý theo dữ liệu áp dụng.

### Mobile

- Dashboard vận hành.
- Bản đồ GIS.
- Đơn mua hàng và đơn thuê.
- Thanh toán và hoàn tiền.
- Giao nhận và lịch sử giao nhận.
- Hậu mãi, bảo hành, yêu cầu hỗ trợ, SLA và lịch hẹn.
- Lịch chăm sóc và hồ sơ từng cây.
- Quản lý sản phẩm, danh mục, kho/tồn kho.
- Quản lý khuyến mãi và điều kiện khuyến mãi.
- Quản lý dịch vụ/chính sách.
- Quản lý khách hàng, nhân viên và nhân viên giao nhận.
- Báo cáo hoạt động.
- Thông báo và tài khoản.

## 6. Chức năng bản đồ chung của web và mobile

### Lấy và lưu địa chỉ

- Khách hàng chọn địa chỉ bằng tìm kiếm, vị trí hiện tại hoặc bản điểm trên bản đồ.
- Tọa độ được lưu cùng địa chỉ trong cơ sở dữ liệu.
- Khi chọn địa chỉ mặc định hoặc địa chỉ của một đơn, admin lấy đúng ghim đã lưu.
- Admin không bắt buộc tìm lại địa chỉ khi đã chọn đơn khách hàng.
- Công việc giao nhận lấy địa chỉ chi tiết và tọa độ từ địa chỉ gắn với đơn.

### Theo dõi đơn hàng

Khách hàng có thể xem:

- Trạng thái đơn mua/đơn thuê.
- Tiến độ xử lý từ xác nhận đến chuẩn bị/giao hoặc thuê/trả.
- Ngày hẹn giao nhận.
- Trạng thái công việc: chờ nhận, đã nhận, đang thực hiện, hoàn tất hoặc thất bại.
- Vị trí công việc giao nhận trên bản đồ.
- Chú thích địa chỉ và tên công việc tương ứng.

### Chỉ đường

- Web và mobile không bắt buộc chuyển sang Google Maps.
- Hệ thống lấy vị trí hiện tại của nhân viên.
- Hệ thống tính tuyến đường bằng OSRM.
- Tuyến đường, khoảng cách và thời gian dự kiến được hiển thị trực tiếp trên bản đồ trong ứng dụng.

## 7. Ảnh sản phẩm

Hình ảnh sản phẩm được đọc theo trường `HinhAnh`; nếu dữ liệu cũ chưa có trường ảnh thì hệ thống đối chiếu tên sản phẩm với danh sách ảnh trong thư mục `frontend/public/images/products`.

Trên mobile:

- Catalog hiển thị ảnh trong thẻ sản phẩm.
- Chi tiết sản phẩm hiển thị ảnh chính.
- Giỏ hàng giữ `hinhAnh` của sản phẩm để hiển thị lại.
- Khi ảnh gốc lỗi, mobile dùng vùng fallback cùng biểu tượng cây thay vì để ô trống.

## 8. Ghi chú về vai trò

- Khách hàng: mua/thuê, thanh toán, địa chỉ, đơn hàng, thuê cây, bảo hành, hậu mãi, chăm sóc và theo dõi giao nhận.
- Nhân viên hỗ trợ: xử lý đơn, hậu mãi, bảo hành, chăm sóc, lịch hẹn, SLA và hồ sơ khách hàng.
- Nhân viên giao nhận: nhận công việc, xem địa chỉ đã lưu, chỉ đường nội bộ, cập nhật tình trạng và ảnh giao nhận.
- Quản trị viên: toàn quyền quản lý dữ liệu, đơn hàng, kho, nhân viên, thanh toán, GIS, báo cáo và phân công.
