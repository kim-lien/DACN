import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser, JwtGuard } from '../guards/JwtGuard';
@Controller('staff/directory')
@UseGuards(JwtGuard)
export class StaffDirectoryController {
  constructor(private readonly db: DatabaseConfig) {}
  private check(user: CurrentUser) {
    if (!['Nhân viên', 'Quản trị viên'].includes(user.role))
      throw new ForbiddenException();
  }
  @Get('inventory')
  async inventory(@Req() req: { user: CurrentUser }, @Query('q') q = '') {
    this.check(req.user);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT "MaSP","TenSP","TenKho","SoLuongTon","SoLuongDangThue","SoLuongGiuCho","SoLuongKhaDung" FROM public."vwTonKho" WHERE "TenSP" ILIKE $1 OR "TenKho" ILIKE $1 ORDER BY "MaSP","MaKho" LIMIT 200`,
          ['%' + q.slice(0, 150) + '%'],
        )
    ).rows;
  }
  @Get('customers')
  async customers(@Req() req: { user: CurrentUser }, @Query('q') q = '') {
    this.check(req.user);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT kh."MaKH",nd."HoTen",nd."SDT",nd."Email" FROM public."KhachHang" kh JOIN public."NguoiDung" nd ON nd."MaNguoiDung"=kh."MaNguoiDung" WHERE (nd."HoTen" ILIKE $1 OR nd."SDT" ILIKE $1) AND ($2::integer IS NULL OR EXISTS(SELECT 1 FROM public."YeuCauHauMai" y WHERE y."MaKH"=kh."MaKH" AND y."MaNVXuLy"=$2) OR EXISTS(SELECT 1 FROM public."DonThue" d WHERE d."MaKH"=kh."MaKH" AND d."MaNV"=$2) OR EXISTS(SELECT 1 FROM public."DonHang" d WHERE d."MaKH"=kh."MaKH" AND d."MaNV"=$2)) ORDER BY kh."MaKH" LIMIT 200`,
          [
            '%' + q.slice(0, 150) + '%',
            req.user.role === 'Quản trị viên' ? null : (req.user.maNV ?? 0),
          ],
        )
    ).rows;
  }
}
