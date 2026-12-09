import { advanceRental } from '../services/OrderWorkflows';
import { CurrentUser } from '../guards/JwtGuard';
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
  Body,
} from '@nestjs/common';
import * as sql from '../config/Postgres';
import { JwtGuard } from '../guards/JwtGuard';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { RentalSettlementService } from '../services/RentalSettlementService';

type AuthUser = {
  role?: string;
  TenVaiTro?: string;
  maNV?: number;
  maKH?: number;
  sub?: number;
};

@Controller('rentals')
@UseGuards(JwtGuard)
export class RentalController {
  constructor(
    private readonly database: DatabaseConfig,
    private readonly settlement: RentalSettlementService,
  ) {}

  private checkPermission(user: AuthUser) {
    const role = user.role ?? user.TenVaiTro;

    if (role !== 'Quản trị viên' && role !== 'Nhân viên') {
      throw new ForbiddenException('Không có quyền quản lý đơn thuê');
    }

    if (
      role === 'Nhân viên' &&
      (!Number.isSafeInteger(user.maNV) || !user.maNV)
    ) {
      throw new ForbiddenException('Tài khoản chưa có thông tin nhân viên');
    }
  }

  @Get()
  async list(@Req() req: { user: AuthUser }) {
    this.checkPermission(req.user);

    const role = req.user.role ?? req.user.TenVaiTro;
    const request = this.database.getConnection().request();

    let condition = '';

    if (role === 'Nhân viên') {
      condition = 'WHERE DT."MaNV" = @MaNV';
      request.input('MaNV', sql.Int, req.user.maNV);
    }

    const result = await request.query(`
      SELECT
        DT."MaDT",
        DT."MaKH",
        DT."MaNV",
        ND."HoTen" AS "TenKhachHang",
        DT."MaHopDong",
        DT."NgayBatDau",
        DT."NgayKetThuc",
        DT."NgayGiaoThucTe",
        DT."NgayTraThucTe",
        DT."NgayTao",
        DT."GoiThue",
        DT."TrangThai",
        DT."TrangThaiCoc",
        DT."TienCocDuKien",
        DT."TienCocDaThu",
        DT."PhiGoiGoc",
        DT."GiamGiaGoi",
        DT."PhiVanChuyen",
        DT."PhiKhac",
        DC."TenNguoiNhan",
        DC."SDT",
        DC."TinhThanh",
        DC."DiaChiChiTiet",
        COALESCE(CT."SoLuongCay", 0) AS "SoLuongCay",
        COALESCE(CT."TienThue", 0) AS "TienThue",
        COALESCE(TT."TongPhaiThu", 0) AS "TongPhaiThu",
        COALESCE(TT."DaThanhToan", 0) AS "DaThanhToan"
      FROM public."DonThue" DT
      JOIN public."KhachHang" KH
        ON KH."MaKH" = DT."MaKH"
      JOIN public."NguoiDung" ND
        ON ND."MaNguoiDung" = KH."MaNguoiDung"
      JOIN public."DiaChi" DC
        ON DC."MaDiaChi" = DT."MaDiaChiGiao"
      LEFT JOIN LATERAL (
        SELECT
          SUM(CTDT."SoLuong") AS "SoLuongCay",
          SUM(
            CTDT."SoLuong" * CTDT."GiaThueTheoNgay"
          ) * (CAST(DT."NgayKetThuc" AS date) - CAST(DT."NgayBatDau" AS date)) AS "TienThue"
        FROM public."ChiTietDonThue" CTDT
        WHERE CTDT."MaDT" = DT."MaDT"
      ) CT ON true
      LEFT JOIN LATERAL (
        SELECT
          SUM(
            CASE
              WHEN T."LoaiThanhToan" IN (
                'Đặt cọc',
                'Tiền thuê',
                'Dịch vụ'
              )
              AND T."TrangThai" IN (
                'Chờ thanh toán',
                'Đã thanh toán'
              )
              THEN T."SoTien"
              ELSE 0
            END
          ) AS "TongPhaiThu",
          SUM(
            CASE
              WHEN T."TrangThai" = 'Đã thanh toán'
              AND T."LoaiThanhToan" IN (
                'Đặt cọc',
                'Tiền thuê',
                'Dịch vụ'
              )
              THEN T."SoTien"
              ELSE 0
            END
          ) AS "DaThanhToan"
        FROM public."ThanhToan" T
        WHERE T."MaDT" = DT."MaDT"
      ) TT ON true
      ${condition}
      ORDER BY DT."NgayTao" DESC, DT."MaDT" DESC
    `);

    return {
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    };
  }

  @Get('employees')
  async employees(@Req() req: { user: AuthUser }) {
    const role = req.user.role ?? req.user.TenVaiTro;

    if (role !== 'Quản trị viên') {
      throw new ForbiddenException(
        'Chỉ quản trị viên được xem danh sách phân công',
      );
    }

    const result = await this.database.getConnection().request().query(`
      SELECT
        NV."MaNV",
        ND."HoTen",
        NV."ChucVu"
      FROM public."NhanVien" NV
      JOIN public."NguoiDung" ND
        ON ND."MaNguoiDung" = NV."MaNguoiDung"
      JOIN public."VaiTro" VT ON VT."MaVaiTro"=ND."MaVaiTro"
      WHERE NV."TrangThai" = 1
        AND ND."TrangThai"=1 AND VT."TenVaiTro"='Nhân viên'
      ORDER BY ND."HoTen", NV."MaNV"
    `);

    return {
      success: true,
      data: result.recordset,
    };
  }

  @Patch(':id/assign')
  async assign(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { maNV: number },
  ) {
    const role = req.user.role ?? req.user.TenVaiTro;

    if (role !== 'Quản trị viên') {
      throw new ForbiddenException('Chỉ quản trị viên được phân công đơn thuê');
    }

    const maNV = Number(body?.maNV);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isSafeInteger(maNV) ||
      maNV <= 0
    ) {
      throw new BadRequestException(
        'Mã đơn thuê hoặc mã nhân viên không hợp lệ',
      );
    }

    const transaction = new sql.Transaction(this.database.getConnection());

    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    try {
      const employeeResult = await new sql.Request(transaction).input(
        'MaNV',
        sql.Int,
        maNV,
      ).query(`
        SELECT NV."MaNV"
        FROM public."NhanVien" NV
        JOIN public."NguoiDung" ND ON ND."MaNguoiDung"=NV."MaNguoiDung"
        JOIN public."VaiTro" VT ON VT."MaVaiTro"=ND."MaVaiTro"
        WHERE NV."MaNV" = @MaNV AND NV."TrangThai"=1
          AND ND."TrangThai"=1 AND VT."TenVaiTro"='Nhân viên'
      `);

      if (employeeResult.recordset.length === 0) {
        throw new BadRequestException(
          'Nhân viên không tồn tại hoặc đã ngừng hoạt động',
        );
      }

      const orderResult = await new sql.Request(transaction).input(
        'MaDT',
        sql.Int,
        id,
      ).query(`
        SELECT
          "MaDT",
          "MaNV",
          "TrangThai"
        FROM (SELECT * FROM public."DonThue" FOR UPDATE) locked_rows
        WHERE "MaDT" = @MaDT
      `);

      const order = orderResult.recordset[0];

      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn thuê');
      }

      if (['Đã trả', 'Đã hủy'].includes(order.TrangThai)) {
        throw new BadRequestException(
          'Không thể phân công đơn thuê đã kết thúc',
        );
      }

      await new sql.Request(transaction)
        .input('MaDT', sql.Int, id)
        .input('MaNV', sql.Int, maNV).query(`
        UPDATE public."DonThue"
        SET "MaNV" = @MaNV
        WHERE "MaDT" = @MaDT
      `);

      await transaction.commit();

      return {
        success: true,
        message: 'Đã phân công nhân viên xử lý đơn thuê',
        maDT: id,
        maNV,
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  @Get(':id')
  async detail(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    this.checkPermission(req.user);

    const request = this.database
      .getConnection()
      .request()
      .input('MaDT', sql.Int, id);

    const role = req.user.role ?? req.user.TenVaiTro;

    let condition = '';

    if (role === 'Nhân viên') {
      condition = 'AND DT."MaNV" = @MaNV';
      request.input('MaNV', sql.Int, req.user.maNV);
    }

    const orderResult = await request.query(`
      SELECT
        DT.*,
        ND."HoTen" AS "TenKhachHang",
        DC."TenNguoiNhan",
        DC."SDT",
        DC."TinhThanh",
        DC."QuanHuyen",
        DC."PhuongXa",
        DC."DiaChiChiTiet"
      FROM public."DonThue" DT
      JOIN public."KhachHang" KH
        ON KH."MaKH" = DT."MaKH"
      JOIN public."NguoiDung" ND
        ON ND."MaNguoiDung" = KH."MaNguoiDung"
      JOIN public."DiaChi" DC
        ON DC."MaDiaChi" = DT."MaDiaChiGiao"
      WHERE DT."MaDT" = @MaDT
      ${condition}
    `);

    if (!orderResult.recordset.length) {
      throw new NotFoundException(
        'Không tìm thấy đơn thuê thuộc quyền quản lý',
      );
    }

    const itemsResult = await this.database
      .getConnection()
      .request()
      .input('MaDT', sql.Int, id).query(`
        SELECT
          CT."MaCTDT",
          CT."MaSP",
          SP."TenSP",
          SP."HinhAnh",
          CT."SoLuong",
          CT."GiaThueTheoNgay",
          CT."GiaTriCayKhiGiao",
          CT."TienCoc",
          CT."TinhTrangKhiGiao",
          CT."TinhTrangKhiTra"
        FROM public."ChiTietDonThue" CT
        JOIN public."SanPham" SP
          ON SP."MaSP" = CT."MaSP"
        WHERE CT."MaDT" = @MaDT
        ORDER BY CT."MaCTDT"
      `);

    const paymentsResult = await this.database
      .getConnection()
      .request()
      .input('MaDT', sql.Int, id).query(`
        SELECT
          "MaTT",
          "LoaiThanhToan",
          "SoTien",
          "PhuongThuc",
          "MaGiaoDich",
          "TrangThai",
          "ThoiGian"
        FROM public."ThanhToan"
        WHERE "MaDT" = @MaDT
        ORDER BY "MaTT" DESC
      `);

    return {
      success: true,
      data: {
        order: orderResult.recordset[0],
        items: itemsResult.recordset,
        payments: paymentsResult.recordset,
      },
    };
  }

  @Patch(':id/status')
  async updateStatus(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { trangThai: string },
  ) {
    this.checkPermission(req.user);
    const tx = new sql.Transaction(this.database.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const result = await advanceRental(
        tx,
        req.user as CurrentUser,
        id,
        body?.trangThai,
      );
      await tx.commit();
      return result;
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
  @Get(':id/settlement')
  review(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.settlement.detail(req.user, id);
  }
  @Patch(':id/inspection')
  inspect(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      maCTDT: number;
      tinhTrang: string;
      nguyenNhan?: string;
      trachNhiem: string;
      tienBoiThuong: number;
    },
  ) {
    return this.settlement.inspect(req.user, id, body);
  }
  @Patch(':id/items/:itemId/compensation')
  acceptCompensation(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() body: { agree: boolean },
  ) {
    return this.settlement.compensation(req.user, id, itemId, body.agree);
  }
  @Patch(':id/settle')
  settle(
    @Req() req: { user: AuthUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.settlement.settle(req.user, id);
  }
}
