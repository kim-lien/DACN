import { reserveLine } from './Inventory';
import { quoteCart } from './CheckoutPricing';
import { consumePromotion } from './PromotionPricing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import * as sql from '../config/Postgres';
import { randomUUID } from 'crypto';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { textValue } from './WorkflowCommon';

type CheckoutItem = {
  maSP: number;
  loaiGiaoDich: 'Mua' | 'Thuê';
  soLuong: number;
  ngayBatDauThue?: string | null;
  ngayKetThucThue?: string | null;
  goiThue?: string | null;
};

type CheckoutDelivery = {
  tenNguoiNhan: string;
  soDienThoai: string;
  tinhThanh: string;
  quanHuyen?: string;
  phuongXa?: string;
  diaChiChiTiet: string;
  ghiChu?: string;
  hinhThucNhan?: string;
};

export type CheckoutRequest = {
  maKM?: number | null;
  quoteHash?: string;
  maDiaChi?: number;
  items: CheckoutItem[];
  delivery: CheckoutDelivery;
  paymentMethod: 'Chuyển khoản' | 'Thanh toán khi nhận hàng';
};

type AuthenticatedUser = {
  userId?: number;
  MaNguoiDung?: number;
  sub?: number;
  role?: string;
  TenVaiTro?: string;
};

@Injectable()
export class CheckoutService {
  constructor(private readonly database: DatabaseConfig) {}

  async quote(
    user: AuthenticatedUser,
    body: { items: CheckoutItem[]; maKM?: number | null },
  ) {
    if ((user.role ?? user.TenVaiTro) !== 'Khách hàng')
      throw new ForbiddenException();
    return quoteCart(
      this.database.getConnection().native,
      body?.items,
      body?.maKM,
    );
  }

  private validateDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('Ngày thuê không đúng định dạng');
    }

    const date = new Date(`${value}T00:00:00Z`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Ngày thuê không hợp lệ');
    }

    return date;
  }

  async placeOrder(user: AuthenticatedUser, body: CheckoutRequest) {
    const userId = Number(user.userId ?? user.MaNguoiDung ?? user.sub);

    const role = user.role ?? user.TenVaiTro;

    if (role !== 'Khách hàng') {
      throw new ForbiddenException('Chỉ khách hàng mới được đặt mua hoặc thuê');
    }

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new ForbiddenException('Phiên đăng nhập không hợp lệ');
    }

    if (
      !body ||
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > 100
    ) {
      throw new BadRequestException('Giỏ hàng không hợp lệ');
    }

    const delivery = body.delivery;

    if (!delivery || typeof delivery !== 'object' || Array.isArray(delivery))
      throw new BadRequestException('Thông tin giao nhận không hợp lệ');
    for (const [value, label, max] of [
      [delivery.tenNguoiNhan, 'Tên người nhận', 100],
      [delivery.soDienThoai, 'Số điện thoại', 15],
      [delivery.tinhThanh, 'Tỉnh/thành phố', 100],
      [delivery.diaChiChiTiet, 'Địa chỉ chi tiết', 255],
    ] as const)
      textValue(value, label, max);
    for (const [value, label, max] of [
      [delivery.quanHuyen, 'Quận/huyện', 100],
      [delivery.phuongXa, 'Phường/xã', 100],
      [delivery.ghiChu, 'Ghi chú', 500],
    ] as const)
      if (value != null) textValue(value, label, max, false);
    if (body.quoteHash != null) textValue(body.quoteHash, 'Mã báo giá', 64);

    if (
      !delivery?.tenNguoiNhan?.trim() ||
      !/^0\d{9}$/.test(delivery.soDienThoai?.trim() ?? '') ||
      !delivery.tinhThanh?.trim() ||
      !delivery.diaChiChiTiet?.trim()
    ) {
      throw new BadRequestException('Vui lòng nhập đầy đủ thông tin giao nhận');
    }

    if (delivery.hinhThucNhan && delivery.hinhThucNhan !== 'Giao tận nơi') {
      throw new BadRequestException('Hiện chỉ hỗ trợ đặt giao tận nơi');
    }

    if (
      !['Chuyển khoản', 'Thanh toán khi nhận hàng'].includes(body.paymentMethod)
    ) {
      throw new BadRequestException('Phương thức thanh toán không hợp lệ');
    }

    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const uniqueItems = new Set<string>();

    for (const item of body.items) {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        !Number.isSafeInteger(item.maSP) ||
        item.maSP <= 0 ||
        !Number.isSafeInteger(item.soLuong) ||
        item.soLuong < 1 ||
        item.soLuong > 99
      ) {
        throw new BadRequestException('Sản phẩm hoặc số lượng không hợp lệ');
      }

      if (!['Mua', 'Thuê'].includes(item.loaiGiaoDich)) {
        throw new BadRequestException('Loại giao dịch không hợp lệ');
      }

      let key = `Mua:${item.maSP}`;

      if (item.loaiGiaoDich === 'Thuê') {
        const start = item.ngayBatDauThue;
        const end = item.ngayKetThucThue;

        if (!start || !end) {
          throw new BadRequestException('Thiếu ngày thuê');
        }

        const startDate = this.validateDate(start);
        const endDate = this.validateDate(end);

        const days = Math.round(
          (endDate.getTime() - startDate.getTime()) / 86400000,
        );

        if (start < today || days < 1 || days > 365) {
          throw new BadRequestException('Thời gian thuê không hợp lệ');
        }

        if (!['Cơ bản', 'Cao cấp'].includes(item.goiThue ?? '')) {
          throw new BadRequestException('Gói thuê phải là Cơ bản hoặc Cao cấp');
        }

        if (item.goiThue === 'Cao cấp' && days < 15) {
          throw new BadRequestException(
            'Gói Cao cấp yêu cầu thời gian thuê ít nhất 15 ngày',
          );
        }

        key = `Thuê:${item.maSP}:${start}:${end}:${item.goiThue}`;
      }

      if (uniqueItems.has(key)) {
        throw new BadRequestException('Giỏ hàng có sản phẩm bị lặp');
      }

      uniqueItems.add(key);
    }

    const transaction = new sql.Transaction(this.database.getConnection());

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const quoted = await quoteCart(
        transaction.client!,
        body.items,
        body.maKM,
        true,
      );
      if (body.quoteHash && body.quoteHash !== quoted.hash)
        throw new ConflictException(
          'Giá đã thay đổi. Vui lòng tải lại báo giá trước khi đặt.',
        );
      const customerResult = await new sql.Request(transaction).input(
        'UserId',
        sql.Int,
        userId,
      ).query(`
          SELECT "MaKH"
          FROM public."KhachHang"
          WHERE "MaNguoiDung" = @UserId
        `);

      const maKH = customerResult.recordset[0]?.MaKH;

      if (!maKH) {
        throw new ForbiddenException('Không tìm thấy tài khoản khách hàng');
      }

      let maDiaChi = Number(body.maDiaChi);

      if (!Number.isSafeInteger(maDiaChi) || maDiaChi <= 0) {
        throw new BadRequestException(
          'Vui lòng chọn hoặc lưu địa chỉ giao hàng hợp lệ',
        );
      }

      const addressResult = await new sql.Request(transaction)
        .input('MaDiaChi', sql.Int, maDiaChi)
        .input('UserId', sql.Int, userId).query(`
    SELECT "MaDiaChi"
    FROM public."DiaChi"
    WHERE "MaDiaChi" = @MaDiaChi
      AND "MaNguoiDung" = @UserId
      AND "LaBanSaoDonHang"=0
  `);

      if (addressResult.recordset.length !== 1) {
        throw new ForbiddenException(
          'Địa chỉ giao hàng không thuộc tài khoản của bạn',
        );
      }
      maDiaChi = (
        await transaction.client!.query(
          `SELECT public."copy_delivery_address"($1,$2) AS id`,
          [maDiaChi, userId],
        )
      ).rows[0].id;

      const verifiedItems: Array<
        CheckoutItem & {
          giaBan: number;
          giaThue: number;
          giaTriCay: number;
          pricing: (typeof quoted.lines)[number];
        }
      > = [];

      const totalsByProduct = new Map<number, number>();

      for (const item of body.items) {
        totalsByProduct.set(
          item.maSP,
          (totalsByProduct.get(item.maSP) ?? 0) + item.soLuong,
        );

        const productResult = await new sql.Request(transaction).input(
          'MaSP',
          sql.Int,
          item.maSP,
        ).query(`
            SELECT
              "MaSP",
              "GiaBan",
              "GiaThueTheoNgay",
              "GiaTriCay",
              "LoaiSanPham",
              "TrangThai"
            FROM (SELECT * FROM public."SanPham" FOR SHARE) locked_rows
            WHERE "MaSP" = @MaSP
          `);

        const product = productResult.recordset[0];

        if (!product || !product.TrangThai) {
          throw new BadRequestException(
            `Sản phẩm #${item.maSP} không còn kinh doanh`,
          );
        }

        if (
          item.loaiGiaoDich === 'Mua' &&
          (!['Bán', 'Bán và thuê'].includes(product.LoaiSanPham) ||
            product.GiaBan === null)
        ) {
          throw new BadRequestException(
            `Sản phẩm #${item.maSP} không hỗ trợ mua`,
          );
        }

        if (
          item.loaiGiaoDich === 'Thuê' &&
          (!['Thuê', 'Bán và thuê'].includes(product.LoaiSanPham) ||
            product.GiaThueTheoNgay === null)
        ) {
          throw new BadRequestException(
            `Sản phẩm #${item.maSP} không hỗ trợ thuê`,
          );
        }

        verifiedItems.push({
          ...item,
          giaBan:
            item.loaiGiaoDich === 'Mua'
              ? quoted.lines[verifiedItems.length].unitPrice
              : Number(product.GiaBan ?? 0),
          giaThue:
            item.loaiGiaoDich === 'Thuê'
              ? quoted.lines[verifiedItems.length].unitPrice
              : Number(product.GiaThueTheoNgay ?? 0),
          giaTriCay: Number(product.GiaTriCay),
          pricing: quoted.lines[verifiedItems.length],
        });
      }

      for (const [maSP, requested] of totalsByProduct) {
        const stockResult = await new sql.Request(transaction).input(
          'MaSP',
          sql.Int,
          maSP,
        ).query(`
            SELECT COALESCE(
              SUM(TK."SoLuongKhaDung"-TK."SoLuongGiuCho"-TK."SoLuongBaoDuong"),
              0
            ) AS "SoLuongKhaDung"
            FROM (SELECT * FROM public."TonKho" FOR UPDATE) TK
            JOIN public."Kho" K ON K."MaKho" = TK."MaKho"
            WHERE TK."MaSP" = @MaSP
              AND K."TrangThai" = 1
          `);

        const available = Number(stockResult.recordset[0]?.SoLuongKhaDung ?? 0);

        if (requested > available) {
          throw new BadRequestException(
            `Sản phẩm #${maSP} chỉ còn ${available} cây khả dụng`,
          );
        }
      }

      const purchaseItems = verifiedItems.filter(
        (item) => item.loaiGiaoDich === 'Mua',
      );

      const rentalItems = verifiedItems.filter(
        (item) => item.loaiGiaoDich === 'Thuê',
      );

      let maDH: number | null = null;
      const rentalIds: number[] = [];
      let purchaseTotal = 0;

      if (purchaseItems.length > 0) {
        const orderResult = await new sql.Request(transaction)
          .input('MaKH', sql.Int, maKH)
          .input('MaDiaChi', sql.Int, maDiaChi)
          .input('PaymentMethod', sql.NVarChar(40), body.paymentMethod)
          .input('GhiChu', sql.NVarChar(500), delivery.ghiChu?.trim() || null)
          .query(`
            INSERT INTO public."DonHang" (
              "MaKH",
              "MaDiaChiGiao",
              "TrangThai",
              "TrangThaiThanhToan",
              "PhuongThucThanhToan",
              "GhiChu"
            )
            VALUES (
              @MaKH,
              @MaDiaChi,
              'Chờ xác nhận',
              'Chưa thanh toán',
              @PaymentMethod,
              @GhiChu
            )
           RETURNING "MaDH";`);

        maDH = orderResult.recordset[0].MaDH;

        for (const item of purchaseItems) {
          const lineTotal = item.giaBan * item.soLuong;
          purchaseTotal += lineTotal;

          const inserted = await new sql.Request(transaction)
            .input('MaDH', sql.Int, maDH)
            .input('MaSP', sql.Int, item.maSP)
            .input('SoLuong', sql.Int, item.soLuong)
            .input('DonGiaGoc', sql.Decimal(18, 2), item.pricing.originalPrice)
            .input('MaCTKM', sql.Int, item.pricing.ruleId)
            .input('DonGia', sql.Decimal(18, 2), item.giaBan).query(`
              INSERT INTO public."ChiTietDonHang" (
                "MaDH",
                "MaSP",
                "SoLuong",
                "DonGiaGoc",
                "DonGia","MaCTKM"
              )
              VALUES (
                @MaDH,
                @MaSP,
                @SoLuong,
                @DonGiaGoc,
                @DonGia,@MaCTKM
              ) RETURNING "MaCTDH"
            `);
          await reserveLine(
            transaction,
            'purchase',
            inserted.recordset[0].MaCTDH,
            item.maSP,
            item.soLuong,
          );
        }

        if (purchaseTotal > 0) {
          await new sql.Request(transaction)
            .input('MaDH', sql.Int, maDH)
            .input('SoTien', sql.Decimal(18, 2), purchaseTotal)
            .input('PhuongThuc', sql.NVarChar(40), body.paymentMethod).query(`
              INSERT INTO public."ThanhToan" (
                "MaDH",
                "LoaiThanhToan",
                "SoTien",
                "PhuongThuc",
                "TrangThai"
              )
              VALUES (
                @MaDH,
                'Mua hàng',
                @SoTien,
                @PhuongThuc,
                'Chờ thanh toán'
              )
            `);
        }
      }

      for (const item of rentalItems) {
        const start = item.ngayBatDauThue!;
        const end = item.ngayKetThucThue!;
        const days = Math.round(
          (this.validateDate(end).getTime() -
            this.validateDate(start).getTime()) /
            86400000,
        );

        const isPremium = item.goiThue === 'Cao cấp';
        let premiumFee = 0;

        if (isPremium) {
          const policyResult = await new sql.Request(transaction).query(`
      SELECT "PhiMacDinh"
      FROM public."ChinhSachDichVu"
      WHERE "TenDichVu" = 'Chăm sóc cây tại nơi thuê'
        AND "NhomDichVu" = 'Hậu mãi'
        AND "HinhThuc" = 'Thuê'
        AND "GoiApDung" = 'Cao cấp'
        AND "YeuCauGoiCoPhi" = 1
        AND "TrangThai" = 1
        AND "PhiMacDinh" > 0
        AND "HieuLucTu" <= CAST(LOCALTIMESTAMP(0) AS DATE)
        AND (
          "HieuLucDen" IS NULL
          OR "HieuLucDen" >= CAST(LOCALTIMESTAMP(0) AS DATE)
        ) ORDER BY "MaChinhSach" LIMIT 1 `);

          premiumFee = Number(policyResult.recordset[0]?.PhiMacDinh ?? 0);

          if (!Number.isFinite(premiumFee) || premiumFee <= 0) {
            throw new BadRequestException(
              'Gói Cao cấp chưa có mức phí hợp lệ trong chính sách dịch vụ',
            );
          }
        }

        const contractCode = `NHAI-${randomUUID()}`;
        const depositPerPlant = Math.round(item.giaTriCay * 1.5);
        const totalDeposit = depositPerPlant * item.soLuong;
        const rentalFee = item.giaThue * days * item.soLuong;

        const rentalResult = await new sql.Request(transaction)
          .input('MaKH', sql.Int, maKH)
          .input('MaDiaChi', sql.Int, maDiaChi)
          .input('Start', sql.Date, start)
          .input('End', sql.Date, end)
          .input('GoiThue', sql.NVarChar(30), item.goiThue)
          .input('XacNhanGoiCaoCap', sql.Bit, isPremium)
          .input('PhiGoiGoc', sql.Decimal(18, 2), premiumFee)
          .input(
            'GiamGiaGoi',
            sql.Decimal(18, 2),
            premiumFee - item.pricing.packageFee,
          )
          .input('Deposit', sql.Decimal(18, 2), totalDeposit)
          .input('Contract', sql.VarChar(60), contractCode)
          .input('GhiChu', sql.NVarChar(500), delivery.ghiChu?.trim() || null)
          .query(`
    INSERT INTO public."DonThue" (
      "MaKH",
      "MaDiaChiGiao",
      "NgayBatDau",
      "NgayKetThuc",
      "GoiThue",
      "XacNhanGoiCaoCap",
      "PhiGoiGoc",
      "GiamGiaGoi",
      "TienCocDuKien",
      "MaHopDong",
      "GhiChu"
    )
    VALUES (
      @MaKH,
      @MaDiaChi,
      @Start,
      @End,
      @GoiThue,
      @XacNhanGoiCaoCap,
      @PhiGoiGoc,
      @GiamGiaGoi,
      @Deposit,
      @Contract,
      @GhiChu
    )
   RETURNING "MaDT";`);

        const maDT = Number(rentalResult.recordset[0].MaDT);
        rentalIds.push(maDT);

        for (let index = 0; index < item.soLuong; index++) {
          const inserted = await new sql.Request(transaction)
            .input('MaDT', sql.Int, maDT)
            .input('MaSP', sql.Int, item.maSP)
            .input('GiaTriCay', sql.Decimal(18, 2), item.giaTriCay)
            .input('GiaThue', sql.Decimal(18, 2), item.giaThue)
            .input('GiaThueGoc', sql.Decimal(18, 2), item.pricing.originalPrice)
            .input('MaCTKM', sql.Int, item.pricing.ruleId)
            .input('TienCoc', sql.Decimal(18, 2), depositPerPlant).query(`
              INSERT INTO public."ChiTietDonThue" (
                "MaDT",
                "MaSP",
                "SoLuong",
                "GiaTriCayKhiGiao",
                "GiaThueGocTheoNgay",
                "GiaThueTheoNgay",
                "TienCoc","MaCTKM"
              )
              VALUES (
                @MaDT,
                @MaSP,
                1,
                @GiaTriCay,
                @GiaThueGoc,
                @GiaThue,
                @TienCoc,@MaCTKM
              ) RETURNING "MaCTDT"
            `);
          await reserveLine(
            transaction,
            'rental',
            inserted.recordset[0].MaCTDT,
            item.maSP,
            1,
          );
        }

        if (totalDeposit > 0) {
          await new sql.Request(transaction)
            .input('MaDT', sql.Int, maDT)
            .input('SoTien', sql.Decimal(18, 2), totalDeposit)
            .input('PhuongThuc', sql.NVarChar(40), body.paymentMethod).query(`
              INSERT INTO public."ThanhToan" (
                "MaDT",
                "LoaiThanhToan",
                "SoTien",
                "PhuongThuc",
                "TrangThai"
              )
              VALUES (
                @MaDT,
                'Đặt cọc',
                @SoTien,
                @PhuongThuc,
                'Chờ thanh toán'
              )
            `);
        }

        if (rentalFee > 0) {
          await new sql.Request(transaction)
            .input('MaDT', sql.Int, maDT)
            .input('SoTien', sql.Decimal(18, 2), rentalFee)
            .input('PhuongThuc', sql.NVarChar(40), body.paymentMethod).query(`
              INSERT INTO public."ThanhToan" (
                "MaDT",
                "LoaiThanhToan",
                "SoTien",
                "PhuongThuc",
                "TrangThai"
              )
              VALUES (
                @MaDT,
                'Tiền thuê',
                @SoTien,
                @PhuongThuc,
                'Chờ thanh toán'
              )
            `);
        }

        if (item.pricing.packageFee > 0) {
          await new sql.Request(transaction)
            .input('MaDT', sql.Int, maDT)
            .input('SoTien', sql.Decimal(18, 2), item.pricing.packageFee)
            .input('PhuongThuc', sql.NVarChar(40), body.paymentMethod).query(`
      INSERT INTO public."ThanhToan" (
        "MaDT",
        "LoaiThanhToan",
        "SoTien",
        "PhuongThuc",
        "TrangThai"
      )
      VALUES (
        @MaDT,
        'Dịch vụ',
        @SoTien,
        @PhuongThuc,
        'Chờ thanh toán'
      )
    `);
        }
      }

      await consumePromotion(
        transaction.client!,
        quoted.promotion,
        quoted.lines,
        maDH,
        rentalIds,
      );
      await transaction.commit();

      return {
        success: true,
        message: 'Đã tiếp nhận đơn đặt hàng',
        data: {
          maDH,
          maDTs: rentalIds,
          phuongThucThanhToan: body.paymentMethod,
          trangThai: 'Chờ xác nhận',
          trangThaiThanhToan: 'Chờ thanh toán',
          purchaseTotal,
        },
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  async myOrders(user: AuthenticatedUser) {
    const userId = Number(user.userId ?? user.MaNguoiDung ?? user.sub);

    const role = user.role ?? user.TenVaiTro;

    if (role !== 'Khách hàng') {
      throw new ForbiddenException('Chỉ khách hàng được xem đơn hàng của mình');
    }

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new ForbiddenException('Phiên đăng nhập không hợp lệ');
    }

    const customer = await this.database
      .getConnection()
      .request()
      .input('UserId', sql.Int, userId).query(`
      SELECT "MaKH"
      FROM public."KhachHang"
      WHERE "MaNguoiDung" = @UserId
    `);

    const maKH = customer.recordset[0]?.MaKH;

    if (!maKH) {
      throw new ForbiddenException('Không tìm thấy tài khoản khách hàng');
    }

    const purchases = await this.database
      .getConnection()
      .request()
      .input('MaKH', sql.Int, maKH).query(`
      SELECT
        DH."MaDH" AS "MaDon",
        'Mua' AS "LoaiDon",
        DH."NgayDat" AS "NgayTao",
        DH."TrangThai",
        DH."TrangThaiThanhToan",
        DH."PhuongThucThanhToan",
        DH."NgayGiaoThucTe",
        DH."NgayGiaoDuKien",
        DH."GhiChu",
        DH."PhiVanChuyen",
        COALESCE(
          (
            SELECT SUM(CT."SoLuong" * CT."DonGia")
            FROM public."ChiTietDonHang" CT
            WHERE CT."MaDH" = DH."MaDH"
          ),
          0
        ) - DH."GiamGiaDon" + DH."PhiVanChuyen"
          AS "TongTien",
        COALESCE(
          (
            SELECT SUM(
              CASE
                WHEN T."TrangThai" = 'Đã thanh toán'
                  AND T."LoaiThanhToan" = 'Mua hàng'
                THEN T."SoTien"
                WHEN T."TrangThai" = 'Đã thanh toán'
                  AND T."LoaiThanhToan" = 'Hoàn tiền'
                THEN -T."SoTien"
                ELSE 0
              END
            )
            FROM public."ThanhToan" T
            WHERE T."MaDH" = DH."MaDH"
          ),
          0
        ) AS "DaThanhToan",
        COALESCE(
          (
            SELECT SUM(CT."SoLuong")
            FROM public."ChiTietDonHang" CT
            WHERE CT."MaDH" = DH."MaDH"
          ),
          0
        ) AS "SoSanPham",
        CAST('' AS text) AS "SanPham",
        CAST(NULL AS varchar(30)) AS "GoiThue",
        CAST(NULL AS DATE) AS "NgayBatDauThue",
        CAST(NULL AS DATE) AS "NgayKetThucThue",
        CAST(NULL AS varchar(40)) AS "TrangThaiCoc",
        CAST(NULL AS varchar(40)) AS "TrangThaiQuyetToan"
      FROM public."DonHang" DH
      WHERE DH."MaKH" = @MaKH
      ORDER BY DH."NgayDat" DESC
    `);

    const rentals = await this.database
      .getConnection()
      .request()
      .input('MaKH', sql.Int, maKH).query(`
      SELECT
        DT."MaDT" AS "MaDon",
        'Thuê' AS "LoaiDon",
        DT."NgayTao",
        DT."TrangThai",
        CASE
          WHEN COALESCE(
            (
              SELECT SUM(T."SoTien")
              FROM public."ThanhToan" T
              WHERE T."MaDT" = DT."MaDT"
                AND T."LoaiThanhToan" IN (
                  'Đặt cọc',
                  'Tiền thuê',
                  'Dịch vụ'
                )
            ),
            0
          ) <= COALESCE(
            (
              SELECT SUM(T."SoTien")
              FROM public."ThanhToan" T
              WHERE T."MaDT" = DT."MaDT"
                AND T."TrangThai" = 'Đã thanh toán'
                AND T."LoaiThanhToan" IN (
                  'Đặt cọc',
                  'Tiền thuê',
                  'Dịch vụ'
                )
            ),
            0
          )
          THEN 'Đã thanh toán'
          WHEN EXISTS (
            SELECT 1
            FROM public."ThanhToan" T
            WHERE T."MaDT" = DT."MaDT"
              AND T."TrangThai" = 'Đã thanh toán'
              AND T."LoaiThanhToan" IN (
                'Đặt cọc',
                'Tiền thuê',
                'Dịch vụ'
              )
          )
          THEN 'Thanh toán một phần'
          ELSE 'Chưa thanh toán'
        END AS "TrangThaiThanhToan",
        (
          SELECT T."PhuongThuc"
          FROM public."ThanhToan" T
          WHERE T."MaDT" = DT."MaDT"
            AND T."LoaiThanhToan" IN (
              'Đặt cọc',
              'Tiền thuê',
              'Dịch vụ'
            )
          ORDER BY T."MaTT" DESC LIMIT 1 ) AS "PhuongThucThanhToan",
        DT."NgayGiaoThucTe",
        CAST(NULL AS timestamp) AS "NgayGiaoDuKien",
        DT."GhiChu",
        DT."PhiVanChuyen",
        COALESCE(
          (
            SELECT 
SUM(
  CT."SoLuong" * CT."GiaThueTheoNgay"
) * (CAST(DT."NgayKetThuc" AS date) - CAST(DT."NgayBatDau" AS date))

            FROM public."ChiTietDonThue" CT
            WHERE CT."MaDT" = DT."MaDT"
          ),
          0
        )
          + DT."TienCocDuKien"
          + DT."PhiGoiGoc"
          - DT."GiamGiaGoi"
          + DT."PhiVanChuyen"
          + DT."PhiKhac" AS "TongTien",
        COALESCE(
          (
            SELECT SUM(T."SoTien")
            FROM public."ThanhToan" T
            WHERE T."MaDT" = DT."MaDT"
              AND T."TrangThai" = 'Đã thanh toán'
              AND T."LoaiThanhToan" IN (
                'Đặt cọc',
                'Tiền thuê',
                'Dịch vụ'
              )
          ),
          0
        ) AS "DaThanhToan",
        COALESCE(
          (
            SELECT SUM(CT."SoLuong")
            FROM public."ChiTietDonThue" CT
            WHERE CT."MaDT" = DT."MaDT"
          ),
          0
        ) AS "SoSanPham",
        CAST('' AS text) AS "SanPham",
        DT."GoiThue",
        DT."NgayBatDau" AS "NgayBatDauThue",
        DT."NgayKetThuc" AS "NgayKetThucThue",
        DT."TrangThaiCoc",
        DT."TrangThaiQuyetToan"
      FROM public."DonThue" DT
      WHERE DT."MaKH" = @MaKH
      ORDER BY DT."NgayTao" DESC
    `);

    const data = [...purchases.recordset, ...rentals.recordset];

    for (const order of data) {
      const isPurchase = order.LoaiDon === 'Mua';

      const details = await this.database
        .getConnection()
        .request()
        .input('MaDon', sql.Int, order.MaDon)
        .query(
          isPurchase
            ? '\n            SELECT SP."TenSP", CT."SoLuong"\n            FROM public."ChiTietDonHang" CT\n            JOIN public."SanPham" SP\n              ON SP."MaSP" = CT."MaSP"\n            WHERE CT."MaDH" = @MaDon\n          '
            : '\n            SELECT SP."TenSP", CT."SoLuong"\n            FROM public."ChiTietDonThue" CT\n            JOIN public."SanPham" SP\n              ON SP."MaSP" = CT."MaSP"\n            WHERE CT."MaDT" = @MaDon\n          ',
        );

      order.SanPham = details.recordset
        .map((item) => `${item.TenSP} × ${item.SoLuong}`)
        .join(', ');
    }

    data.sort((a, b) => {
      const timeA = new Date(a.NgayTao).getTime();
      const timeB = new Date(b.NgayTao).getTime();

      return timeB - timeA;
    });

    return {
      success: true,
      data,
    };
  }
}
