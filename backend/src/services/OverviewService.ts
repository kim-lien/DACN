import { dashboardCounts } from './DashboardCounts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import {
  dateValue,
  history,
  idValue,
  notify,
  requireRoles,
  roles,
  transaction,
  rentalForUser,
} from './WorkflowCommon';
@Injectable()
export class OverviewService {
  constructor(private readonly db: DatabaseConfig) {}
  async dashboard(user: CurrentUser) {
    const c = this.db.getConnection().native;
    const counts = (
      await c.query(
        `SELECT (SELECT count(*)::int FROM public."KhachHang") AS customers,(SELECT count(*)::int FROM public."NhanVien" WHERE "TrangThai"=1) AS employees,(SELECT count(*)::int FROM public."SanPham" WHERE "TrangThai"=1) AS products,(SELECT count(*)::int FROM public."DonHang" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND "MaNV"=$2) OR ($1='Khách hàng' AND "MaKH"=$3))) AS purchases,(SELECT count(*)::int FROM public."DonThue" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND "MaNV"=$2) OR ($1='Khách hàng' AND "MaKH"=$3))) AS rentals,(SELECT count(*)::int FROM public."YeuCauHauMai" WHERE "TrangThai" NOT IN('Đã đóng','Đã hủy','Từ chối') AND ($1='Quản trị viên' OR ($1='Nhân viên' AND "MaNVXuLy"=$2) OR ($1='Khách hàng' AND "MaKH"=$3))) AS tickets`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows[0];
    const tasks = (
      await c.query(
        `SELECT g.*,n."HoTen" AS "TenNhanVien" FROM public."CongViecGiaoNhan" g JOIN public."NhanVien" nv ON nv."MaNV"=g."MaNV" JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" WHERE ($1='Quản trị viên' OR ($1='Nhân viên giao nhận' AND g."MaNV"=$2)) AND g."TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện') ORDER BY g."NgayHen" LIMIT 15`,
        [user.role, user.maNV],
      )
    ).rows;
    const care = (
      await c.query(
        `SELECT l.*,c."MaDinhDanh" FROM public."LichChamSoc" l JOIN public."CayTrongKho" c ON c."MaCay"=l."MaCay" LEFT JOIN public."DonThue" d ON d."MaDT"=l."MaDT" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND d."MaKH"=$3)) AND l."TrangThai" NOT IN('Hoàn tất','Đã hủy') ORDER BY l."NgayHen" LIMIT 15`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows;
    const appointments = (
      await c.query(
        `SELECT l.*,y."TieuDe" FROM public."LichHenChamSoc" l JOIN public."YeuCauHauMai" y ON y."MaYC"=l."MaYC" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND y."MaKH"=$3)) AND l."TrangThai" NOT IN('Hoàn tất','Đã hủy') ORDER BY l."NgayHen" LIMIT 100`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows;
    const expiring = (
      await c.query(
        `SELECT d."MaDT",d."NgayKetThuc",d."TrangThai",n."HoTen" AS "TenKhachHang" FROM public."DonThue" d JOIN public."KhachHang" k ON k."MaKH"=d."MaKH" JOIN public."NguoiDung" n ON n."MaNguoiDung"=k."MaNguoiDung" WHERE d."TrangThai" IN('Đang thuê','Chờ trả cây') AND d."NgayKetThuc"<=CURRENT_DATE+7 AND ($1='Quản trị viên' OR ($1='Nhân viên' AND d."MaNV"=$2) OR ($1='Khách hàng' AND d."MaKH"=$3)) ORDER BY d."NgayKetThuc" LIMIT 50`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows;
    const personal = await dashboardCounts(c, user);
    const stock =
      user.role === roles.admin
        ? (
            await c.query(
              `SELECT COALESCE(SUM("SoLuongKhaDung"),0) AS available,COALESCE(SUM("SoLuongDangThue"),0) AS rented,COALESCE(SUM("SoLuongBaoDuong"),0) AS maintenance,COALESCE(SUM("SoLuongGiuCho"),0) AS reserved FROM public."vwTonKho"`,
            )
          ).rows[0]
        : null;
    return {
      counts:
        user.role === roles.admin
          ? counts
          : {
              purchases: counts.purchases,
              rentals: counts.rentals,
              tickets: counts.tickets,
            },
      personal,
      stock,
      expiring,
      care,
      tasks,
      appointments,
    };
  }
  async employees(user: CurrentUser) {
    requireRoles(user, roles.admin);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT nv."MaNV",n."HoTen",r."TenVaiTro",(SELECT count(*)::int FROM public."CongViecGiaoNhan" g WHERE g."MaNV"=nv."MaNV" AND g."TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện'))+(SELECT count(*)::int FROM public."LichChamSoc" l WHERE l."MaNV"=nv."MaNV" AND l."TrangThai" NOT IN('Hoàn tất','Đã hủy')) AS "DangPhuTrach" FROM public."NhanVien" nv JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" WHERE nv."TrangThai"=1 AND n."TrangThai"=1 AND r."TenVaiTro" IN('Nhân viên','Nhân viên giao nhận') ORDER BY n."HoTen"`,
        )
    ).rows;
  }
  async orders(user: CurrentUser) {
    requireRoles(user, roles.admin, roles.staff);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT d.*,n."HoTen" AS "TenKhachHang",dc."DiaChiChiTiet",dc."TinhThanh",dc."KinhDo",dc."ViDo",COALESCE((SELECT SUM("ThanhTien") FROM public."ChiTietDonHang" WHERE "MaDH"=d."MaDH"),0)-d."GiamGiaDon"+d."PhiVanChuyen" AS "TongTien" FROM public."DonHang" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" JOIN public."NguoiDung" n ON n."MaNguoiDung"=kh."MaNguoiDung" JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" WHERE ($1='Quản trị viên' OR d."MaNV"=$2) ORDER BY d."MaDH" DESC LIMIT 300`,
          [user.role, user.maNV],
        )
    ).rows;
  }
  async assignOrder(user: CurrentUser, id: number, workerId: number) {
    requireRoles(user, roles.admin);
    return transaction(this.db.getConnection().native, async (c) => {
      const order = (
        await c.query(
          `SELECT * FROM public."DonHang" WHERE "MaDH"=$1 FOR UPDATE`,
          [id],
        )
      ).rows[0];
      if (!order || ['Đã giao', 'Đã hủy'].includes(order.TrangThai))
        throw new BadRequestException('Đơn đã kết thúc hoặc không tồn tại');
      const worker = (
        await c.query(
          `SELECT nv."MaNguoiDung" FROM public."NhanVien" nv JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" WHERE nv."MaNV"=$1 AND nv."TrangThai"=1 AND n."TrangThai"=1 AND r."TenVaiTro"='Nhân viên'`,
          [idValue(workerId)],
        )
      ).rows[0];
      if (!worker)
        throw new BadRequestException('Chọn nhân viên xử lý đang hoạt động');
      await c.query(
        `UPDATE public."DonHang" SET "MaNV"=$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaDH"=$2`,
        [workerId, id],
      );
      await history(c, user, 'DonHang', id, 'Phân công xử lý', {
        maNV: workerId,
      });
      await notify(
        c,
        worker.MaNguoiDung,
        'Đơn mua được phân công',
        '#' + id,
        '/staff/orders',
        'purchase-assigned-' + id + '-' + workerId,
      );
      return { success: true };
    });
  }
  async rentals(user: CurrentUser) {
    requireRoles(user, roles.admin, roles.staff, roles.customer);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT d.*,n."HoTen" AS "TenKhachHang",dc."DiaChiChiTiet",dc."TinhThanh",dc."KinhDo",dc."ViDo",(SELECT string_agg(concat_ws(' ',ct."MaCayThucTe",p."TenSP"),', ') FROM public."ChiTietDonThue" ct JOIN public."SanPham" p ON p."MaSP"=ct."MaSP" WHERE ct."MaDT"=d."MaDT") AS "Cay",GREATEST(0,d."NgayKetThuc"-CURRENT_DATE) AS "SoNgayConLai",(d."NgayKetThuc"<CURRENT_DATE AND d."TrangThai" IN('Đang thuê','Chờ trả cây')) AS "QuaHan" FROM public."DonThue" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" JOIN public."NguoiDung" n ON n."MaNguoiDung"=kh."MaNguoiDung" JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND d."MaNV"=$2) OR ($1='Khách hàng' AND d."MaKH"=$3)) ORDER BY d."MaDT" DESC LIMIT 300`,
          [user.role, user.maNV, user.maKH],
        )
    ).rows;
  }
  async rentalDetail(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native,
      order = await rentalForUser(c, user, id);
    const items = (
      await c.query(
        `SELECT ct.*,p."TenSP",p."HinhAnh",c."MaCay",CASE WHEN c."MaCTDT"=ct."MaCTDT" THEN c."TrangThai" ELSE NULL END AS "TrangThaiCay",CASE WHEN c."MaCTDT"=ct."MaCTDT" THEN c."TinhTrang" ELSE COALESCE(ct."TinhTrangKhiTra",ct."TinhTrangKhiGiao") END AS "TinhTrangHienTai" FROM public."ChiTietDonThue" ct JOIN public."SanPham" p ON p."MaSP"=ct."MaSP" LEFT JOIN public."CayTrongKho" c ON c."MaDinhDanh"=ct."MaCayThucTe" WHERE ct."MaDT"=$1 ORDER BY ct."MaCTDT"`,
        [id],
      )
    ).rows;
    const events = (
      await c.query(
        `SELECT l.*,n."HoTen" FROM public."LichSuNghiepVu" l LEFT JOIN public."NguoiDung" n ON n."MaNguoiDung"=l."MaNguoiDung" WHERE l."DoiTuong"='DonThue' AND l."MaDoiTuong"=$1 ORDER BY l."MaLichSu" DESC LIMIT 100`,
        [id],
      )
    ).rows;
    return { order, items, history: events };
  }
  async rentalAddresses(user: CurrentUser, id: number) {
    requireRoles(user, roles.admin);
    const c = this.db.getConnection().native,
      d = await rentalForUser(c, user, id);
    return (
      await c.query(
        `SELECT dc."MaDiaChi",dc."DiaChiChiTiet",dc."TinhThanh",dc."KinhDo",dc."ViDo" FROM public."DiaChi" dc JOIN public."KhachHang" kh ON kh."MaNguoiDung"=dc."MaNguoiDung" WHERE kh."MaKH"=$1 AND dc."LaBanSaoDonHang"=0 ORDER BY dc."MaDiaChi"`,
        [d.MaKH],
      )
    ).rows;
  }
  async orderDetail(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native;
    const order = (
      await c.query(
        `SELECT d.*,dc."DiaChiChiTiet",dc."TenNguoiNhan",dc."SDT",dc."TinhThanh",dc."KinhDo",dc."ViDo" FROM public."DonHang" d JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" WHERE d."MaDH"=$1`,
        [id],
      )
    ).rows[0];
    if (!order) throw new NotFoundException('Không tìm thấy đơn mua');
    if (
      user.role !== roles.admin &&
      !(user.role === roles.customer && order.MaKH === user.maKH) &&
      !(user.role === roles.staff && order.MaNV === user.maNV && user.maNV)
    )
      throw new ForbiddenException();
    return {
      order,
      items: (
        await c.query(
          `SELECT ct.*,p."TenSP",p."HinhAnh" FROM public."ChiTietDonHang" ct JOIN public."SanPham" p ON p."MaSP"=ct."MaSP" WHERE ct."MaDH"=$1 ORDER BY ct."MaCTDH"`,
          [id],
        )
      ).rows,
      history: (
        await c.query(
          `SELECT l.*,n."HoTen" FROM public."LichSuNghiepVu" l LEFT JOIN public."NguoiDung" n ON n."MaNguoiDung"=l."MaNguoiDung" WHERE l."DoiTuong"='DonHang' AND l."MaDoiTuong"=$1 ORDER BY l."MaLichSu" DESC LIMIT 100`,
          [id],
        )
      ).rows,
    };
  }
  async report(user: CurrentUser, from?: string, to?: string) {
    requireRoles(user, roles.admin);
    const end = to
        ? dateValue(to)
        : new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date()),
      start = from ? dateValue(from) : end.slice(0, 4) + '-01-01';
    if (start > end || (Date.parse(end) - Date.parse(start)) / 86400000 > 3660)
      throw new BadRequestException('Khoảng báo cáo không hợp lệ');
    const c = this.db.getConnection().native;
    const monthly = (
      await c.query(
        `SELECT to_char("ThoiGian",'YYYY-MM') AS "Thang",SUM(CASE WHEN "MaDH" IS NOT NULL AND "LoaiThanhToan"='Mua hàng' THEN "SoTien" WHEN "MaDH" IS NOT NULL AND "LoaiThanhToan"='Hoàn tiền' THEN -"SoTien" ELSE 0 END) AS "DoanhThuBan",SUM(CASE WHEN "MaDT" IS NOT NULL AND "LoaiThanhToan" IN('Tiền thuê','Dịch vụ','Bồi thường') THEN "SoTien" WHEN "MaDT" IS NOT NULL AND "LoaiThanhToan"='Hoàn tiền' THEN -"SoTien" ELSE 0 END) AS "DoanhThuThue",SUM(CASE WHEN "LoaiThanhToan" IN('Hoàn cọc','Hoàn tiền') THEN -"SoTien" ELSE "SoTien" END) AS "DongTienRong" FROM public."ThanhToan" WHERE "TrangThai"='Đã thanh toán' AND "ThoiGian"::date BETWEEN $1::date AND $2::date GROUP BY 1 ORDER BY 1`,
        [start, end],
      )
    ).rows;
    const counts = (
      await c.query(
        `SELECT (SELECT count(*)::int FROM public."DonHang" WHERE "NgayDat"::date BETWEEN $1::date AND $2::date) AS "DonMua",(SELECT count(*)::int FROM public."DonThue" WHERE "NgayTao"::date BETWEEN $1::date AND $2::date) AS "DonThue",(SELECT count(*)::int FROM public."LichChamSoc" WHERE "TrangThai"='Hoàn tất' AND "NgayHoanTat"::date BETWEEN $1::date AND $2::date) AS "ChamSocHoanTat",(SELECT count(*)::int FROM public."LichChamSoc" WHERE "TrangThai" NOT IN('Hoàn tất','Đã hủy') AND "NgayHen"<LOCALTIMESTAMP(0)) AS "ChamSocQuaHan",(SELECT count(*)::int FROM public."CongViecGiaoNhan" WHERE "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện') AND "NgayHen"<LOCALTIMESTAMP(0)) AS "GiaoNhanQuaHan",(SELECT COALESCE(SUM("SoLuongDangThue"),0) FROM public."TonKho") AS "CayDangThue",(SELECT COALESCE(SUM("SoLuongTon"),0) FROM public."TonKho") AS "TongCay"`,
        [start, end],
      )
    ).rows[0];
    counts.TyLeSuDung =
      Number(counts.TongCay) > 0
        ? Math.round(
            (Number(counts.CayDangThue) * 10000) / Number(counts.TongCay),
          ) / 100
        : 0;
    const regions = (
      await c.query(
        `SELECT dc."TinhThanh" AS "KhuVuc",COUNT(DISTINCT d."MaDT")::int AS "SoDonThue",COUNT(ct."MaCTDT")::int AS "SoCay" FROM public."DonThue" d JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" JOIN public."ChiTietDonThue" ct ON ct."MaDT"=d."MaDT" WHERE d."TrangThai" IN('Đang thuê','Chờ trả cây') GROUP BY dc."TinhThanh" ORDER BY "SoCay" DESC`,
      )
    ).rows;
    const tickets = (
      await c.query(
        `SELECT y."NhomYeuCau",y."TrangThai",COUNT(*)::int AS "SoLuong",SUM(CASE WHEN s."QuaHanPhanHoi"=1 OR s."QuaHanXuLy"=1 THEN 1 ELSE 0 END)::int AS "QuaHan" FROM public."YeuCauHauMai" y JOIN public."vwSLAYeuCau" s ON s."MaYC"=y."MaYC" WHERE y."NgayTao"::date BETWEEN $1::date AND $2::date GROUP BY y."NhomYeuCau",y."TrangThai"`,
        [start, end],
      )
    ).rows;
    return { from: start, to: end, counts, monthly, regions, tickets };
  }
  async csv(user: CurrentUser, kind: string, from?: string, to?: string) {
    const report = await this.report(user, from, to);
    const rows =
      kind === 'regions'
        ? report.regions
        : kind === 'tickets'
          ? report.tickets
          : kind === 'summary'
            ? [report.counts]
            : report.monthly;
    const columns = rows.length
      ? Object.keys(rows[0])
      : ['Thang', 'DoanhThuBan', 'DoanhThuThue', 'DongTienRong'];
    const escape = (value: unknown) => {
      let s =
        value === null || value === undefined
          ? ''
          : typeof value === 'object'
            ? JSON.stringify(value)
            : typeof value === 'string'
              ? value
              : typeof value === 'number' ||
                  typeof value === 'boolean' ||
                  typeof value === 'bigint'
                ? value.toString()
                : '';
      if (/^[=+@\t\r-]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return (
      '\uFEFF' +
      [columns, ...rows.map((r) => columns.map((k) => r[k]))]
        .map((row) => row.map(escape).join(','))
        .join('\r\n')
    );
  }
}
