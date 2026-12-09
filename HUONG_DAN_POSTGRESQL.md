# Chạy dự án với PostgreSQL và pgAdmin 4

Backend hiện dùng `pg` (node-postgres), không cần SQL Server hay ODBC.
Frontend giữ nguyên các đường dẫn API và tên trường JSON.

## 1. Tạo database

Trong pgAdmin 4, kết nối PostgreSQL của bạn:

1. Nhấp phải **Databases → Create → Database**.
2. Đặt tên **quanlycaycanh**. Chọn tài khoản PostgreSQL của bạn làm Owner.
3. Mở **Query Tool của database quanlycaycanh**.
4. Mở và chạy toàn bộ file `QuanLyCayCanh.postgresql.sql`.
5. Nếu muốn có đơn mua, đơn thuê, bảo hành và lịch hẹn mẫu, chạy tiếp `QuanLyCayCanh.postgresql.demo.sql`.

File đầu tạo 26 bảng, 5 view, 4 trigger, hàm quyết toán và danh mục/tài khoản mẫu.
Hai file chạy trong transaction, không chứa lệnh xóa database hoặc bảng cũ. Dùng database mới, trống; không chạy file SQL Server `QuanLyCayCanh.sql` trong pgAdmin.

Tên bảng/cột được giữ nguyên chữ hoa để tương thích API. Khi tự viết SQL trong pgAdmin, dùng dấu nháy kép:

```sql
SELECT "MaNguoiDung", "TenDangNhap", "HoTen" FROM public."NguoiDung";
SELECT * FROM public."vwSLAYeuCau";
```

## 2. Cấu hình backend

Mở terminal tại thư mục `backend`:

```powershell
npm install
npm run setup
```

Lệnh setup tạo `.env` nếu chưa có và sinh JWT_SECRET ngẫu nhiên. Mở `.env`, điền tài khoản PostgreSQL thực tế:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=quanlycaycanh
DB_USER=postgres
DB_PASSWORD=mat_khau_postgresql_cua_ban
DB_SSL=false
```

Giữ JWT_SECRET do setup tạo. DB_PASSWORD là mật khẩu kết nối server PostgreSQL, không phải mật khẩu ứng dụng pgAdmin.

Kiểm tra rồi khởi động:

```powershell
npm run db:check
npm run start:dev
```

API: `http://localhost:3001/api`; kiểm tra database tại `/api/db-check`.

Nếu đã tạo database nhưng chưa chạy SQL trong pgAdmin, có thể dùng terminal thay thế:

```powershell
npm run db:init
npm run db:demo
```

Chọn một cách khởi tạo, không chạy lại cả hai cách trên cùng database đã có bảng.

## 3. Chạy frontend và đăng nhập

Mở terminal khác tại thư mục `frontend`:

```powershell
npm install
npm run dev
```

Website: `http://localhost:3000`.

| Vai trò mẫu | Tên đăng nhập | Mật khẩu mẫu |
|---|---|---|
| Quản trị viên | nhai1 | Demo@123456 |
| Nhân viên | nhai2 hoặc nhai3 | Demo@123456 |
| Khách hàng | nhai4, nhai5 hoặc nhai6 | Demo@123456 |

Đây là tài khoản cho database mẫu. Chỉ dùng để thử/demo. Có thể xem đầy đủ vai trò bằng:

```sql
SELECT nd."TenDangNhap", nd."HoTen", vt."TenVaiTro"
FROM public."NguoiDung" nd
JOIN public."VaiTro" vt ON vt."MaVaiTro"=nd."MaVaiTro";
```

## 4. Kiểm thử

Nếu đã tạo database PostgreSQL từ bản trước, dừng backend rồi chạy trong thư mục `backend`:

```powershell
npm run db:migrate
```

Lệnh thêm bảng phân bổ tồn kho và nhật ký quản trị, giữ chỗ cho đơn đang chờ và đối chiếu cây đang thuê theo số lượng trong kho. Có thể chạy lại. Nếu dữ liệu tồn kho cũ không đủ để đối chiếu, lệnh báo lỗi và rollback toàn bộ; cần kiểm tra lại số lượng thực tế trước khi chạy lại. Các đơn đã giao trước đây được giữ nguyên lịch sử.

Sau đó khởi động lại backend và frontend. Database tạo mới bằng file SQL hiện tại đã có cấu trúc cần thiết. Không import lại file tạo bảng lên database đang có dữ liệu.

```powershell
npm run build
npm run lint
npm run test:postgres
```

Kiểm thử PostgreSQL tự tạo cluster tạm trên cổng ngẫu nhiên, có mật khẩu riêng, và dọn cluster sau khi chạy. Không kết nối hay thay đổi các database của bạn. Mặc định tìm PostgreSQL 17 tại `C:\Program Files\PostgreSQL\17\bin`; nếu cài phiên bản/vị trí khác, đặt `PG_BIN` trước khi chạy kiểm thử:

```powershell
$env:PG_BIN='C:\Program Files\PostgreSQL\18\bin'
npm run test:postgres
```

## 5. Những điểm đã chuyển

- Kết nối `pg`, biến môi trường host/port/database/user/password và SSL.
- Tham số truy vấn được bind bằng `$1`, `$2`...; không nối giá trị người dùng vào SQL.
- `IDENTITY` → identity PostgreSQL; `OUTPUT`/`SCOPE_IDENTITY()` → `RETURNING`.
- Ngày giờ, số ngày thuê, view SLA/quyền lợi/quyết toán và cột tính toán đã chuyển sang SQL PostgreSQL.
- Transaction dùng chung một client; khóa dòng dùng `FOR UPDATE`/`FOR SHARE`, truy vấn liên quan dùng `LATERAL`.
- Trigger viết lại bằng PL/pgSQL. Thay stored procedure quyết toán bằng hàm `public."spQuyetToanThue"(id)`.
- Giữ tên trường JSON; `numeric`/`bigint` trong phạm vi an toàn trả về số, giá trị lớn hơn trả về chuỗi để tránh mất độ chính xác.
- Timestamp xử lý theo UTC+7; ngày thuần túy giữ dạng `YYYY-MM-DD`.

Script này tạo database mới và dữ liệu mẫu, **chưa chuyển dữ liệu thực tế từ SQL Server**. File SQL Server gốc vẫn được giữ. Bản sao mã nguồn trước khi chuyển nằm ở `.migration-backup/sqlserver-before-postgres.zip`.
