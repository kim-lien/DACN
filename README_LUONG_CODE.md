# Giải thích mã nguồn và luồng nghiệp vụ NHAI's Green

Tài liệu này là bản đồ đọc mã nguồn: giải thích thành phần nào chạy trước, dữ liệu đi qua những lớp nào, và file/đoạn code nào chịu trách nhiệm. Số dòng trong liên kết là số dòng hiện tại của mã nguồn; nếu file thay đổi, số dòng có thể dịch chuyển.

> Phạm vi: mã ứng dụng do dự án viết trong `backend/src`, `frontend/src`, `mobile/lib`, cấu hình khởi chạy và các SQL khởi tạo/chuyển đổi dữ liệu. Ảnh, thư viện cài đặt, mã Flutter sinh tự động trong các thư mục nền tảng và mã trong `node_modules` không phải luồng nghiệp vụ của ứng dụng.

## 1. Sơ đồ tổng quát

```mermaid
flowchart LR
  W[Website Next.js] -->|HTTP/JSON, REST| API[NestJS API :3001/api]
  M[Flutter app] -->|HTTP/JSON, REST| API
  API --> DB[(PostgreSQL)]
  W --> MAP[Bản đồ / dịch vụ địa chỉ]
  M --> MAP
```

- Website được khởi tạo trong [`frontend/src/pages/_app.tsx`](frontend/src/pages/_app.tsx#L7); các file trong `frontend/src/pages` tự tạo URL theo Pages Router.
- Mobile bắt đầu tại [`mobile/lib/main.dart`](mobile/lib/main.dart#L4), dựng `GreenApp` trong [`mobile/lib/src/app.dart`](mobile/lib/src/app.dart#L9).
- Backend bắt đầu tại [`backend/src/main.ts`](backend/src/main.ts#L5), gắn prefix `/api`, CORS, giới hạn body và lắng nghe cổng `3001`.
- [`backend/src/modules/AppModule.ts`](backend/src/modules/AppModule.ts#L17) ghép các module chức năng; các controller nhận HTTP request, gọi service và trả kết quả.
- Dữ liệu bền vững nằm trong PostgreSQL. Kết nối chung ở [`backend/src/config/DatabaseConfig.ts`](backend/src/config/DatabaseConfig.ts#L6), lớp tương thích truy vấn/transaction ở [`backend/src/config/Postgres.ts`](backend/src/config/Postgres.ts#L1).

## 2. Luồng đăng ký, đăng nhập và xác thực

### Đăng ký/đăng nhập trên website

1. Người dùng nhập thông tin tại [`frontend/src/pages/register.tsx`](frontend/src/pages/register.tsx#L10) hoặc [`frontend/src/pages/login.tsx`](frontend/src/pages/login.tsx#L15).
2. Các trang gọi API chung [`frontend/src/api/client.ts`](frontend/src/api/client.ts#L67), lần lượt là `POST /auth/register` và `POST /auth/login`.
3. [`backend/src/controllers/AuthController.ts`](backend/src/controllers/AuthController.ts#L4) nhận body và chuyển tiếp vào `AuthService`.
4. [`backend/src/services/AuthService.ts`](backend/src/services/AuthService.ts#L21) xác thực/kiểm tra dữ liệu, đọc hoặc tạo tài khoản. Mật khẩu lưu dưới dạng bcrypt hash; đăng ký tạo tài khoản vai trò Khách hàng.
5. Đăng nhập thành công trả JWT và thông tin người dùng. Website lưu token và user trong `sessionStorage`, rồi chuyển người dùng đến khu vực phù hợp theo vai trò.
6. Các request tiếp theo gắn `Authorization: Bearer ...` tại API client. [`backend/src/guards/JwtGuard.ts`](backend/src/guards/JwtGuard.ts#L19) kiểm tra chữ ký JWT, tài khoản đang hoạt động, vai trò và phiên bản token trong DB.

### Đăng nhập trên Flutter

- [`mobile/lib/src/auth_screen.dart`](mobile/lib/src/auth_screen.dart#L7) là giao diện đăng nhập/đăng ký; [`mobile/lib/src/auth_api.dart`](mobile/lib/src/auth_api.dart#L28) gọi đúng các endpoint xác thực của backend.
- `SessionStore` trong cùng file lưu phiên bằng `flutter_secure_storage`; khi khởi động, [`mobile/lib/src/app.dart`](mobile/lib/src/app.dart#L42) đọc lại và xóa phiên đã hết hạn/hỏng.
- Sau đăng nhập, `GreenApp` tạo `RestApi` có token; [`mobile/lib/src/api.dart`](mobile/lib/src/api.dart#L25) thêm Bearer token cho request nghiệp vụ. HTTP 401 gọi callback đăng xuất để xóa phiên.

## 3. Luồng xem sản phẩm, báo giá và đặt mua/thuê

### Website

1. Danh mục sản phẩm lấy `/plants` và `/categories` trong [`frontend/src/pages/products/index.tsx`](frontend/src/pages/products/index.tsx#L30); lọc/tìm/sắp xếp ở phía giao diện. Thẻ sản phẩm và điều kiện mua/thuê ở [`frontend/src/components/ProductCard.tsx`](frontend/src/components/ProductCard.tsx#L6). Trang chi tiết là [`frontend/src/pages/products/[id].tsx`](frontend/src/pages/products/[id].tsx).
2. Giỏ hàng và phép tính hiển thị cục bộ dùng [`frontend/src/lib/cart.ts`](frontend/src/lib/cart.ts#L2); trạng thái trình duyệt/phiên/giỏ được nối qua [`frontend/src/lib/useBrowserState.ts`](frontend/src/lib/useBrowserState.ts#L24).
3. Trang [`frontend/src/pages/customer/checkout.tsx`](frontend/src/pages/customer/checkout.tsx#L57) tải địa chỉ đã lưu, cho nhập/chọn vị trí bản đồ và chọn khuyến mãi. `useCheckoutQuote` tại [`frontend/src/lib/useCheckoutQuote.ts`](frontend/src/lib/useCheckoutQuote.ts#L13) gửi `POST /checkout/quote`; báo giá hiển thị lấy từ server, không chỉ dựa vào phép tính ước lượng trên trình duyệt.
4. Nút tiếp tục ở `handleContinue` kiểm tra địa chỉ/vị trí và giỏ, lưu dữ liệu checkout tạm vào sessionStorage rồi mở trang [`frontend/src/pages/customer/payment.tsx`](frontend/src/pages/customer/payment.tsx#L51).
5. Trang thanh toán kiểm tra phiên, giỏ và báo giá lại; `handlePlaceOrder` gửi `POST /checkout/place-order`, gồm `quoteHash`, địa chỉ, lựa chọn khuyến mãi, dòng mua/thuê và phương thức thanh toán. Khi thành công, người dùng được chuyển tới trang xác nhận/đơn hàng.

### Flutter

- Menu theo vai trò được lắp tại [`mobile/lib/src/workspace.dart`](mobile/lib/src/workspace.dart#L27); phần khách hàng có danh mục, giỏ, địa chỉ, thanh toán, đơn mua và đơn thuê.
- Catalog/giỏ/checkout cùng nằm trong [`mobile/lib/src/commerce.dart`](mobile/lib/src/commerce.dart#L12). Checkout lấy địa chỉ và khuyến mãi, gọi `/checkout/quote`, hiển thị tổng tiền, rồi xác nhận bằng `/checkout/place-order` với `quoteHash` (khoảng dòng 482–739).
- Các widget dùng chung như trang tải dữ liệu, biểu mẫu và xử lý thao tác nằm tại [`mobile/lib/src/ui.dart`](mobile/lib/src/ui.dart#L404).

### Backend: nơi kiểm tra và ghi nhận giao dịch

- Controller [`backend/src/controllers/CheckoutController.ts`](backend/src/controllers/CheckoutController.ts#L16) cung cấp `POST /checkout/quote`, `POST /checkout/place-order`, `GET /checkout/my-orders`; cả ba cần đăng nhập.
- [`backend/src/services/CheckoutService.ts`](backend/src/services/CheckoutService.ts#L53) chỉ cho khách hàng báo giá/đặt hàng. `placeOrder` xác thực dữ liệu, ngày thuê, vai trò, địa chỉ thuộc tài khoản, loại sản phẩm và số lượng; mở transaction `SERIALIZABLE`, báo giá lại và so `quoteHash` để chặn giá đã đổi.
- [`backend/src/services/CheckoutPricing.ts`](backend/src/services/CheckoutPricing.ts#L17) tính tiền mua, tiền thuê theo ngày, cọc, phí gói, chiết khấu và tạo hash cho báo giá. Luật khuyến mãi được hỗ trợ bởi [`backend/src/services/PromotionPricing.ts`](backend/src/services/PromotionPricing.ts#L21).
- Trong transaction, CheckoutService tạo đơn mua và/hoặc đơn thuê, chi tiết đơn, khoản thanh toán chờ và giữ tồn kho; nếu có lỗi thì rollback, nếu hoàn tất mới commit. Vì vậy một giỏ có thể sinh đơn mua và đơn thuê riêng.

## 4. Luồng trạng thái đơn mua và kho

1. Khi đặt đơn, [`backend/src/services/Inventory.ts`](backend/src/services/Inventory.ts#L6) phân bổ kho và tăng số lượng giữ chỗ; các dòng phân bổ được ghi để có thể giải phóng/xuất đúng kho.
2. Nhân viên/quản trị cập nhật trạng thái qua [`backend/src/controllers/OrderController.ts`](backend/src/controllers/OrderController.ts#L14) và [`backend/src/services/OrderService.ts`](backend/src/services/OrderService.ts#L12). `advancePurchase` trong [`backend/src/services/OrderWorkflows.ts`](backend/src/services/OrderWorkflows.ts#L12) kiểm tra quyền, đơn được phân công và thứ tự chuyển trạng thái.
3. Khi giao mua hoàn tất, backend yêu cầu thanh toán đã được xác nhận rồi mới gọi `moveOrderStock(..., 'dispatch')`: giữ chỗ giảm và tồn thực tế giảm. Nếu hủy hợp lệ khi chưa thu tiền, giữ chỗ được giải phóng; đơn đã thu tiền phải đối soát hoàn tiền trước.
4. `moveOrderStock` trong `Inventory.ts` dùng cùng bản ghi phân bổ để xử lý xuất/hủy/hoàn, đồng bộ hồ sơ từng cây qua [`backend/src/services/AssetInventory.ts`](backend/src/services/AssetInventory.ts#L5).

```mermaid
flowchart LR
  A[Quote] --> B[Đặt đơn trong transaction]
  B --> C[Giữ chỗ kho + tạo payment chờ]
  C --> D[Xác nhận / chuẩn bị]
  D --> E[Giao nhận]
  E --> F{Đã xác nhận đủ tiền?}
  F -->|Có| G[Đã giao: trừ tồn]
  F -->|Không| E
  C -->|Hủy chưa thu tiền| H[Giải phóng giữ chỗ]
```

## 5. Luồng thuê, giao nhận, trả cây và quyết toán

1. Báo giá thuê ở Checkout tính số ngày, phí gói và tiền cọc. Gói Cao cấp yêu cầu tối thiểu 15 ngày; thời hạn thuê tối đa 365 ngày được kiểm tra ở Checkout.
2. Đơn thuê chuyển qua trạng thái trong `advanceRental` tại [`backend/src/services/OrderWorkflows.ts`](backend/src/services/OrderWorkflows.ts#L152). Bàn giao sang `Đang thuê` chỉ được phép khi tiền cọc và các khoản cần thu đã được xác nhận; lúc đó tồn kho chuyển sang đang thuê.
3. Khi bắt đầu thu hồi, trạng thái là `Chờ trả cây`. Không cho hoàn tất trả khi còn lịch chăm sóc đang làm, cây chưa kiểm tra hoặc bồi thường chưa được khách xác nhận/đối chiếu.
4. Kiểm tra từng dòng cây, ghi trách nhiệm/bồi thường và xác nhận của khách nằm trong [`backend/src/services/RentalSettlementService.ts`](backend/src/services/RentalSettlementService.ts#L70). Khi nhận trả, cây được chuyển qua trạng thái cần bảo dưỡng/kiểm tra, không tự động trở lại hàng khả dụng.
5. Chỉ quản trị viên lập quyết toán sau khi trạng thái là `Đã trả`; quyết toán gọi thủ tục DB `spQuyetToanThue` và tạo giao dịch cần thu/hoàn nếu có. Xác nhận tiền thực tế được xử lý riêng qua [`backend/src/services/PaymentService.ts`](backend/src/services/PaymentService.ts#L24).
6. Phân công nhân viên, xem/cập nhật hợp đồng, gia hạn và đổi địa điểm được quản lý qua `RentalController` và các service `ExtensionService`, `RentalLocations`, `RentalCare`.

Các điểm vào chính: [`backend/src/controllers/RentalController.ts`](backend/src/controllers/RentalController.ts#L29), [`backend/src/controllers/OperationsController.ts`](backend/src/controllers/OperationsController.ts#L26), [`backend/src/services/ExtensionService.ts`](backend/src/services/ExtensionService.ts#L22), [`backend/src/services/RentalLocations.ts`](backend/src/services/RentalLocations.ts#L12).

## 6. Giao nhận, chăm sóc, bản đồ và GIS

- Controller nghiệp vụ tập trung tại [`backend/src/controllers/OperationsController.ts`](backend/src/controllers/OperationsController.ts#L26): dashboard, hồ sơ cây, nhiệm vụ giao nhận, tracking, ảnh, chăm sóc, gia hạn, đơn, bản đồ, thông báo và báo cáo.
- `DeliveryService` tạo/cập nhật nhiệm vụ và kết quả giao; `DeliveryTrackingService` lưu vị trí; `CareService` tạo lịch, xác nhận chi phí và cập nhật kết quả. Các thao tác này được giới hạn quyền trong service, ngoài lớp guard JWT.
- `GeoService` cung cấp dữ liệu điểm bản đồ, tìm địa chỉ và cập nhật tọa độ. Website dùng [`frontend/src/components/gis/LocationPicker.tsx`](frontend/src/components/gis/LocationPicker.tsx) và `MapView.tsx`; mobile dùng [`mobile/lib/src/geo.dart`](mobile/lib/src/geo.dart#L9) cùng lớp tile ở `mobile/lib/src/map_tiles.dart`.
- Các màn hình vận hành website dùng các panel trong `frontend/src/components/operations` và trang động `frontend/src/pages/admin/[section].tsx`, `frontend/src/pages/staff/[section].tsx`; mobile chuyển thông báo có liên kết đến màn phù hợp bằng hàm `follow` trong `workspace.dart`.

## 7. Hỗ trợ, bảo hành, hậu mãi, lịch hẹn và SLA

1. Khách tạo yêu cầu hỗ trợ/hậu mãi từ website hoặc mobile. Website dùng `frontend/src/pages/customer/after-sales.tsx`, `support-detail.tsx`; mobile dùng [`mobile/lib/src/support.dart`](mobile/lib/src/support.dart#L9).
2. HTTP endpoint nằm tại [`backend/src/controllers/SupportController.ts`](backend/src/controllers/SupportController.ts#L20): danh sách/chi tiết ticket, tạo yêu cầu, phân công, cập nhật trạng thái, tin nhắn, ảnh, bảo hành, lịch hẹn và hoàn tất hậu mãi.
3. Luật kiểm tra quyền, điều kiện giao dịch, nội dung, phân công và lịch hẹn được xử lý trong [`backend/src/services/SupportService.ts`](backend/src/services/SupportService.ts#L57). Các điểm quan trọng gồm tạo yêu cầu (khoảng dòng 555), phân công (654), trạng thái (694), tạo/xử lý bảo hành (869, 934), lịch hẹn (1370), kết thúc hậu mãi (1642) và SLA (1753).
4. Giao diện quản trị/nhân viên dùng `SupportWorkspace`, `SupportDetails`, `WarrantyPanel`, `TicketImages`, `SupportSLA` trong `frontend/src/components`; trang tương ứng nằm dưới `frontend/src/pages/admin` và `frontend/src/pages/staff`.
5. Thông báo được lưu và đọc qua `/operations/notifications`; chúng giúp mở ticket/đơn/lịch liên quan, không đồng nghĩa hệ thống tự gửi Email/SMS.

## 8. Bản đồ file theo từng ứng dụng

### Backend (`backend/src`)

| Nhóm file | Trách nhiệm |
|---|---|
| [`backend/src/main.ts`](backend/src/main.ts), [`backend/src/modules/AppModule.ts`](backend/src/modules/AppModule.ts) | Khởi tạo NestJS, cấu hình HTTP và đăng ký module. |
| [`backend/src/modules/`](backend/src/modules/) | Gom controller/service theo miền: `Auth`, `Database`, `Plant`, `Category`, `Checkout`, `Address`, `Order`, `Rental`, `Payment`, `Support`, `Stock`, `Operations`. |
| [`backend/src/config/DatabaseConfig.ts`](backend/src/config/DatabaseConfig.ts), [`backend/src/config/Postgres.ts`](backend/src/config/Postgres.ts) | Đọc cấu hình DB, tạo pool, bind tham số SQL và quản lý transaction. |
| [`backend/src/guards/JwtGuard.ts`](backend/src/guards/JwtGuard.ts), [`backend/src/filters/DatabaseErrorFilter.ts`](backend/src/filters/DatabaseErrorFilter.ts) | Kiểm tra phiên/quyền và chuẩn hóa lỗi database cho HTTP. |
| [`backend/src/controllers/AuthController.ts`](backend/src/controllers/AuthController.ts), [`backend/src/controllers/AccountController.ts`](backend/src/controllers/AccountController.ts), [`backend/src/controllers/AddressController.ts`](backend/src/controllers/AddressController.ts) | Đăng nhập/đăng ký, hồ sơ tài khoản và địa chỉ. |
| [`backend/src/controllers/PlantController.ts`](backend/src/controllers/PlantController.ts), [`backend/src/controllers/CategoryController.ts`](backend/src/controllers/CategoryController.ts), [`backend/src/controllers/StockController.ts`](backend/src/controllers/StockController.ts) | Đọc danh mục, sản phẩm và tồn kho. |
| [`backend/src/controllers/CheckoutController.ts`](backend/src/controllers/CheckoutController.ts), [`backend/src/controllers/OrderController.ts`](backend/src/controllers/OrderController.ts), [`backend/src/controllers/RentalController.ts`](backend/src/controllers/RentalController.ts), [`backend/src/controllers/PaymentController.ts`](backend/src/controllers/PaymentController.ts) | Checkout, trạng thái đơn, vòng đời thuê và thanh toán. |
| [`backend/src/controllers/SupportController.ts`](backend/src/controllers/SupportController.ts) | Ticket, hậu mãi, bảo hành, ảnh, lịch hẹn và SLA. |
| [`backend/src/controllers/OperationsController.ts`](backend/src/controllers/OperationsController.ts) | Điều phối giao nhận, chăm sóc, GIS, tài sản cây, báo cáo, thông báo; `CatalogController` cung cấp cửa hàng/khuyến mãi. |
| [`backend/src/controllers/AdminController.ts`](backend/src/controllers/AdminController.ts), [`backend/src/controllers/StaffDirectoryController.ts`](backend/src/controllers/StaffDirectoryController.ts) | CRUD quản trị dạng section, báo cáo quản trị và dữ liệu nhân viên được phép xem. |
| [`backend/src/services/AuthService.ts`](backend/src/services/AuthService.ts), [`backend/src/services/PlantService.ts`](backend/src/services/PlantService.ts), [`backend/src/services/CategoryService.ts`](backend/src/services/CategoryService.ts), [`backend/src/services/AppService.ts`](backend/src/services/AppService.ts) | Xác thực và dữ liệu công khai cơ bản. |
| [`backend/src/services/CheckoutService.ts`](backend/src/services/CheckoutService.ts), [`backend/src/services/CheckoutPricing.ts`](backend/src/services/CheckoutPricing.ts), [`backend/src/services/PromotionPricing.ts`](backend/src/services/PromotionPricing.ts) | Báo giá, đặt đơn, quy tắc giá/khuyến mãi. |
| [`backend/src/services/Inventory.ts`](backend/src/services/Inventory.ts), [`backend/src/services/AssetInventory.ts`](backend/src/services/AssetInventory.ts), [`backend/src/services/AssetService.ts`](backend/src/services/AssetService.ts) | Giữ/xuất/hoàn kho và hồ sơ định danh từng cây. |
| [`backend/src/services/OrderService.ts`](backend/src/services/OrderService.ts), [`backend/src/services/OrderWorkflows.ts`](backend/src/services/OrderWorkflows.ts), [`backend/src/services/PaymentService.ts`](backend/src/services/PaymentService.ts), [`backend/src/services/RentalSettlementService.ts`](backend/src/services/RentalSettlementService.ts) | Quy trình trạng thái, đối soát thanh toán và quyết toán thuê. |
| [`backend/src/services/DeliveryService.ts`](backend/src/services/DeliveryService.ts), [`backend/src/services/DeliveryTrackingService.ts`](backend/src/services/DeliveryTrackingService.ts), [`backend/src/services/CareService.ts`](backend/src/services/CareService.ts), [`backend/src/services/Scheduling.ts`](backend/src/services/Scheduling.ts) | Nhiệm vụ giao nhận, theo dõi vị trí, chăm sóc và chống trùng lịch. |
| [`backend/src/services/SupportService.ts`](backend/src/services/SupportService.ts), [`backend/src/services/NotificationService.ts`](backend/src/services/NotificationService.ts) | Ticket/SLA/lịch hẹn và thông báo. |
| [`backend/src/services/ExtensionService.ts`](backend/src/services/ExtensionService.ts), [`backend/src/services/RentalLocations.ts`](backend/src/services/RentalLocations.ts), [`backend/src/services/RentalCare.ts`](backend/src/services/RentalCare.ts), [`backend/src/services/GeoService.ts`](backend/src/services/GeoService.ts) | Gia hạn, đổi địa điểm, ràng buộc chăm sóc và GIS. |
| [`backend/src/services/OverviewService.ts`](backend/src/services/OverviewService.ts), [`backend/src/services/DashboardCounts.ts`](backend/src/services/DashboardCounts.ts), [`backend/src/services/WorkflowCommon.ts`](backend/src/services/WorkflowCommon.ts) | Dashboard/báo cáo, helper quyền, transaction, audit và notification. |

### Website (`frontend/src`)

| Nhóm file | Trách nhiệm |
|---|---|
| [`frontend/src/api/client.ts`](frontend/src/api/client.ts) | URL backend, phiên sessionStorage, Bearer token, lỗi HTTP và logout khi 401. |
| [`frontend/src/pages/_app.tsx`](frontend/src/pages/_app.tsx), [`frontend/src/pages/_document.tsx`](frontend/src/pages/_document.tsx) | Khung ứng dụng Next.js toàn cục và document HTML. |
| [`frontend/src/pages/index.tsx`](frontend/src/pages/index.tsx), [`frontend/src/pages/about.tsx`](frontend/src/pages/about.tsx), [`frontend/src/pages/services.tsx`](frontend/src/pages/services.tsx) | Trang công khai/giới thiệu/dịch vụ. |
| [`frontend/src/pages/login.tsx`](frontend/src/pages/login.tsx), [`frontend/src/pages/register.tsx`](frontend/src/pages/register.tsx), [`frontend/src/pages/account.tsx`](frontend/src/pages/account.tsx) | Đăng nhập, đăng ký và tài khoản. |
| [`frontend/src/pages/products/index.tsx`](frontend/src/pages/products/index.tsx), [`frontend/src/pages/products/[id].tsx`](frontend/src/pages/products/[id].tsx) | Danh mục, lọc và chi tiết cây. |
| [`frontend/src/pages/customer/`](frontend/src/pages/customer/) | Giỏ, checkout, thanh toán, địa chỉ, đơn mua, thuê, chăm sóc, lịch hẹn, hỗ trợ, thông báo. `care.tsx`, `locations.tsx`, `rentals.tsx`, `notifications.tsx` dùng lại `OperationsWorkspace`. |
| [`frontend/src/pages/admin/`](frontend/src/pages/admin/) | Màn quản trị đơn, thuê, thanh toán, hỗ trợ, bảo hành/hậu mãi, SLA, lịch hẹn, GIS, kho/tài sản, chăm sóc, giao nhận, dashboard/báo cáo. |
| [`frontend/src/pages/staff/`](frontend/src/pages/staff/) | Các màn nhân viên tương ứng để xử lý đơn, thuê, hỗ trợ, bảo hành, lịch, giao nhận, chăm sóc và tài sản. |
| [`frontend/src/pages/delivery/`](frontend/src/pages/delivery/) | Dashboard, nhiệm vụ, lịch sử, bản đồ và thông báo của nhân viên giao nhận. |
| [`frontend/src/components/layout/`](frontend/src/components/layout/), [`frontend/src/components/RoleGuard.tsx`](frontend/src/components/RoleGuard.tsx), [`frontend/src/components/RoleNavigation.tsx`](frontend/src/components/RoleNavigation.tsx) | Bố cục và điều hướng theo vai trò ở giao diện. Backend vẫn là nơi quyết định quyền thật. |
| [`frontend/src/components/operations/`](frontend/src/components/operations/) | Bảng dữ liệu và panel cho dashboard, tác vụ, GIS, thuê, chăm sóc, tài sản, giao nhận. |
| [`frontend/src/components/SupportWorkspace.tsx`](frontend/src/components/SupportWorkspace.tsx), [`frontend/src/components/SupportDetails.tsx`](frontend/src/components/SupportDetails.tsx), [`frontend/src/components/WarrantyPanel.tsx`](frontend/src/components/WarrantyPanel.tsx), [`frontend/src/components/TicketImages.tsx`](frontend/src/components/TicketImages.tsx) | UI ticket, bảo hành, SLA và ảnh. |
| [`frontend/src/components/Header.tsx`](frontend/src/components/Header.tsx), [`frontend/src/components/Footer.tsx`](frontend/src/components/Footer.tsx), [`frontend/src/components/ProductCard.tsx`](frontend/src/components/ProductCard.tsx), [`frontend/src/components/CommercialOffers.tsx`](frontend/src/components/CommercialOffers.tsx) | Thành phần storefront dùng chung. |
| [`frontend/src/lib/cart.ts`](frontend/src/lib/cart.ts), [`frontend/src/lib/useBrowserState.ts`](frontend/src/lib/useBrowserState.ts), [`frontend/src/lib/useCheckoutQuote.ts`](frontend/src/lib/useCheckoutQuote.ts), [`frontend/src/lib/useNow.ts`](frontend/src/lib/useNow.ts) | Trạng thái giỏ/trình duyệt, quote checkout và thời gian hiển thị. |
| [`frontend/src/styles/`](frontend/src/styles/) | CSS toàn cục và giao diện hỗ trợ. |

### Mobile (`mobile/lib`)

| File | Trách nhiệm |
|---|---|
| [`mobile/lib/main.dart`](mobile/lib/main.dart), [`mobile/lib/src/app.dart`](mobile/lib/src/app.dart), [`mobile/lib/src/theme.dart`](mobile/lib/src/theme.dart) | Điểm vào, khôi phục phiên, chọn màn auth/workspace, theme và locale. |
| [`mobile/lib/src/auth_screen.dart`](mobile/lib/src/auth_screen.dart), [`mobile/lib/src/auth_api.dart`](mobile/lib/src/auth_api.dart) | UI/API đăng nhập-đăng ký và lưu phiên bảo mật. |
| [`mobile/lib/src/api.dart`](mobile/lib/src/api.dart) | HTTP client có Bearer token, chuẩn hóa dữ liệu/lỗi và helper theo role. |
| [`mobile/lib/src/workspace.dart`](mobile/lib/src/workspace.dart) | Menu, điều hướng, dashboard và thông báo theo vai trò. |
| [`mobile/lib/src/commerce.dart`](mobile/lib/src/commerce.dart) | Catalog, giỏ, checkout/báo giá, đơn mua, đơn thuê, gia hạn và quyết toán. |
| [`mobile/lib/src/account.dart`](mobile/lib/src/account.dart) | Tài khoản và sổ địa chỉ. |
| [`mobile/lib/src/admin.dart`](mobile/lib/src/admin.dart) | CRUD quản trị, thanh toán và báo cáo. |
| [`mobile/lib/src/support.dart`](mobile/lib/src/support.dart) | Ticket, tin nhắn, bảo hành, ảnh, hậu mãi và lịch hẹn. |
| [`mobile/lib/src/work.dart`](mobile/lib/src/work.dart) | Công việc giao nhận/chăm sóc, bản đồ chỉ đường, ảnh và hồ sơ từng cây. |
| [`mobile/lib/src/geo.dart`](mobile/lib/src/geo.dart), [`mobile/lib/src/map_tiles.dart`](mobile/lib/src/map_tiles.dart) | Chọn tọa độ, bản đồ GIS/tracking và tile map. |
| [`mobile/lib/src/collection.dart`](mobile/lib/src/collection.dart), [`mobile/lib/src/ui.dart`](mobile/lib/src/ui.dart), [`mobile/lib/src/photos.dart`](mobile/lib/src/photos.dart) | Widget danh sách/trang chi tiết/form dùng chung và ảnh. |

## 9. Database, cấu hình và kiểm thử

- [`QuanLyCayCanh.postgresql.sql`](QuanLyCayCanh.postgresql.sql) là SQL khởi tạo chính; [`QuanLyCayCanh.postgresql.demo.sql`](QuanLyCayCanh.postgresql.demo.sql) là dữ liệu demo. [`backend/scripts/init-db.cjs`](backend/scripts/init-db.cjs) chọn một trong hai file để khởi tạo.
- Các thay đổi schema nằm trong [`backend/migrations/`](backend/migrations/); [`backend/scripts/migrate.cjs`](backend/scripts/migrate.cjs) chạy migration theo thứ tự trong transaction, sau đó đối soát phân bổ tồn kho và hồ sơ tài sản.
- Cấu hình mẫu nằm trong [`backend/.env.example`](backend/.env.example) và [`frontend/.env.example`](frontend/.env.example); không đưa giá trị bí mật vào README. [`backend/src/config/DatabaseConfig.ts`](backend/src/config/DatabaseConfig.ts) dùng các biến `DB_*`; JWT secret được nạp bởi [`backend/src/modules/AuthModule.ts`](backend/src/modules/AuthModule.ts).
- Test Backend ở [`backend/test/`](backend/test/) (PostgreSQL/workflow/địa chỉ/lịch và e2e); test Website ở [`frontend/test/`](frontend/test/); test Flutter ở [`mobile/test/`](mobile/test/). Cấu hình lệnh xem trong [`backend/package.json`](backend/package.json), [`frontend/package.json`](frontend/package.json), [`mobile/README.md`](mobile/README.md).

## 10. Cách lần theo một request khi đọc code

Ví dụ lần theo hành động "khách đặt thuê cây":

```text
Giao diện checkout
  -> frontend/src/pages/customer/checkout.tsx hoặc mobile/lib/src/commerce.dart
  -> API client: frontend/src/api/client.ts hoặc mobile/lib/src/api.dart
  -> backend/src/main.ts (prefix /api)
  -> backend/src/controllers/CheckoutController.ts
  -> backend/src/services/CheckoutService.ts
  -> CheckoutPricing.ts + PromotionPricing.ts + Inventory.ts
  -> PostgreSQL (đơn thuê, dòng chi tiết, thanh toán, phân bổ kho)
```

Khi cần hiểu một thao tác cụ thể, bắt đầu từ tên URL trong giao diện, tìm route decorator ở controller, rồi theo lời gọi service đến transaction/SQL. UI ẩn nút không thay thế kiểm tra quyền phía backend.
