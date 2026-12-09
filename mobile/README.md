# NHAI’s Green — Flutter mobile

App Flutter trong thư mục `mobile`, dùng chung tài khoản và backend NestJS của website.

Hiện có đăng nhập, đăng ký, hiển thị tài khoản sau đăng nhập và đăng xuất. Các màn mua/thuê cây, đơn hàng, hậu mãi và lịch hẹn chưa được triển khai trên app.

## Chạy trên Android Emulator

Khởi động backend ở cổng 3001, rồi mở terminal tại thư mục `mobile`:

```powershell
flutter pub get
flutter emulators --launch Medium_Phone
flutter run -d emulator-5554
```

App mặc định gọi `http://10.0.2.2:3001/api` trên Android Emulator. Đây là địa chỉ truy cập máy tính từ emulator; `localhost` bên trong emulator không phải máy tính.

## Chạy trên điện thoại Android thật

Điện thoại và máy tính cần chung mạng, backend phải truy cập được từ mạng đó. Thay địa chỉ dưới đây bằng IP LAN của máy tính:

```powershell
flutter run --dart-define=API_URL=http://192.168.1.10:3001/api
```

Chỉ bản debug cho phép HTTP để phát triển cục bộ. Bản phát hành dùng API HTTPS:

```powershell
flutter build apk --release --dart-define=API_URL=https://your-api.example/api
```

Cấu hình ký bản phát hành trong `android/app/build.gradle.kts` trước khi phân phối; template hiện dùng khóa debug.

## Đường dẫn có dấu trên Windows

Nếu Gradle báo `project path contains non-ASCII characters`, có thể ánh xạ thư mục dự án sang ổ tạm, không cần di chuyển mã nguồn. Ví dụ, tại thư mục gốc chứa `mobile`, chọn một ký tự ổ đĩa chưa dùng:

```powershell
subst V: "$((Get-Location).Path)"
cd V:\mobile
flutter run -d emulator-5554
```

Sau khi đóng app và dừng Flutter/Gradle, trở về ổ C rồi bỏ ánh xạ bằng `subst V: /D`.

## Kiểm tra

```powershell
flutter analyze
flutter test
flutter build apk --debug
```

Kiểm thử dùng API giả lập, không tạo hay thay đổi tài khoản thật. Kiểm tra gồm xác thực biểu mẫu, lỗi mạng/API, lưu và xóa phiên, màn hình 320px, bàn phím và chữ lớn.

Phiên đăng nhập được lưu qua `flutter_secure_storage`, không lưu mật khẩu. Phiên hết hạn sẽ bị xóa khi mở lại app. Đăng ký thành công chuyển về đăng nhập và giữ tên đăng nhập vừa tạo. Các endpoint xác thực giữ nguyên hợp đồng dữ liệu của backend: `POST /auth/login` và `POST /auth/register`.
