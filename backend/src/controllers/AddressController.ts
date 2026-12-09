import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UnauthorizedException,
  Delete,
  UseGuards,
} from '@nestjs/common';
import * as sql from '../config/Postgres';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { JwtGuard } from '../guards/JwtGuard';
import {
  coordinatePair,
  textValue,
  transaction as withTransaction,
} from '../services/WorkflowCommon';

type AddressInput = {
  tenNguoiNhan: string;
  soDienThoai: string;
  tinhThanh: string;
  quanHuyen?: string;
  phuongXa?: string;
  diaChiChiTiet: string;
  macDinh?: boolean;
  kinhDo?: number | null;
  viDo?: number | null;
};

type RequestUser = {
  userId?: number;
  MaNguoiDung?: number;
  sub?: number;
};

@Controller('addresses')
@UseGuards(JwtGuard)
export class AddressController {
  constructor(private readonly database: DatabaseConfig) {}

  private userId(req: { user: RequestUser }) {
    const id = Number(
      req.user?.userId ?? req.user?.MaNguoiDung ?? req.user?.sub,
    );

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    return id;
  }

  private validate(body: AddressInput) {
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new BadRequestException('Thông tin địa chỉ chưa hợp lệ');
    textValue(body.tenNguoiNhan, 'Tên người nhận', 100);
    textValue(body.soDienThoai, 'Số điện thoại', 15);
    textValue(body.tinhThanh, 'Tỉnh/thành phố', 100);
    textValue(body.diaChiChiTiet, 'Địa chỉ chi tiết', 255);
    if (body.quanHuyen != null)
      textValue(body.quanHuyen, 'Quận/huyện', 100, false);
    if (body.phuongXa != null)
      textValue(body.phuongXa, 'Phường/xã', 100, false);
    if (body.macDinh !== undefined && typeof body.macDinh !== 'boolean')
      throw new BadRequestException('Lựa chọn địa chỉ mặc định không hợp lệ');
    coordinatePair(body?.kinhDo, body?.viDo);
    if (
      !body?.tenNguoiNhan?.trim() ||
      !/^0\d{9}$/.test(body.soDienThoai?.trim() ?? '') ||
      !body.tinhThanh?.trim() ||
      !body.diaChiChiTiet?.trim()
    ) {
      throw new BadRequestException('Thông tin địa chỉ chưa hợp lệ');
    }
  }

  private bind(request: sql.Request, userId: number, body: AddressInput) {
    return request
      .input('UserId', sql.Int, userId)
      .input('Ten', sql.NVarChar(100), body.tenNguoiNhan.trim())
      .input('SDT', sql.VarChar(15), body.soDienThoai.trim())
      .input('Tinh', sql.NVarChar(100), body.tinhThanh.trim())
      .input('Quan', sql.NVarChar(100), body.quanHuyen?.trim() || null)
      .input('Phuong', sql.NVarChar(100), body.phuongXa?.trim() || null)
      .input('ChiTiet', sql.NVarChar(255), body.diaChiChiTiet.trim());
  }

  @Get()
  async list(@Req() req: { user: RequestUser }) {
    const userId = this.userId(req);

    const result = await this.database
      .getConnection()
      .request()
      .input('UserId', sql.Int, userId).query(`
        SELECT
          "MaDiaChi",
          "TenNguoiNhan",
          "SDT",
          "TinhThanh",
          "QuanHuyen",
          "PhuongXa",
          "DiaChiChiTiet",
          "MacDinh"
          ,"KinhDo","ViDo"
        FROM public."DiaChi"
        WHERE "MaNguoiDung" = @UserId
          AND "LaBanSaoDonHang"=0
        ORDER BY "MacDinh" DESC, "MaDiaChi" DESC
      `);

    return {
      success: true,
      data: result.recordset,
    };
  }

  @Post()
  async create(@Req() req: { user: RequestUser }, @Body() body: AddressInput) {
    this.validate(body);

    const userId = this.userId(req);
    const transaction = new sql.Transaction(this.database.getConnection());

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      await transaction.client!.query(
        `SELECT "MaNguoiDung" FROM public."NguoiDung" WHERE "MaNguoiDung"=$1 FOR UPDATE`,
        [userId],
      );
      const existing = await new sql.Request(transaction).input(
        'UserId',
        sql.Int,
        userId,
      ).query(`
          SELECT "MaDiaChi"
          FROM public."DiaChi"
          WHERE "MaNguoiDung" = @UserId
          AND "LaBanSaoDonHang"=0
          FOR UPDATE
        `);

      const makeDefault =
        body.macDinh === true || existing.recordset.length === 0;

      if (makeDefault) {
        await new sql.Request(transaction).input('UserId', sql.Int, userId)
          .query(`
            UPDATE public."DiaChi"
            SET "MacDinh" = 0
            WHERE "MaNguoiDung" = @UserId
              AND "LaBanSaoDonHang"=0 AND "MacDinh"<>0
          `);
      }

      const result = await this.bind(new sql.Request(transaction), userId, body)
        .input('MacDinh', sql.Bit, makeDefault)
        .input('Lng', sql.Decimal(9, 6), body.kinhDo ?? null)
        .input('Lat', sql.Decimal(9, 6), body.viDo ?? null).query(`
          INSERT INTO public."DiaChi" (
            "MaNguoiDung",
            "TenNguoiNhan",
            "SDT",
            "TinhThanh",
            "QuanHuyen",
            "PhuongXa",
            "DiaChiChiTiet",
            "MacDinh","KinhDo","ViDo"
          )
          VALUES (
            @UserId,
            @Ten,
            @SDT,
            @Tinh,
            @Quan,
            @Phuong,
            @ChiTiet,
            @MacDinh,@Lng,@Lat
          )
         RETURNING "MaDiaChi";`);

      await transaction.commit();

      return {
        success: true,
        maDiaChi: result.recordset[0].MaDiaChi,
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  @Put(':id')
  async update(
    @Req() req: { user: RequestUser },
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AddressInput,
  ) {
    this.validate(body);

    const userId = this.userId(req);
    const transaction = new sql.Transaction(this.database.getConnection());

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      await transaction.client!.query(
        `SELECT "MaNguoiDung" FROM public."NguoiDung" WHERE "MaNguoiDung"=$1 FOR UPDATE`,
        [userId],
      );
      const existing = await new sql.Request(transaction)
        .input('UserId', sql.Int, userId)
        .input('Id', sql.Int, id).query(`
          SELECT "MaDiaChi", "MacDinh"
          FROM public."DiaChi"
          WHERE "MaNguoiDung" = @UserId
            AND "MaDiaChi" = @Id
            AND "LaBanSaoDonHang"=0
          FOR UPDATE
        `);

      if (!existing.recordset.length) {
        throw new BadRequestException(
          'Địa chỉ không tồn tại hoặc không thuộc tài khoản',
        );
      }

      const makeDefault =
        body.macDinh === true || Boolean(existing.recordset[0].MacDinh);

      if (makeDefault) {
        await new sql.Request(transaction).input('UserId', sql.Int, userId)
          .query(`
            UPDATE public."DiaChi"
            SET "MacDinh" = 0
            WHERE "MaNguoiDung" = @UserId
              AND "LaBanSaoDonHang"=0 AND "MacDinh"<>0
          `);
      }

      await this.bind(new sql.Request(transaction), userId, body)
        .input('Id', sql.Int, id)
        .input('MacDinh', sql.Bit, makeDefault).query(`
          UPDATE public."DiaChi"
          SET
            "TenNguoiNhan" = @Ten,
            "SDT" = @SDT,
            "TinhThanh" = @Tinh,
            "QuanHuyen" = @Quan,
            "PhuongXa" = @Phuong,
            "DiaChiChiTiet" = @ChiTiet,
            "MacDinh" = @MacDinh
          WHERE "MaDiaChi" = @Id
            AND "MaNguoiDung" = @UserId
        `);

      if (body.kinhDo !== undefined || body.viDo !== undefined)
        await transaction.client!.query(
          `UPDATE public."DiaChi" SET "KinhDo"=$1,"ViDo"=$2 WHERE "MaDiaChi"=$3 AND "MaNguoiDung"=$4`,
          [body.kinhDo ?? null, body.viDo ?? null, id, userId],
        );

      await transaction.commit();

      return {
        success: true,
        maDiaChi: id,
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
  @Delete(':id')
  async remove(
    @Req() req: { user: RequestUser },
    @Param('id', ParseIntPipe) id: number,
  ) {
    try {
      const userId = this.userId(req);
      return await withTransaction(
        this.database.getConnection().native,
        async (c) => {
          await c.query(
            `SELECT "MaNguoiDung" FROM public."NguoiDung" WHERE "MaNguoiDung"=$1 FOR UPDATE`,
            [userId],
          );
          const result = await c.query(
            `DELETE FROM public."DiaChi" WHERE "MaDiaChi"=$1 AND "MaNguoiDung"=$2 AND "LaBanSaoDonHang"=0 RETURNING "MaDiaChi","MacDinh"`,
            [id, userId],
          );
          if (!result.rowCount)
            throw new BadRequestException(
              'Địa chỉ không tồn tại hoặc không thuộc tài khoản',
            );
          if (result.rows[0].MacDinh)
            await c.query(
              `UPDATE public."DiaChi" SET "MacDinh"=1 WHERE "MaDiaChi"=(SELECT "MaDiaChi" FROM public."DiaChi" WHERE "MaNguoiDung"=$1 AND "LaBanSaoDonHang"=0 ORDER BY "MaDiaChi" DESC LIMIT 1)`,
              [userId],
            );
          return { success: true };
        },
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23503')
        throw new BadRequestException(
          'Địa chỉ đã gắn với đơn hàng, chỉ được cập nhật thông tin',
        );
      throw error;
    }
  }
}
