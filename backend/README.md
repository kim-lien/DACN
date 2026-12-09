# Backend cổng hậu mãi và bảo hành

NestJS + TypeScript + **PostgreSQL**, kết nối bằng `pg`.

Hướng dẫn tạo database trong pgAdmin, cấu hình môi trường, tài khoản mẫu và kiểm thử: [HUONG_DAN_POSTGRESQL.md](../HUONG_DAN_POSTGRESQL.md).

```powershell
npm install
npm run setup
```

Điền `DB_PASSWORD` và kiểm tra `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` trong `.env`.
Trong pgAdmin, tạo database **quanlycaycanh**, mở Query Tool và chạy `../QuanLyCayCanh.postgresql.sql`. Có thể chạy thêm `../QuanLyCayCanh.postgresql.demo.sql` để tạo giao dịch mẫu.

```powershell
npm run db:check
npm run start:dev
```

API: `http://localhost:3001/api`. Trang kiểm tra database: `/api/db-check`.

## Lệnh bổ sung

| Lệnh | Chức năng |
|---|---|
| `npm run db:init` | Chạy schema vào database trống đã cấu hình, thay cho Query Tool |
| `npm run db:demo` | Tạo giao dịch mẫu sau khi có schema |
| `npm run build` | Biên dịch backend |
| `npm run lint` | Kiểm tra mã nguồn |
| `npm run test:postgres` | Kiểm thử trên PostgreSQL tạm, không dùng database hiện tại |

Tài khoản mẫu: `nhai1` (quản trị), `nhai2`/`nhai3` (nhân viên), `nhai4`–`nhai6` (khách hàng). Mật khẩu mẫu: `Demo@123456`.

Các file `QuanLyCayCanh.sql` và `.migration-backup` giữ phiên bản SQL Server cũ. Dữ liệu thực tế từ SQL Server chưa được chuyển tự động.
