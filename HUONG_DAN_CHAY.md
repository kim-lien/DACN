# Chạy NHAI's Green

Ứng dụng dùng Next.js/React/TypeScript, NestJS và PostgreSQL qua thư viện `pg`. pgAdmin 4 là công cụ quản lý database. Có bốn vai trò: khách hàng, nhân viên, giao nhận và quản trị viên.

## Máy đã có database

1. Mở `backend/.env`, điền PostgreSQL host, port, database, user, password và JWT secret. Có mẫu tại `backend/.env.example`.
2. Dừng backend trước khi nâng cấp cấu trúc. Sao lưu database rồi chạy trong `backend`:

```powershell
npm install
npm run db:migrate
npm run start:dev
```

3. Mở terminal khác, tại `frontend`:

```powershell
npm install
npm run dev
```

Mở **http://localhost:3000**. Backend chạy ở `http://localhost:3001/api`.

Backend dev xuất mã vào `.dev-dist` qua `tsconfig.dev.json`; build và kiểm thử dùng `dist`, nên chạy build không xóa mã backend dev đang dùng. Nếu đang chạy watcher phiên bản cũ, dừng và chạy lại `npm run start:dev` để áp dụng cấu hình này.

Migration đối chiếu tồn kho và tạo mã cây trong transaction; chạy lại không nhân đôi giữ chỗ. Không import file khởi tạo vào database đang có dữ liệu.

## Máy mới

Cài Node.js và PostgreSQL. Tại `backend`, chạy `npm install`, `npm run setup` để tạo `.env`, điền thông tin kết nối và mật khẩu PostgreSQL, sau đó `npm run db:init`. Chỉ chạy khởi tạo với database mới. Nếu muốn dữ liệu giao dịch minh họa, chạy thêm `npm run db:demo` trên database demo.

Tài khoản mẫu của database khởi tạo:

| Tên đăng nhập | Vai trò | Mật khẩu |
|---|---|---|
| `nhai1` | Quản trị viên | `Demo@123456` |
| `nhai2`, `nhai3` | Nhân viên | `Demo@123456` |
| `nhai4`, `nhai5`, `nhai6` | Khách hàng | `Demo@123456` |
| 'lin1', |Nhân viên giao hàng | `Demo@123456` |

Quản trị viên tạo tài khoản giao nhận tại **Nhân viên giao nhận → Thêm mới**. Đổi mật khẩu mẫu trước khi sử dụng ngoài môi trường demo. Đổi mật khẩu sẽ hủy các phiên đăng nhập cũ.

## Các phân hệ

- Mua/thuê cây: giỏ hàng, báo giá server, khuyến mãi, giữ chỗ, phân công, giao hàng, kiểm tra trả cây và quyết toán.
- Quản lý từng cây: mã cố định, lịch sử, ảnh, hiện trạng và bảo dưỡng. Cây thu hồi phải qua kiểm tra trước khi cho thuê lại.
- Giao nhận: nhiệm vụ được phân công, nhận việc, bắt đầu, giao thành công/thất bại, thu hồi, ảnh và lịch sử.
- Chăm sóc: lịch từng cây tại kho/địa điểm thuê, xác nhận phí, thực hiện, kết quả và cập nhật hiện trạng.
- Gia hạn: báo phí, khách xác nhận, quản trị duyệt, cập nhật thời hạn và khoản cần thanh toán.
- GIS: tọa độ, tìm địa chỉ, điểm giao/thu hồi/chăm sóc, vùng tìm kiếm, bán kính, chỉ đường và thống kê cây thuê theo khu vực.
- Tài khoản, địa chỉ, thông báo, dashboard theo vai trò, hậu mãi/bảo hành/SLA và báo cáo CSV.

Đường dẫn và quy tắc chi tiết: [TRIEN_KHAI_YEU_CAU.md](TRIEN_KHAI_YEU_CAU.md).

## Cấu hình bản đồ

Backend dùng `GEOCODER_URL`; frontend dùng `NEXT_PUBLIC_MAP_TILE_URL` và `NEXT_PUBLIC_MAP_ATTRIBUTION`. Các giá trị mặc định có trong file `.env.example`. Nếu đổi biến frontend, khởi động lại dev hoặc build lại.

Bản đồ dùng Leaflet và OpenStreetMap; tìm địa chỉ qua Photon khi nhấn nút, có giới hạn tốc độ/cache. Có thể nhập tọa độ khi nhà cung cấp không phản hồi. Chỉ đường mở dịch vụ bản đồ ngoài. Ảnh kiểm tra/giao nhận nhận PNG, JPEG, WebP tối đa 2 MB/ảnh, tối đa 10 ảnh mỗi hồ sơ.

## Kiểm tra

```powershell
# backend
npm run build
npm run lint
npm run test:postgres

# frontend
npm test
npm run lint
npm run build
```

Kiểm thử PostgreSQL dùng cụm database tạm riêng. Bộ hiện tại có 37 kiểm thử backend, đã chạy đạt cả khi Node dùng UTC; 3 kiểm thử phiên đăng nhập frontend đạt; frontend tạo 69 trang. Các màn hình đã được kiểm tra thao tác qua trình duyệt ở bốn vai trò và điện thoại. Từ ngày 20/11/2026, lint frontend đạt 0 lỗi và 0 cảnh báo; lint backend sạch. Chi tiết trong `CAC_THAY_DOI.md`.

Thanh toán/hoàn tiền cần xác nhận giao dịch thực tế; chưa kết nối ngân hàng tự động. Thông báo hiện nằm trong web, chưa gửi email/SMS. Dữ liệu SQL Server cũ chưa được tự chuyển sang PostgreSQL.

## Chạy Mobile trên Windows
Giữ Backend và Frontend đang chạy. Mở terminal tại mobile:
flutter doctor -v
flutter pub get
$key = Read-Host "Nhap API Key MapTiler"
flutter run -d windows --dart-define="MAPTILER_KEY=$key" --dart-define="WEB_URL=http://localhost:3000"
Lệnh trên đã được sử dụng trong quá trình chạy Flutter Windows. Không ghi key thật vào tài liệu. Nếu báo chưa cấu hình MAPTILER_KEY, dừng ứng dụng rồi chạy lại với biến đúng; nếu Invalid key, kiểm tra key và giới hạn nhà cung cấp. Nếu ảnh không tải, kiểm tra WEB_URL và đường dẫn ảnh thực tế.