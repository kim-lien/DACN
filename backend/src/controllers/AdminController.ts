import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { JwtGuard, CurrentUser } from '../guards/JwtGuard';
import { hash } from 'bcryptjs';
import { synchronizeStockAssets } from '../services/AssetInventory';
import {
  coordinatePair,
  dateValue,
  timestampValue,
} from '../services/WorkflowCommon';
import { pgTimestamp } from '../config/Postgres';

type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  ref?: string;
  min?: number;
  max?: number;
};
type Entity = {
  table: string;
  id: string;
  title: string;
  fields: Field[];
  readonly?: string[];
};
const f = (
  key: string,
  label: string,
  type = 'text',
  required = false,
  extra: Partial<Field> = {},
): Field => ({ key, label, type, required, ...extra });
const active = f('TrangThai', 'Đang hoạt động', 'checkbox');
const entities: Record<string, Entity> = {
  products: {
    table: 'SanPham',
    id: 'MaSP',
    title: 'Sản phẩm',
    fields: [
      f('TenSP', 'Tên sản phẩm', 'text', true),
      f('MaDM', 'Danh mục', 'number', true, { ref: 'categories' }),
      f('LoaiSanPham', 'Loại sản phẩm', 'select', true, {
        options: ['Bán', 'Thuê', 'Bán và thuê'],
      }),
      f('GiaBan', 'Giá bán', 'number'),
      f('GiaThueTheoNgay', 'Giá thuê/ngày', 'number'),
      f('GiaTriCay', 'Giá trị cây', 'number', true, { min: 1 }),
      f('HinhAnh', 'Đường dẫn ảnh'),
      f('MoTa', 'Mô tả', 'textarea'),
      f('HuongDanChamSoc', 'Hướng dẫn chăm sóc', 'textarea'),
      f('DuDieuKienBaoHanh', 'Đủ điều kiện bảo hành', 'checkbox'),
      f('NoiBat', 'Sản phẩm nổi bật', 'checkbox'),
      active,
    ],
  },
  categories: {
    table: 'DanhMuc',
    id: 'MaDM',
    title: 'Danh mục',
    fields: [
      f('TenDM', 'Tên danh mục', 'text', true),
      f('MoTa', 'Mô tả', 'textarea'),
      active,
    ],
  },
  warehouses: {
    table: 'Kho',
    id: 'MaKho',
    title: 'Kho hàng',
    fields: [
      f('TenKho', 'Tên kho', 'text', true),
      f('DiaChi', 'Địa chỉ', 'text', true),
      f('KinhDo', 'Kinh độ', 'number', false, { min: -180, max: 180 }),
      f('ViDo', 'Vĩ độ', 'number', false, { min: -90, max: 90 }),
      active,
    ],
  },
  inventory: {
    table: 'TonKho',
    id: 'MaTonKho',
    title: 'Tồn kho',
    readonly: [
      'SoLuongDangThue',
      'SoLuongGiuCho',
      'SoLuongBaoDuong',
      'SoLuongKhaDung',
    ],
    fields: [
      f('MaKho', 'Kho', 'number', true, { ref: 'warehouses' }),
      f('MaSP', 'Sản phẩm', 'number', true, { ref: 'products' }),
      f('SoLuongTon', 'Tổng số cây trong kho', 'number', true),
    ],
  },
  promotions: {
    table: 'KhuyenMai',
    id: 'MaKM',
    title: 'Chương trình khuyến mãi',
    fields: [
      f('TenKM', 'Tên chương trình', 'text', true),
      f('MaApDung', 'Mã áp dụng (tùy chọn)'),
      f('LoaiKM', 'Loại', 'select', true, {
        options: ['Giảm giá', 'Giảm giá nhanh', 'Lễ Tết'],
      }),
      f('NgayBatDau', 'Bắt đầu', 'datetime-local', true),
      f('NgayKetThuc', 'Kết thúc', 'datetime-local', true),
      f('SoLuotToiDa', 'Số lượt tối đa', 'number', false, { min: 1 }),
      f('MoTa', 'Mô tả', 'textarea'),
      active,
    ],
  },
  'promotion-rules': {
    table: 'ChiTietKhuyenMai',
    id: 'MaCTKM',
    title: 'Ưu đãi theo sản phẩm và dịch vụ',
    readonly: ['SoLuongDaDung'],
    fields: [
      f('MaKM', 'Chương trình', 'number', true, { ref: 'promotions' }),
      f('DoiTuong', 'Áp dụng cho', 'select', true, {
        options: ['Mua cây', 'Thuê cây', 'Dịch vụ'],
      }),
      f('MaSP', 'Sản phẩm', 'number', false, { ref: 'products' }),
      f('MaChinhSach', 'Chính sách dịch vụ', 'number', false, {
        ref: 'services',
      }),
      f(
        'PhanTramGiam',
        'Phần trăm giảm (nhập một trong hai)',
        'number',
        false,
        { min: 0.01, max: 100 },
      ),
      f('GiaKhuyenMai', 'Giá ưu đãi (nhập một trong hai)', 'number'),
      f('SoLuongGioiHan', 'Số lượng tối đa', 'number', false, { min: 1 }),
    ],
  },
  services: {
    table: 'ChinhSachDichVu',
    id: 'MaChinhSach',
    title: 'Chính sách dịch vụ',
    fields: [
      f('TenDichVu', 'Tên dịch vụ', 'text', true),
      f('NhomDichVu', 'Nhóm', 'select', true, {
        options: ['Hậu mãi', 'Bảo hành', 'Đổi trả'],
      }),
      f('HinhThuc', 'Hình thức', 'select', true, { options: ['Mua', 'Thuê'] }),
      f('GoiApDung', 'Gói áp dụng', 'select', true, {
        options: ['Tất cả', 'Cơ bản', 'Cao cấp'],
      }),
      f('SoNgayToiDa', 'Số ngày tối đa', 'number', true, { min: 1, max: 30 }),
      f('SoGioToiDa', 'SLA xử lý (giờ)', 'number', false, { min: 1, max: 720 }),
      f('PhiMacDinh', 'Phí mặc định', 'number', true),
      f('YeuCauGoiCoPhi', 'Yêu cầu gói có phí', 'checkbox'),
      f('YeuCauCayGiaTriCao', 'Yêu cầu cây giá trị cao', 'checkbox'),
      f('HieuLucTu', 'Hiệu lực từ', 'date', true),
      f('HieuLucDen', 'Hiệu lực đến', 'date'),
      f('MoTaDieuKien', 'Điều kiện', 'textarea'),
      active,
    ],
  },
  customers: {
    table: 'NguoiDung',
    id: 'MaNguoiDung',
    title: 'Khách hàng',
    fields: [
      f('HoTen', 'Họ tên', 'text', true),
      f('Email', 'Email', 'email', true),
      f('SDT', 'Điện thoại'),
      active,
    ],
  },
  staff: {
    table: 'NguoiDung',
    id: 'MaNguoiDung',
    title: 'Nhân viên',
    fields: [
      f('HoTen', 'Họ tên', 'text', true),
      f('Email', 'Email', 'email', true),
      f('SDT', 'Điện thoại'),
      active,
    ],
  },
};
entities['delivery-staff'] = {
  ...entities.staff,
  title: 'Nhân viên giao nhận',
};
const accountSections = ['customers', 'staff', 'delivery-staff'];
function accountRole(section: string) {
  return section === 'staff'
    ? 'Nhân viên'
    : section === 'delivery-staff'
      ? 'Nhân viên giao nhận'
      : 'Khách hàng';
}
@Controller('admin/manage')
@UseGuards(JwtGuard)
export class AdminController {
  constructor(private readonly db: DatabaseConfig) {}
  private authorize(user: CurrentUser) {
    if (user.role !== 'Quản trị viên') throw new ForbiddenException();
  }
  private entity(section: string) {
    const e = entities[section];
    if (!e) throw new BadRequestException('Danh mục không hợp lệ');
    return e;
  }
  @Get('reports')
  async reports(@Req() req: { user: CurrentUser }) {
    this.authorize(req.user);
    const c = this.db.getConnection().native;
    const revenue = (
      await c.query(
        `SELECT to_char("ThoiGian",'YYYY-MM') AS "Thang",SUM(CASE WHEN "LoaiThanhToan" IN ('Hoàn cọc','Hoàn tiền') THEN -"SoTien" ELSE "SoTien" END) AS "DongTienRong",SUM(CASE WHEN "LoaiThanhToan" IN ('Mua hàng','Tiền thuê','Dịch vụ','Bồi thường') THEN "SoTien" ELSE 0 END) AS "DoanhThu" FROM public."ThanhToan" WHERE "TrangThai"='Đã thanh toán' GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
      )
    ).rows;
    const stock = (
      await c.query(
        `SELECT * FROM public."vwTonKho" WHERE "SoLuongKhaDung"<=5 ORDER BY "SoLuongKhaDung","MaTonKho" LIMIT 30`,
      )
    ).rows;
    const tickets = (
      await c.query(
        `SELECT "TrangThai",COUNT(*)::int AS "SoLuong" FROM public."YeuCauHauMai" GROUP BY "TrangThai"`,
      )
    ).rows;
    return { revenue, stock, tickets };
  }
  @Get(':section')
  async list(
    @Req() req: { user: CurrentUser },
    @Param('section') section: string,
    @Query('q') search = '',
    @Query('page') page = '1',
  ) {
    this.authorize(req.user);
    const e = this.entity(section),
      c = this.db.getConnection().native;
    const p = Number(page);
    if (!Number.isSafeInteger(p) || p < 1 || search.length > 150)
      throw new BadRequestException('Bộ lọc không hợp lệ');
    const account = accountSections.includes(section),
      columns = [e.id, ...e.fields.map((x) => x.key), ...(e.readonly ?? [])];
    const where = account
      ? `AND t."MaVaiTro"=(SELECT "MaVaiTro" FROM public."VaiTro" WHERE "TenVaiTro"=$2)`
      : '';
    const args: unknown[] = ['%' + search + '%'];
    if (account) args.push(accountRole(section));
    const predicate = `WHERE concat_ws(' ',${columns.map((k) => `t."${k}"::text`).join(',')}) ILIKE $1 ${where}`;
    const count = Number(
      (
        await c.query(
          `SELECT count(*) AS n FROM public."${e.table}" t ${predicate}`,
          args,
        )
      ).rows[0].n,
    );
    const rows = (
      await c.query(
        `SELECT ${columns.map((k) => `t."${k}"`).join(',')} FROM public."${e.table}" t ${predicate} ORDER BY t."${e.id}" DESC LIMIT 20 OFFSET $${args.length + 1}`,
        [...args, (p - 1) * 20],
      )
    ).rows;
    const refs: Record<string, unknown[]> = {};
    for (const field of e.fields)
      if (field.ref) {
        const r = entities[field.ref];
        refs[field.ref] = (
          await c.query(
            `SELECT "${r.id}" AS value,"${r.fields[0].key}" AS label FROM public."${r.table}" ORDER BY "${r.id}"`,
          )
        ).rows;
      }
    const fields = account
      ? [
          ...e.fields,
          f('TenDangNhap', 'Tên đăng nhập', 'text', true),
          f('MatKhauMoi', 'Mật khẩu (tạo mới: tối thiểu 10 ký tự)', 'password'),
        ]
      : e.fields;
    return {
      title: e.title,
      id: e.id,
      fields,
      readonly: e.readonly ?? [],
      rows,
      count,
      page: p,
      refs,
    };
  }
  @Post(':section')
  create(
    @Req() req: { user: CurrentUser },
    @Param('section') section: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.save(req.user, section, null, body);
  }
  @Patch(':section/:id')
  update(
    @Req() req: { user: CurrentUser },
    @Param('section') section: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Record<string, unknown>,
  ) {
    return this.save(req.user, section, id, body);
  }
  private async save(
    user: CurrentUser,
    section: string,
    id: number | null,
    body: Record<string, unknown>,
  ) {
    this.authorize(user);
    const e = this.entity(section),
      account = accountSections.includes(section);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new BadRequestException('Dữ liệu không hợp lệ');
    const allowed = [
      ...e.fields.map((x) => x.key),
      'reason',
      ...(account ? ['TenDangNhap', 'MatKhauMoi'] : []),
    ];
    if (Object.keys(body).some((key) => !allowed.includes(key)))
      throw new BadRequestException('Có trường không được phép sửa');
    const values: Record<string, unknown> = {};
    for (const field of e.fields) {
      let value = body[field.key];
      if (value === undefined) {
        if (!id && field.required)
          throw new BadRequestException('Thiếu ' + field.label);
        continue;
      }
      if (value === '' || value === null) {
        if (field.required)
          throw new BadRequestException('Thiếu ' + field.label);
        if (field.type === 'checkbox')
          throw new BadRequestException(field.label + ' không hợp lệ');
        values[field.key] = null;
        continue;
      }
      if (field.type === 'number') {
        value = Number(value);
        if (
          !Number.isFinite(value as number) ||
          (value as number) < (field.min ?? 0) ||
          (value as number) > (field.max ?? 1e12) ||
          ((field.ref ||
            ['SoLuongTon', 'SoNgayToiDa', 'SoGioToiDa', 'SoLuotToiDa'].includes(
              field.key,
            )) &&
            !Number.isSafeInteger(value))
        )
          throw new BadRequestException(field.label + ' không hợp lệ');
      } else if (field.type === 'checkbox') {
        if (![0, 1, true, false].includes(value as number))
          throw new BadRequestException(field.label + ' không hợp lệ');
        value = Number(value);
      } else {
        if (
          typeof value !== 'string' ||
          value.length >
            (field.type === 'textarea'
              ? 5000
              : field.key === 'HinhAnh'
                ? 500
                : 150)
        )
          throw new BadRequestException(field.label + ' không hợp lệ');
        value = value.trim();
        if (field.required && !value)
          throw new BadRequestException('Thiếu ' + field.label);
        if (field.options && !field.options.includes(String(value)))
          throw new BadRequestException(field.label + ' không hợp lệ');
        if (
          field.type === 'email' &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))
        )
          throw new BadRequestException('Email không hợp lệ');
        if (field.type === 'date') value = dateValue(value);
        if (field.type === 'datetime-local')
          value = pgTimestamp(timestampValue(value));
      }
      values[field.key] = value;
    }
    if (!Object.keys(values).length)
      throw new BadRequestException('Không có thay đổi');
    const c = await this.db.getConnection().native.connect();
    try {
      await c.query('BEGIN');
      let before: Record<string, unknown> | undefined;
      if (id) {
        before = (
          await c.query(
            `SELECT * FROM public."${e.table}" WHERE "${e.id}"=$1 FOR UPDATE`,
            [id],
          )
        ).rows[0];
        if (!before) throw new BadRequestException('Không tìm thấy bản ghi');
      }
      if (
        section === 'inventory' &&
        before &&
        ['MaSP', 'MaKho'].some(
          (key) =>
            values[key] !== undefined &&
            Number(values[key]) !== Number(before[key]),
        )
      ) {
        const linked = await c.query(
          `SELECT 1 WHERE EXISTS(SELECT 1 FROM public."CayTrongKho" WHERE "MaTonKho"=$1) OR EXISTS(SELECT 1 FROM public."PhanBoTonKho" WHERE "MaTonKho"=$1)`,
          [id],
        );
        if (linked.rowCount)
          throw new BadRequestException(
            'Sản phẩm và kho không được đổi sau khi đã phát sinh mã cây hoặc giao dịch; hãy tạo dòng tồn kho riêng',
          );
      }
      if (account) {
        const role = (
          await c.query(
            `SELECT "MaVaiTro" FROM public."VaiTro" WHERE "TenVaiTro"=$1`,
            [accountRole(section)],
          )
        ).rows[0].MaVaiTro;
        if (before && before.MaVaiTro !== role) throw new ForbiddenException();
        if (!id) {
          if (
            typeof body.TenDangNhap !== 'string' ||
            !/^\w{3,50}$/.test(body.TenDangNhap) ||
            typeof body.MatKhauMoi !== 'string' ||
            body.MatKhauMoi.length < 10
          )
            throw new BadRequestException(
              'Cần tên đăng nhập và mật khẩu ít nhất 10 ký tự',
            );
          values.TenDangNhap = body.TenDangNhap.toLowerCase();
          values.MaVaiTro = role;
        }
        if (body.MatKhauMoi) {
          if (
            typeof body.MatKhauMoi !== 'string' ||
            body.MatKhauMoi.length < 10 ||
            body.MatKhauMoi.length > 72
          )
            throw new BadRequestException('Mật khẩu cần 10–72 ký tự');
          values.MatKhau = await hash(body.MatKhauMoi, 12);
          if (before) values.PhienBanToken = Number(before.PhienBanToken) + 1;
        }
      }
      if (section === 'inventory') {
        if (
          typeof body.reason !== 'string' ||
          !body.reason.trim() ||
          body.reason.length > 500
        )
          throw new BadRequestException('Cần lý do điều chỉnh kho');
        if (
          before &&
          ((values.MaKho !== undefined && values.MaKho !== before.MaKho) ||
            (values.MaSP !== undefined && values.MaSP !== before.MaSP))
        )
          throw new BadRequestException(
            'Không đổi kho hoặc sản phẩm của dòng tồn kho đã tạo',
          );
        if (
          before &&
          Number(values.SoLuongTon ?? before.SoLuongTon) <
            Number(before.SoLuongDangThue) +
              Number(before.SoLuongGiuCho) +
              Number(before.SoLuongBaoDuong)
        )
          throw new BadRequestException(
            'Tổng kho phải đủ số đang thuê và giữ chỗ',
          );
      }
      if (section === 'warehouses')
        coordinatePair(
          values.KinhDo ?? before?.KinhDo,
          values.ViDo ?? before?.ViDo,
        );
      const keys = Object.keys(values),
        args = Object.values(values);
      const result = id
        ? await c.query(
            `UPDATE public."${e.table}" SET ${keys.map((k, i) => `"${k}"=$${i + 1}`).join(',')} WHERE "${e.id}"=$${args.length + 1} RETURNING "${e.id}"`,
            [...args, id],
          )
        : await c.query(
            `INSERT INTO public."${e.table}"(${keys.map((k) => `"${k}"`).join(',')}) VALUES(${args.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING "${e.id}"`,
            args,
          );
      const savedId = result.rows[0][e.id];
      if (account && !id)
        await c.query(
          section !== 'customers'
            ? `INSERT INTO public."NhanVien"("MaNguoiDung") VALUES($1)`
            : `INSERT INTO public."KhachHang"("MaNguoiDung") VALUES($1)`,
          [savedId],
        );
      if (
        ['staff', 'delivery-staff'].includes(section) &&
        values.TrangThai !== undefined
      )
        await c.query(
          `UPDATE public."NhanVien" SET "TrangThai"=$1 WHERE "MaNguoiDung"=$2`,
          [values.TrangThai, savedId],
        );
      if (section === 'inventory') await synchronizeStockAssets(c, savedId);
      const { MatKhau: _, ...safe } = values;
      await c.query(
        `INSERT INTO public."NhatKyQuanTri"("MaNguoiDung","DoiTuong","MaDoiTuong","ThaoTac","DuLieu") VALUES($1,$2,$3,$4,$5::jsonb)`,
        [
          user.sub,
          e.table,
          savedId,
          id ? 'Cập nhật' : 'Tạo mới',
          JSON.stringify({ changes: safe, reason: body.reason }),
        ],
      );
      await c.query('COMMIT');
      return { success: true, id: savedId };
    } catch (error) {
      await c.query('ROLLBACK');
      const code = (error as { code?: string }).code;
      if (code?.startsWith('23') || code?.startsWith('22'))
        throw new BadRequestException(
          'Dữ liệu trùng, sai điều kiện hoặc đang được liên kết. Kiểm tra giá, ngày và mã tham chiếu.',
        );
      throw error;
    } finally {
      c.release();
    }
  }
}
