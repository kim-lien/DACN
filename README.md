# NHAI's Green — Hệ thống kinh doanh và cho thuê cây cảnh ứng dụng GIS

**Đề tài:** Xây dựng hệ thống quản lý thương mại điện tử kinh doanh và cho thuê cây cảnh ứng dụng GIS  
**Sinh viên:** Nguyễn Thị Kim Liên — 1250080097 — 12_ĐH_CNPM1  
**Giảng viên hướng dẫn:** ThS. Trần Văn Định  
**Trường:** Đại học Tài nguyên và Môi trường TP. Hồ Chí Minh — Khoa Công nghệ thông tin.

## 1. Giới thiệu

NHAI's Green là mô hình cửa hàng cây cảnh hỗ trợ mua bán, cho thuê và quản lý các hoạt động sau bán hàng. Website và ứng dụng Flutter sử dụng chung Backend và cơ sở dữ liệu, kết hợp GIS để quản lý kho, địa chỉ khách hàng, nơi sử dụng cây thuê, giao nhận và chăm sóc. Đồ án chạy thử trong môi trường phát triển cục bộ, chưa phải hệ thống thương mại đã triển khai production.

## 2. Kiến trúc và công nghệ

```mermaid
flowchart LR
    W[Website Next.js] -->|REST API / JSON| B[NestJS Backend]
    M[Mobile Flutter] -->|REST API / JSON| B
    B --> D[(PostgreSQL + PostGIS)]
    B --> G[Dịch vụ tìm địa chỉ]
    W --> T[Bản đồ nền]
    M --> T
    M --> R[OSRM]
```

| Thành phần | Công nghệ và nhiệm vụ |
|---|---|
| Website | Next.js Pages Router, React, TypeScript; Leaflet hiển thị GIS |
| Mobile | Flutter, Dart, Flutter Map; MapTiler cung cấp tile bản đồ |
| Backend | NestJS, TypeScript, Express; Module, Controller, Service |
| Giao tiếp | REST API, HTTP, JSON |
| Xác thực | JWT, bcryptjs; kiểm tra tài khoản và phiên đăng nhập |
| Dữ liệu | PostgreSQL, PostGIS; truy vấn trực tiếp qua `pg` và lớp `Postgres.ts` |
| GIS | OpenStreetMap là nguồn dữ liệu địa lý; MapTiler là nhà cung cấp bản đồ nền Mobile; Nominatim là endpoint tìm địa chỉ được cấu hình hiện tại; OSRM tính tuyến đường |
| Công cụ | VS Code, pgAdmin 4, Git, Flutter SDK, npm |

Backend chạy cổng 3001 với tiền tố `/api`; Website chạy cổng 3000; PostgreSQL mặc định 5432. `main.ts` cấu hình CORS cho hai origin localhost/127.0.0.1 cổng 3000 và giới hạn nội dung JSON/urlencoded 3 MB. `AppModule.ts` liên kết 12 module chức năng cùng ConfigModule. `DatabaseModule.ts` cung cấp DatabaseConfig dùng chung. `Postgres.ts` dùng pool tối đa 10 kết nối, tham số hóa SQL và hỗ trợ transaction READ COMMITTED/SERIALIZABLE. TypeORM có khai báo trong package.json nhưng lớp kết nối đã đọc sử dụng pg trực tiếp; chưa xác minh toàn bộ service.

## 3. Vai trò và phạm vi chức năng

| Vai trò | Trách nhiệm |
|---|---|
| Khách truy cập (chưa đăng nhập) | Xem trang công khai, tìm sản phẩm, đăng ký/đăng nhập; không phải vai trò tài khoản riêng đã xác nhận |
| Khách hàng | Mua/thuê, giỏ hàng, địa chỉ, thanh toán, theo dõi đơn, gia hạn, trả cây, chăm sóc và hậu mãi |
| Nhân viên hỗ trợ | Xử lý đơn được giao, kiểm tra tồn kho, hồ sơ khách, yêu cầu hỗ trợ, bảo hành, lịch hẹn, chăm sóc và SLA |
| Nhân viên giao nhận | Nhận nhiệm vụ, xem địa chỉ và chỉ đường, giao/thu hồi, cập nhật kết quả và hình ảnh |
| Quản trị viên | Quản lý dữ liệu, phân công, thanh toán, tồn kho, mã cây, GIS, quyết toán và báo cáo |

Phân quyền không chỉ dựa vào ẩn menu. `JwtGuard.ts` xác minh Bearer token, kiểm tra tài khoản còn hoạt động, vai trò và phiên bản token trong PostgreSQL. Quyền đối với từng hồ sơ cần kiểm tra tại controller/service tương ứng.

## 4. Luồng nghiệp vụ chính

### 4.1. Chuẩn bị dữ liệu

Quản trị viên tạo danh mục, sản phẩm, kho và tồn kho; cấu hình giá mua/thuê, chính sách dịch vụ, khuyến mãi và tài khoản nhân viên. Mã sản phẩm đại diện loại cây; mã cây thực tế định danh từng cây được theo dõi trong kho và hợp đồng.

### 4.2. Mua cây cảnh

1. Khách chọn cây và số lượng, thêm giỏ, nhập/chọn địa chỉ giao nhận và phương thức thanh toán.
2. Backend báo giá, kiểm tra tồn và điều kiện khuyến mãi, kiểm tra lại báo giá khi đặt đơn; giữ chỗ trong giao dịch tạo đơn.
3. Quản trị viên phân công xử lý; nhân viên hỗ trợ kiểm tra và cập nhật đơn. Khoản thanh toán được ghi nhận và xác nhận theo phương thức thực tế.
4. Khi đơn đủ điều kiện giao, quản trị viên tạo nhiệm vụ giao hàng, chọn nhân viên và lịch giao; lấy địa chỉ/tọa độ đã lưu theo đơn.
5. Nhân viên giao nhận nhận việc, bắt đầu, xem đường đi, ghi kết quả và ảnh, hoàn tất hoặc báo thất bại. Khi giao mua thành công, tồn kho được cập nhật trừ cây bán.
6. Khách theo dõi tiến độ và có thể gửi yêu cầu hậu mãi/bảo hành theo quyền lợi.

```mermaid
flowchart TD
 A[Chọn cây mua] --> B[Giỏ hàng và checkout]
 B --> C[Kiểm tra giá và tồn / tạo đơn / giữ chỗ]
 C --> D[Xử lý đơn và thanh toán theo điều kiện]
 D --> E[Quản trị phân công giao nhận]
 E --> F[Nhận việc và giao cây]
 F --> G{Kết quả}
 G -->|Thành công| H[Cập nhật đơn và tồn kho]
 G -->|Thất bại| I[Ghi lý do / xem xét giao lại]
 H --> J[Theo dõi và hậu mãi]
```

### 4.3. Thuê cây cảnh

1. Khách chọn sản phẩm, số lượng, thời gian thuê và gói Cơ bản/Cao cấp; thêm giỏ, chọn địa chỉ và xem báo giá.
2. Backend tính tiền thuê, tiền cọc và phí gói (nếu áp dụng), kiểm tra khả dụng và giữ chỗ. Tài liệu thay đổi ghi mỗi dòng thuê tính phí Cao cấp một lần. Mức phí và tỷ lệ cọc cần đọc CheckoutPricing/ChinhSachDichVu trước khi nêu số cụ thể.
3. Tạo đơn thuê/hợp đồng, ghi nhận thanh toán, xử lý đơn và phân công giao cây.
4. Giao nhận ghi nhận từng cây thực tế, hiện trạng, ảnh và hoàn tất bàn giao; tồn kho chuyển số lượng tương ứng sang đang thuê.
5. Trong thời gian thuê, khách xem hợp đồng, lịch chăm sóc, yêu cầu hỗ trợ; có thể gia hạn hoặc đề nghị trả cây.
6. Khi trả, quản trị phân công thu hồi; nhân viên giao nhận ghi kết quả; nhân viên phụ trách nhận kho, kiểm tra hiện trạng và trách nhiệm từng cây. Nếu phát sinh bồi thường, khách xác nhận hoặc yêu cầu đối chiếu.
7. Quản trị lập quyết toán, tạo khoản còn thu hoặc hoàn tiền. Việc hoàn tiền cần xác nhận giao dịch thực tế; cây chỉ trở lại khả dụng sau kiểm tra đủ điều kiện.

```mermaid
flowchart TD
 A[Chọn cây / ngày / gói thuê] --> B[Báo giá / cọc / đặt thuê]
 B --> C[Xử lý đơn và thanh toán]
 C --> D[Phân công / bàn giao từng cây]
 D --> E[Đang thuê]
 E --> F[Chăm sóc / gia hạn nếu có]
 F --> E
 E --> G[Thu hồi]
 G --> H[Nhận kho / kiểm tra]
 H --> I[Thống nhất bồi thường nếu có]
 I --> J[Quyết toán / thu hoặc hoàn]
 H --> K[Kiểm tra đủ điều kiện sử dụng]
 K --> L[Tồn khả dụng]
```

### 4.4. Tồn kho và vòng đời cây

Giữ chỗ khi tạo đơn để tránh bán/cho thuê vượt khả dụng; hủy đơn chưa thu tiền giải phóng giữ chỗ và khoản thanh toán chờ. Giao mua trừ kho, giao thuê chuyển sang đang thuê. Cây thu hồi qua Chờ nhận kho và Chờ kiểm tra; cây bảo dưỡng không trở lại khả dụng chỉ vì lịch chăm sóc đã hoàn tất. Không chỉnh trực tiếp số giữ chỗ/đang thuê từ màn hình quản trị tồn kho. Các thay đổi quản trị cần có lý do và nhật ký theo tài liệu triển khai.

### 4.5. Chăm sóc, gia hạn và đổi địa điểm thuê

- Chăm sóc: tạo lịch theo mã cây và địa điểm sử dụng/kho, phân công, xác nhận phí với khách nếu phát sinh, thực hiện, ghi hiện trạng/kết quả/ảnh, đưa chi phí phù hợp vào quyết toán. Có kiểm tra lịch trùng và công việc đang thực hiện.
- Gia hạn: khách xem báo phí và xác nhận, quản trị duyệt, cập nhật ngày kết thúc, tạo khoản thuê bổ sung, hủy lịch thu hồi chưa nhận và thông báo nhân viên. Không gia hạn khi thu hồi đã bắt đầu.
- Chuyển địa điểm: quản trị tạo bản sao địa chỉ mới cho hợp đồng, cập nhật nhiệm vụ chờ và lịch chăm sóc chưa thực hiện, yêu cầu xác nhận lại lịch/phí. Không thay lịch sử đã hoàn thành; chặn nếu giao nhận đã nhận việc hoặc chăm sóc đang làm.

### 4.6. Hậu mãi, bảo hành và SLA

Khách tạo yêu cầu gắn với thông tin giao dịch và nội dung hỗ trợ. Quản trị phân công nhân viên; nhân viên kiểm tra hồ sơ/quyền lợi, cập nhật trạng thái, ghi nhận tương tác, ảnh và lịch hẹn; lập phiếu bảo hành khi đủ điều kiện. SLA theo dõi hạn phản hồi và hạn xử lý, giúp nhận biết yêu cầu quá hạn. Thông báo trong ứng dụng hỗ trợ theo dõi thay đổi. Không khẳng định đã tích hợp gửi Email/SMS ra ngoài.

### 4.7. Thanh toán, khuyến mãi và báo cáo

Backend kiểm tra giá, thời hạn, điều kiện số lượng/lượt sử dụng khuyến mãi; khách chọn ưu đãi tại thanh toán. Tiền cọc được quản lý riêng với doanh thu bán/thuê. Quyết toán tính khoản phải thu hoặc hoàn dựa trên chi phí và tiền đã ghi nhận; công thức chi tiết cần đối chiếu SQL/Service. Hoàn tiền không tự động chuyển ngân hàng. Báo cáo hỗ trợ lọc khoảng ngày, thống kê và xuất CSV theo tài liệu triển khai; dòng tiền ròng là thực thu trừ hoàn.

## 5. GIS — điểm khác biệt của đề tài

| Thành phần | Nhiệm vụ |
|---|---|
| PostGIS | Lưu và truy vấn đối tượng không gian, ví dụ Geometry(Point,4326) |
| Leaflet / Flutter Map | Hiển thị, tương tác, marker và tuyến đường |
| OpenStreetMap | Dữ liệu bản đồ địa lý |
| MapTiler | Cung cấp tile bản đồ nền Mobile |
| Nominatim | Tìm địa chỉ thành tọa độ theo cấu hình hiện tại |
| OSRM | Tính tuyến đường, khoảng cách, thời gian ước tính |
| Geolocator | Lấy vị trí thiết bị Flutter khi được cấp quyền |

Luồng địa chỉ: khách tìm địa chỉ hoặc chọn ghim → kiểm tra tọa độ → lưu địa chỉ → tạo bản sao địa chỉ đơn → quản trị lấy địa chỉ theo đơn khi phân công → giao nhận sử dụng điểm đến đó. Sửa sổ địa chỉ không tự đổi địa chỉ đơn đã đặt. Bản đồ tổng hợp lọc điểm theo quyền và nghiệp vụ. Sau thu hồi không tiếp tục tính cây đang ở địa chỉ khách.

Chỉ đường Mobile (`work.dart`, hàm `directions`): kiểm tra tọa độ đích và quyền vị trí, lấy vị trí hiện tại bằng Geolocator, gọi OSRM trực tiếp, đọc GeoJSON, chuyển cặp kinh/vĩ độ sang LatLng, hiển thị polyline, marker và khoảng cách/thời gian. Bản sửa đã thay CARTO bằng `mobileMapTileLayer()` và `mobileMapAttribution()`; chưa có kết quả chạy lại hộp thoại sau sửa. Bản đồ tổng hợp Mobile đã hiển thị nền MapTiler và marker ở cả bốn vai trò trên Windows.

**Lưu ý:** Bản GeoService đã gửi trước đó vẫn đọc cấu trúc Photon GeoJSON, trong khi cấu hình hiện tại trỏ Nominatim. Cần kiểm tra bản GeoService mới nhất để xác nhận nhánh xử lý phản hồi Nominatim. Ảnh Web cho thấy đã có kết quả tìm địa chỉ, nhưng một số truy vấn chỉ trả đường/phường/thành phố; không khẳng định định vị chính xác số nhà. Không coi vị trí ghim giao nhận là GPS trực tiếp liên tục nếu chưa kiểm tra API tracking và luồng chia sẻ vị trí.

## 6. Cấu trúc mã nguồn

```text
DOANCN/
  backend/
    migrations/      001-business-completion.sql, 002-full-workflows.sql
    scripts/         setup, init-db, migrate, pg-config
    src/
      config/        DatabaseConfig.ts, Postgres.ts
      controllers/   Auth, Plant, Order, Checkout, Rental, Payment, Operations...
      guards/        JwtGuard.ts
      filters/       DatabaseErrorFilter.ts
      modules/       AppModule.ts, DatabaseModule.ts, các module nghiệp vụ
      services/      GeoService, Inventory, DeliveryService, CareService...
      main.ts
    test/            Kiểm thử Backend
  frontend/
    src/api/client.ts
    src/components/  auth, gis, layout, operations và component dùng chung
    src/lib/         cart, useCheckoutQuote, useBrowserState...
    src/pages/       admin, customer, delivery, staff, products, trang công khai
    src/styles/
    public/
  mobile/
    lib/main.dart
    lib/src/         api, auth_api, app, commerce, geo, map_tiles, work,
                     support, account, admin, workspace...
    android/         Cấu hình Android
    windows/         Cấu hình Windows
    pubspec.yaml
  QuanLyCayCanh.postgresql.sql
  QuanLyCayCanh.postgresql.demo.sql
  docker-compose.yml
```

Luồng kỹ thuật chung: Page/Widget → API client → HTTP → Guard (nếu được áp dụng) → Controller → Service → truy vấn PostgreSQL → JSON → cập nhật giao diện. `DatabaseErrorFilter.ts` chuyển lỗi trùng/xung đột thành 409, lỗi dữ liệu thành 400, lỗi chưa phân loại thành 500. Tên endpoint và hàm cho mỗi nghiệp vụ sẽ được bổ sung sau khi đối chiếu controller/service tương ứng.

## 7. Chạy và kiểm thử

Xem [HUONG_DAN_CHAY.md](HUONG_DAN_CHAY.md) và [HUONG_DAN_POSTGRESQL.md](HUONG_DAN_POSTGRESQL.md). Không import SQL khởi tạo lên database đang dùng. Không lưu mật khẩu, JWT secret hoặc API key thật vào Git/README.

Tài liệu kiểm chứng 19–20/11/2026 ghi 37 kiểm thử PostgreSQL/API đạt, build Web/Backend đạt, frontend 69 trang và lint sạch. Báo cáo PDF mục 3.4.1 ghi 16 trường hợp kiểm thử chức năng đạt, gồm GIS Mobile. Đây là hai tập kiểm thử khác nhau, không cộng thành một con số và chưa chạy lại trong lần biên tập README.

## 8. Hạn chế và trạng thái hiện tại

- Đã chạy Web/Backend và Flutter Windows trong môi trường phát triển. Android thật chưa kết nối thành công với Flutter/ADB, chưa xác nhận chạy ứng dụng trên điện thoại.
- Tìm địa chỉ phụ thuộc dữ liệu nhà cung cấp, có thể không chính xác số nhà; bản đồ/OSRM phụ thuộc kết nối mạng.
- Thanh toán và hoàn tiền cần đối soát thực tế; chưa xác nhận tích hợp ngân hàng tự động hoặc gửi Email/SMS.
- Số bảng: hướng dẫn cũ ghi 26 bảng ban đầu, nhật ký migration ghi 36 vào 19/11, PDF liệt kê 17 bảng chi tiết + 20 phụ trợ. Cần chạy truy vấn kiểm kê và đọc SQL/migrations để xác nhận số bảng hiện tại.
- Chưa kiểm thử tải lớn, bảo mật chuyên sâu hoặc triển khai production.

## 9. Tài liệu liên quan

- [Danh sách trang và chức năng](README_CAC_TRANG_HE_THONG.md)
- [Hướng dẫn chạy](HUONG_DAN_CHAY.md)
- [PostgreSQL và PostGIS](HUONG_DAN_POSTGRESQL.md)
- [Yêu cầu và kiểm chứng](TRIEN_KHAI_YEU_CAU.md)
- [Lịch sử thay đổi](CAC_THAY_DOI.md)
- [Kịch bản học và bảo vệ](KICH_BAN_BAO_VE.md)

Căn cứ biên tập 09/12/2026: báo cáo PDF 125 trang (mục 2.2, 2.4, 3.1–3.4), các README đã cung cấp, ảnh cấu trúc thư mục và chạy thử, mã khởi tạo Backend, GeoService phiên bản đã gửi, work.dart đã chỉnh. Các luồng nghiệp vụ ngoài phần mã đã đọc dựa trên tài liệu dự án, chưa phải kết luận kiểm toán toàn bộ mã nguồn.
