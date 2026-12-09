import { advancePurchase } from './OrderWorkflows';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import * as sql from '../config/Postgres';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';

@Injectable()
export class OrderService {
  constructor(private readonly database: DatabaseConfig) {}

  private checkPermission(user: CurrentUser) {
    if (!['Quản trị viên', 'Nhân viên'].includes(user.role)) {
      throw new ForbiddenException('Không có quyền quản lý đơn hàng');
    }
  }

  async list(user: CurrentUser) {
    this.checkPermission(user);

    const result = await this.database
      .getConnection()
      .request()
      .input('Role', sql.NVarChar(50), user.role)
      .input('MaNV', sql.Int, user.maNV).query(`
      SELECT
        DH."MaDH",
        DH."MaKH",
        ND."HoTen" AS "TenKhachHang",
        DH."TrangThai",
        DH."TrangThaiThanhToan",
        DH."NgayDat",
        DH."NgayGiaoDuKien",
        DH."NgayGiaoThucTe",
        DH."MaNV",
        (SELECT g."MaCongViec" FROM public."CongViecGiaoNhan" g WHERE g."MaDH"=DH."MaDH" AND g."TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện') ORDER BY g."MaCongViec" DESC LIMIT 1) AS "MaCongViecGiaoNhan"
      FROM public."DonHang" DH
      JOIN public."KhachHang" KH ON KH."MaKH" = DH."MaKH"
      JOIN public."NguoiDung" ND ON ND."MaNguoiDung" = KH."MaNguoiDung"
      WHERE @Role='Quản trị viên' OR DH."MaNV"=@MaNV
      ORDER BY DH."NgayDat" DESC, DH."MaDH" DESC
    `);

    return result.recordset;
  }

  async updateStatus(user: CurrentUser, maDH: number, newStatus: string) {
    this.checkPermission(user);
    if (!Number.isSafeInteger(maDH) || maDH <= 0)
      throw new BadRequestException('Invalid order ID');
    const tx = new sql.Transaction(this.database.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const result = await advancePurchase(tx, user, maDH, newStatus);
      await tx.commit();
      return result;
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
}
