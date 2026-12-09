import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser, JwtGuard } from '../guards/JwtGuard';
import {
  textValue,
  transaction,
  history,
  dateValue,
} from '../services/WorkflowCommon';
@Controller('account')
@UseGuards(JwtGuard)
export class AccountController {
  constructor(private readonly db: DatabaseConfig) {}
  @Get()
  async profile(@Req() req: { user: CurrentUser }) {
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT n."MaNguoiDung",n."TenDangNhap",n."HoTen",n."Email",n."SDT",r."TenVaiTro",k."NgaySinh",k."GioiTinh" FROM public."NguoiDung" n JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" LEFT JOIN public."KhachHang" k ON k."MaNguoiDung"=n."MaNguoiDung" WHERE n."MaNguoiDung"=$1`,
          [req.user.sub],
        )
    ).rows[0];
  }
  @Patch()
  async update(
    @Req() req: { user: CurrentUser },
    @Body()
    body: {
      hoTen: string;
      email: string;
      sdt?: string;
      ngaySinh?: string | null;
      gioiTinh?: string | null;
    },
  ) {
    const name = textValue(body?.hoTen, 'Họ tên', 100),
      email = textValue(body?.email, 'Email', 150).toLowerCase(),
      phone = body.sdt?.trim() || null;
    if (body.ngaySinh) dateValue(body.ngaySinh);
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (phone && !/^0\d{9}$/.test(phone))
    )
      throw new BadRequestException('Email hoặc số điện thoại không hợp lệ');
    if (body.gioiTinh && !['Nam', 'Nữ', 'Khác'].includes(body.gioiTinh))
      throw new BadRequestException('Giới tính không hợp lệ');
    if (
      body.ngaySinh &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(body.ngaySinh) ||
        !Number.isFinite(Date.parse(body.ngaySinh)) ||
        new Date(body.ngaySinh) > new Date())
    )
      throw new BadRequestException('Ngày sinh không hợp lệ');
    return transaction(this.db.getConnection().native, async (c) => {
      if (
        (
          await c.query(
            `SELECT 1 FROM public."NguoiDung" WHERE lower("Email")=$1 AND "MaNguoiDung"<>$2`,
            [email, req.user.sub],
          )
        ).rowCount
      )
        throw new BadRequestException('Email đã được sử dụng');
      await c.query(
        `UPDATE public."NguoiDung" SET "HoTen"=$1,"Email"=$2,"SDT"=$3 WHERE "MaNguoiDung"=$4`,
        [name, email, phone, req.user.sub],
      );
      await c.query(
        `UPDATE public."KhachHang" SET "NgaySinh"=$1,"GioiTinh"=$2 WHERE "MaNguoiDung"=$3`,
        [body.ngaySinh || null, body.gioiTinh || null, req.user.sub],
      );
      await history(
        c,
        req.user,
        'NguoiDung',
        req.user.sub,
        'Cập nhật hồ sơ cá nhân',
      );
      return { success: true };
    });
  }
  @Patch('password')
  async password(
    @Req() req: { user: CurrentUser },
    @Body() body: { matKhauCu: string; matKhauMoi: string },
  ) {
    if (
      typeof body?.matKhauCu !== 'string' ||
      typeof body.matKhauMoi !== 'string' ||
      body.matKhauMoi.length < 10 ||
      Buffer.byteLength(body.matKhauMoi, 'utf8') > 72 ||
      body.matKhauCu === body.matKhauMoi
    )
      throw new BadRequestException(
        'Mật khẩu mới cần ít nhất 10 ký tự, tối đa 72 byte và khác mật khẩu cũ',
      );
    return transaction(this.db.getConnection().native, async (c) => {
      const current = (
        await c.query(
          `SELECT "MatKhau" FROM public."NguoiDung" WHERE "MaNguoiDung"=$1 FOR UPDATE`,
          [req.user.sub],
        )
      ).rows[0];
      if (!current || !(await compare(body.matKhauCu, current.MatKhau)))
        throw new BadRequestException('Mật khẩu hiện tại không đúng');
      await c.query(
        `UPDATE public."NguoiDung" SET "MatKhau"=$1,"PhienBanToken"="PhienBanToken"+1 WHERE "MaNguoiDung"=$2`,
        [await hash(body.matKhauMoi, 12), req.user.sub],
      );
      await history(c, req.user, 'NguoiDung', req.user.sub, 'Đổi mật khẩu');
      return { success: true, relogin: true };
    });
  }
}
