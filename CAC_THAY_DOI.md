# Các phần đã sửa

- Rà tiếp đặt hàng/thanh toán: dữ liệu giao nhận, ghi chú, mã đối soát và dòng giỏ hàng sai kiểu được trả HTTP 400 trước khi ghi dữ liệu. Giới hạn độ dài theo bảng địa chỉ; ngày bắt đầu thuê dùng giờ Việt Nam; chọn chính sách phí Cao cấp theo cùng thứ tự với báo giá. Kiểm thử mới xác nhận đầu vào lỗi không tạo đơn hoặc xác nhận thanh toán.
- Làm mới dữ liệu giữ nguyên biểu mẫu đang nhập và thông báo lưu, kể cả khi tải lại thất bại. Phản hồi 401 của phiên cũ không đăng xuất phiên mới; request đã hủy không làm mất phiên. Điểm đang chọn trên GIS cập nhật theo tọa độ mới.
- Sổ địa chỉ kiểm tra kiểu dữ liệu, quyền sở hữu và khóa giao dịch; xóa địa chỉ mặc định tự chọn địa chỉ còn lại. Không được đưa cây về tồn khả dụng khi vẫn đang chăm sóc.
- Chuyển địa điểm thuê tạo bản sao địa chỉ mới, cập nhật giao nhận đang chờ và lịch chăm sóc chưa thực hiện, yêu cầu khách xác nhận lại lịch/phí. Giữ địa điểm của lịch đã hoàn tất; chặn chuyển khi giao nhận đã nhận việc hoặc chăm sóc đang làm. Hồ sơ chăm sóc hiển thị địa điểm và bản đồ thực hiện.
- Tồn kho đã phát sinh mã cây hoặc phân bổ không được đổi sản phẩm/kho trực tiếp để bảo toàn hồ sơ cây.
- Tồn kho: giữ chỗ trong cùng giao dịch đặt đơn; trừ kho khi giao hàng mua, tăng cây đang thuê khi bàn giao. Cây thu hồi phải được nhận kho và kiểm tra trước khi trả về tồn khả dụng. Hủy đơn chưa thu tiền giải phóng giữ chỗ và vô hiệu hóa khoản thanh toán chờ. Khóa dòng ngăn bán vượt tồn khi đặt đồng thời.
- Thanh toán: báo giá từ backend bao gồm tiền mua, tiền thuê, cọc và phí gói Cao cấp. Mỗi dòng thuê tính phí gói một lần. Backend kiểm tra lại dấu xác nhận báo giá trước khi đặt.
- Trả cây: nhân viên phụ trách ghi nhận hiện trạng, nguyên nhân, trách nhiệm và đề nghị bồi thường từng cây. Khách hàng tự đồng ý hoặc yêu cầu đối chiếu; chưa thống nhất thì chưa được hoàn tất trả cây.
- Quyết toán: quản trị viên lập sau khi trả cây; hệ thống tạo một khoản còn thu/hoàn. Trang thanh toán xác nhận đã hoàn tiền thực tế, có mã đối soát. Không tích hợp chuyển tiền ngân hàng tự động.
- Quản trị: có API và biểu mẫu sản phẩm, danh mục, kho, tồn kho, chương trình khuyến mãi, chính sách dịch vụ, khách hàng, nhân viên; báo cáo thu chi, tồn thấp và yêu cầu. Tồn kho bắt buộc ghi lý do điều chỉnh; số giữ chỗ/đang thuê không sửa trực tiếp. Thay đổi có nhật ký trong bảng `NhatKyQuanTri`.
- Nhân viên: danh sách tồn kho và khách hàng được phân công có dữ liệu thật, chỉ xem.
- Phiên đăng nhập: tự quay về đăng nhập khi hết hạn, giữ đường dẫn quay lại; tài khoản bị khóa không dùng tiếp token cũ.
- Giao diện quản lý: đã khôi phục header, footer, menu và bố cục cũ theo phản hồi của bạn; bỏ việc ép khung quản trị mới cho toàn bộ trang trong `_app.tsx`. Các trang quản lý mới dùng lại `ManagementLayout` sẵn có. Giữ sửa cảnh báo SLA nhận cờ 0/1 của PostgreSQL.
- Cập nhật 20/11/2026: sửa toàn bộ 28 lỗi lint frontend và các cảnh báo còn lại. Phiên đăng nhập, giỏ hàng và dữ liệu checkout được đọc qua subscription có snapshot ổn định; giỏ cập nhật khi thay đổi dữ liệu. Tách tải ban đầu khỏi thao tác làm mới, hủy request khi rời trang, theo dõi đúng hồ sơ đang tải và hiển thị lỗi với mã không hợp lệ. Lịch hẹn tự cập nhật điều kiện thời gian; đổi sản phẩm/nhóm hậu mãi xóa lựa chọn dịch vụ cũ. Ảnh dùng thành phần Next.js, giữ khung và cách hiển thị hiện tại.
- Rà soát nghiệp vụ 20/11: lịch chăm sóc, hậu mãi và giao nhận dùng chung kiểm tra trùng lịch và khóa nhân viên trong transaction. Không bắt đầu việc mới khi nhân viên hoặc cây đang có công việc chưa kết thúc. Thu hồi phải chờ chăm sóc đang làm kết thúc; các lịch chưa thực hiện được tự hủy khi cây về kho. Chăm sóc cây trong kho chuyển sang bảo dưỡng và chỉ trở lại khả dụng sau kiểm tra riêng.
- Phân quyền: danh sách và API phân công xử lý hậu mãi/đơn thuê chỉ nhận nhân viên hỗ trợ đang hoạt động, không nhận giao nhận. Phân công chăm sóc kho cũ không cấp quyền sửa cây trong hợp đồng thuê mới. GIS dẫn nhân viên chăm sóc đến đúng hồ sơ được giao; khách thấy hiện trạng mới trong hợp đồng hiện tại và chỉ thấy dữ liệu bàn giao/thu hồi của chính hợp đồng cũ.
- Dashboard tính tổng trực tiếp từ toàn bộ dữ liệu, không giới hạn ở 500 dòng lịch sử; công việc sắp tới không bị lịch hoàn tất che mất. Lịch hậu mãi có nhắc nhân viên, khách và cảnh báo quá hạn; nhắc thu hồi bỏ qua đơn đã thu hồi xong.
- Ngày giờ: kiểm tra ngày có thật, chuẩn hóa giờ Việt Nam khi ghi cả truy vấn native và truy vấn có tham số. Đã chạy bộ kiểm thử với Node dùng `TZ=UTC`. Lỗi trùng/tham chiếu/định dạng được trả về HTTP 400 hoặc 409 với thông báo an toàn.
- Chạy dev: `start:dev` và `start:debug` dùng `tsconfig.dev.json`, xuất vào `.dev-dist`; build/kiểm thử vẫn dùng `dist`. Đã kiểm tra 19 lượt gọi API liên tục trong lúc build, tất cả thành công và đầu ra dev không bị thay đổi. Khắc phục backend dev dừng vì thư mục build bị xóa khi chạy kiểm thử song song.
- Next.js nâng từ 16.4.3 lên 16.4.6. Bản vá liên quan: https://github.com/advisories/GHSA-vc7v-qv4w-wrv8. Audit phần thư viện chạy thực tế không còn báo lỗ hổng tại thời điểm kiểm tra; bộ công cụ phát triển vẫn còn cảnh báo phụ thuộc `picomatch`, không ép hạ phiên bản Next.js.

## Chạy với database đã có

Từ thư mục `backend`, điền đúng kết nối PostgreSQL trong `.env`, dừng backend cũ rồi chạy:

```powershell
npm install
npm run db:migrate
npm run start:dev
```

Từ thư mục `frontend`:

```powershell
npm install
npm run dev
```

Lệnh migration cập nhật cấu trúc và đối chiếu phân bổ tồn kho cũ trong một transaction; chạy lại không giữ chỗ trùng. Nếu số cây đang thuê không khớp tồn kho, migration rollback để đối soát số liệu trước. Không import lại file khởi tạo bảng vào database đang có dữ liệu. Các kiểm thử dùng database tạm riêng. Ngày 19/11/2026, database local `quanlycaycanh` đã được sao lưu và nâng cấp thành công lên 36 bảng; chạy lại migration thành công.

## Kiểm chứng

- Backend: `npm run build`, `npm run lint`, `npm run test:postgres`.
- Frontend: `npm run build`; kiểm tra trình duyệt các trang quản trị, tạo danh mục, hồ sơ thuê, menu điện thoại, phân quyền và hết phiên.
- Các kiểm thử giao dịch bao gồm đặt đồng thời chỉ còn một cây, giải phóng giữ chỗ, phí Cao cấp, từ chối/đồng ý bồi thường, trả kho và hoàn cọc không tạo trùng.
- Build backend/frontend và **37 kiểm thử PostgreSQL** đã qua; bộ kiểm thử cũng qua khi Node dùng UTC. Ngày 20/11/2026, `npm run lint` toàn frontend đạt **0 lỗi, 0 cảnh báo**; lint backend sạch; build frontend tạo đủ 69 trang. Không tắt quy tắc lint để che lỗi. Kiểm tra trình duyệt toàn bộ vai trò, đặt thuê gói Cao cấp, giao nhận/chăm sóc hoàn tất, GIS và CSV đã qua; kiểm tra thêm mã URL không hợp lệ, giỏ hàng cập nhật trực tiếp, giỏ rỗng ở checkout, tải sản phẩm thất bại, đổi nhóm dịch vụ và đồng hồ lịch hẹn.

Đợt mở rộng đã bổ sung điều kiện khuyến mãi, chọn chương trình ở thanh toán và áp dụng vào báo giá/đặt hàng, có kiểm tra hạn mức và hoàn lượt khi hủy đơn chưa thu tiền. Danh sách đầy đủ, đường dẫn các phân hệ và kết quả kiểm tra nằm trong [TRIEN_KHAI_YEU_CAU.md](TRIEN_KHAI_YEU_CAU.md).
