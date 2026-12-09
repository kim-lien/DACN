import { relocateRental, updateAddressCoordinates } from './RentalLocations';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import {
  coordinatePair,
  idValue,
  roles,
  requireRoles,
  textValue,
  transaction,
} from './WorkflowCommon';
type Point = {
  id: string;
  maDH?: number | null;
  maDT?: number | null;
  kind: string;
  label: string;
  address: string;
  region?: string;
  lat: number;
  lng: number;
  date?: string;
  status?: string;
  plantCount?: number;
  distance?: number;
  link?: string;
};
@Injectable()
export class GeoService {
  private cache = new Map<string, { expires: number; data: unknown }>();
  private nextSearch = 0;
  constructor(private readonly db: DatabaseConfig) {}
  async stores() {
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT "MaKho","TenKho","DiaChi","KinhDo","ViDo","BanKinhPhucVuKM" FROM public."Kho" WHERE "TrangThai"=1 ORDER BY "MaKho"`,
        )
    ).rows;
  }
  async search(q: string) {
  const value = textValue(q, 'Địa chỉ tìm kiếm', 150);

  if (value.length < 3) {
    throw new BadRequestException('Nhập ít nhất 3 ký tự');
  }

  // Kiểm tra dữ liệu đã lưu trong cache
  const key = value.toLocaleLowerCase('vi');
  const cached = this.cache.get(key);

  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  // Giới hạn tần suất gửi yêu cầu
  if (Date.now() < this.nextSearch) {
    throw new BadRequestException(
      'Vui lòng chờ một giây trước lần tìm tiếp theo',
    );
  }

  this.nextSearch = Date.now() + 1100;

  try {
    // Cấu hình dịch vụ Nominatim
    const endpoint = new URL(
      process.env.GEOCODER_URL ||
        'https://nominatim.openstreetmap.org/search',
    );

    endpoint.searchParams.set('q', value);
    endpoint.searchParams.set('format', 'jsonv2');
    endpoint.searchParams.set('limit', '5');
    endpoint.searchParams.set('addressdetails', '1');
    endpoint.searchParams.set('accept-language', 'vi');
    endpoint.searchParams.set('countrycodes', 'vn');

    const response = await fetch(endpoint, {
      headers: {
        'User-Agent': 'NHAIsGreen/1.0 (plant rental and care portal)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(
        `Nominatim HTTP ${response.status}`,
      );
    }

    const json = (await response.json()) as {
      lat: string;
      lon: string;
      display_name: string;
    }[];

    if (!Array.isArray(json)) {
      throw new Error('Dữ liệu Geocoding không hợp lệ');
    }

    // Chuẩn hóa dữ liệu theo cấu trúc API hiện tại
    const data = json
      .map((item) => ({
        lng: Number(item.lon),
        lat: Number(item.lat),
        label: item.display_name,
      }))
      .filter(
        (item) =>
          Number.isFinite(item.lng) &&
          Number.isFinite(item.lat) &&
          Math.abs(item.lng) <= 180 &&
          Math.abs(item.lat) <= 90 &&
          Boolean(item.label),
      );

    // Giới hạn số lượng dữ liệu trong cache
    if (this.cache.size >= 200) {
      this.cache.delete(
        this.cache.keys().next().value!,
      );
    }

    // Lưu kết quả tìm kiếm trong 24 giờ
    this.cache.set(key, {
      expires: Date.now() + 86400000,
      data,
    });

    return data;
  } catch (error) {
    console.error('Nominatim geocode error:', error);

    throw new ServiceUnavailableException(
      'Dịch vụ tìm địa chỉ đang bận. Bạn vẫn có thể chọn điểm trực tiếp trên bản đồ hoặc nhập tọa độ.',
    );
  }
}
  async points(user: CurrentUser, query: Record<string, string>) {
    const c = this.db.getConnection().native,
      points: Point[] = [];
    for (const store of await this.stores())
      if (store.KinhDo !== null && store.ViDo !== null)
        points.push({
          id: 'store-' + store.MaKho,
          kind: 'Cửa hàng',
          label: store.TenKho,
          address: store.DiaChi,
          lat: Number(store.ViDo),
          lng: Number(store.KinhDo),
        });
    const rentals = (
      await c.query(
        `SELECT d."MaDT",d."MaNV",(SELECT MAX(l."MaLichCS") FROM public."LichChamSoc" l WHERE l."MaDT"=d."MaDT" AND l."MaNV"=$3) AS "MaLichCS",d."TrangThai",d."NgayKetThuc",dc."DiaChiChiTiet",dc."TinhThanh",dc."KinhDo",dc."ViDo",nd."HoTen",count(ct."MaCTDT")::int AS "SoCay",string_agg(concat_ws(' ',ct."MaCayThucTe",sp."TenSP"),', ') AS "Cay" FROM public."DonThue" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" JOIN public."NguoiDung" nd ON nd."MaNguoiDung"=kh."MaNguoiDung" JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" JOIN public."ChiTietDonThue" ct ON ct."MaDT"=d."MaDT" JOIN public."SanPham" sp ON sp."MaSP"=ct."MaSP" WHERE dc."KinhDo" IS NOT NULL AND dc."ViDo" IS NOT NULL AND d."TrangThai" IN ('Đang thuê','Chờ trả cây') AND ($1='Quản trị viên' OR ($1='Khách hàng' AND d."MaKH"=$2) OR ($1='Nhân viên' AND (d."MaNV"=$3 OR EXISTS(SELECT 1 FROM public."LichChamSoc" l WHERE l."MaDT"=d."MaDT" AND l."MaNV"=$3))) OR ($1='Nhân viên giao nhận' AND EXISTS(SELECT 1 FROM public."CongViecGiaoNhan" g WHERE g."MaDT"=d."MaDT" AND g."MaNV"=$3))) GROUP BY d."MaDT",dc."MaDiaChi",nd."HoTen" ORDER BY d."MaDT" DESC LIMIT 500`,
        [user.role, user.maKH, user.maNV],
      )
    ).rows;
    const pickedUp = new Set(
      (
        await c.query(
          `SELECT DISTINCT "MaDT" FROM public."CongViecGiaoNhan" WHERE "LoaiCongViec"='Thu hồi cây' AND "TrangThai"='Hoàn tất'`,
        )
      ).rows.map((r) => r.MaDT),
    );
    for (const r of rentals) {
      if (pickedUp.has(r.MaDT)) continue;
      points.push({
        id: 'rental-' + r.MaDT,
        kind: 'Cây đang thuê',
        label: r.Cay + ' · ' + r.HoTen,
        address: r.DiaChiChiTiet,
        region: r.TinhThanh,
        lat: Number(r.ViDo),
        lng: Number(r.KinhDo),
        date: String(r.NgayKetThuc).slice(0, 10),
        status: r.TrangThai,
        plantCount: r.SoCay,
        link:
          user.role === roles.customer
            ? '/customer/rentals?id=' + r.MaDT
            : user.role === roles.delivery
              ? '/delivery/tasks'
              : user.role === roles.staff && r.MaNV !== user.maNV
                ? '/staff/care?id=' + r.MaLichCS
                : '/' +
                  (user.role === roles.admin ? 'admin' : 'staff') +
                  '/rentals-detail?id=' +
                  r.MaDT,
      });
    }
    if (user.role === roles.admin || user.role === roles.staff) {
      const stock = (
        await c.query(
          `SELECT k."MaKho",k."TenKho",k."DiaChi",k."KinhDo",k."ViDo",c."TrangThai",count(*)::int AS "SoCay" FROM public."CayTrongKho" c JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."Kho" k ON k."MaKho"=t."MaKho" WHERE c."TrangThai" IN('Trong kho','Chờ kiểm tra','Chờ nhận kho','Bảo dưỡng','Ngừng sử dụng') AND k."KinhDo" IS NOT NULL AND k."ViDo" IS NOT NULL GROUP BY k."MaKho",c."TrangThai"`,
        )
      ).rows;
      for (const s of stock)
        points.push({
          id: 'stock-' + s.MaKho + '-' + s.TrangThai,
          kind: 'Kho và bảo dưỡng',
          label: s.TenKho + ' · ' + s.SoCay + ' cây',
          address: s.DiaChi,
          lat: Number(s.ViDo),
          lng: Number(s.KinhDo),
          status: s.TrangThai,
          plantCount: s.SoCay,
          link:
            '/' + (user.role === roles.admin ? 'admin' : 'staff') + '/assets',
        });
    }
    const tasks = (
      await c.query(
        `SELECT g.*,COALESCE(dc."TinhThanh",dtc."TinhThanh") AS region FROM public."CongViecGiaoNhan" g LEFT JOIN public."DonHang" dh ON dh."MaDH"=g."MaDH" LEFT JOIN public."DonThue" dt ON dt."MaDT"=g."MaDT" LEFT JOIN public."DiaChi" dc ON dc."MaDiaChi"=dh."MaDiaChiGiao" LEFT JOIN public."DiaChi" dtc ON dtc."MaDiaChi"=dt."MaDiaChiGiao" WHERE g."KinhDo" IS NOT NULL AND g."ViDo" IS NOT NULL AND ($1='Quản trị viên' OR ($1='Nhân viên giao nhận' AND g."MaNV"=$2) OR ($1='Nhân viên' AND (dh."MaNV"=$2 OR dt."MaNV"=$2)) OR ($1='Khách hàng' AND (dh."MaKH"=$3 OR dt."MaKH"=$3))) ORDER BY g."NgayHen" DESC LIMIT 500`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows;
    for (const g of tasks)
      points.push({
        id: 'task-' + g.MaCongViec,
        maDH: g.MaDH ?? null,
        maDT: g.MaDT ?? null,
        kind: g.LoaiCongViec,
        label: g.LoaiCongViec + ' #' + g.MaCongViec,
        address: g.DiaChi,
        region: g.region,
        lat: Number(g.ViDo),
        lng: Number(g.KinhDo),
        date: new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(g.NgayHen)),
        status: g.TrangThai,
        link:
          user.role === roles.admin
            ? '/admin/delivery?id=' + g.MaCongViec
            : user.role === roles.delivery
              ? '/delivery/tasks?id=' + g.MaCongViec
              : user.role === roles.staff
                ? '/staff/delivery?id=' + g.MaCongViec
                : '/customer/my-orders',
      });
    const care = (
      await c.query(
        `SELECT l.*,c."MaDinhDanh",dc."DiaChiChiTiet",dc."TinhThanh",CASE WHEN l."MaDT" IS NULL THEN k."KinhDo" ELSE dc."KinhDo" END AS lng,CASE WHEN l."MaDT" IS NULL THEN k."ViDo" ELSE dc."ViDo" END AS lat,k."DiaChi" AS "DiaChiKho" FROM public."LichChamSoc" l JOIN public."CayTrongKho" c ON c."MaCay"=l."MaCay" JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."Kho" k ON k."MaKho"=t."MaKho" LEFT JOIN public."DiaChi" dc ON dc."MaDiaChi"=l."MaDiaChi" LEFT JOIN public."DonThue" dt ON dt."MaDT"=l."MaDT" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND dt."MaKH"=$3)) ORDER BY l."NgayHen" DESC LIMIT 500`,
        [user.role, user.maNV, user.maKH],
      )
    ).rows;
    for (const l of care)
      if (l.lat !== null && l.lng !== null)
        points.push({
          id: 'care-' + l.MaLichCS,
          kind: 'Chăm sóc',
          label: l.MaDinhDanh + ' · ' + l.NoiDung,
          address: l.DiaChiChiTiet ?? l.DiaChiKho,
          region: l.TinhThanh ?? '',
          lat: Number(l.lat),
          lng: Number(l.lng),
          date: new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date(l.NgayHen)),
          status: l.TrangThai,
          link:
            user.role === roles.customer
              ? '/customer/care'
              : '/' +
                (user.role === roles.admin ? 'admin' : 'staff') +
                '/care?id=' +
                l.MaLichCS,
        });
    if (user.role === roles.admin || user.role === roles.customer) {
      const addresses = (
        await c.query(
          `SELECT d."MaDiaChi",d."DiaChiChiTiet",d."TinhThanh",d."KinhDo",d."ViDo" FROM public."DiaChi" d WHERE d."LaBanSaoDonHang"=0 AND d."KinhDo" IS NOT NULL AND d."ViDo" IS NOT NULL AND ($1='Quản trị viên' OR d."MaNguoiDung"=$2) ORDER BY d."MaDiaChi" DESC LIMIT 500`,
          [user.role, user.sub],
        )
      ).rows;
      for (const a of addresses)
        points.push({
          id: 'address-' + a.MaDiaChi,
          kind: 'Địa chỉ',
          label: 'Địa chỉ #' + a.MaDiaChi,
          address: a.DiaChiChiTiet,
          region: a.TinhThanh,
          lat: Number(a.ViDo),
          lng: Number(a.KinhDo),
        });
    }
    let result = points.filter(
      (p) =>
        (!query.kind || p.kind === query.kind) &&
        (!query.state || p.status === query.state) &&
        (!query.date || p.date === query.date) &&
        (!query.q ||
          [p.label, p.address, p.region]
            .join(' ')
            .toLocaleLowerCase('vi')
            .includes(query.q.toLocaleLowerCase('vi'))),
    );
    if (query.lat !== undefined || query.lng !== undefined) {
      const center = coordinatePair(query.lng, query.lat);
      if (center.lat === null || center.lng === null)
        throw new BadRequestException('Thiếu tâm tìm kiếm');
      const radius = Number(query.radius ?? 10);
      if (!Number.isFinite(radius) || radius <= 0 || radius > 500)
        throw new BadRequestException('Bán kính cần trong khoảng 0–500 km');
      const rad = (v: number) => (v * Math.PI) / 180;
      result = result
        .map((p) => ({
          ...p,
          distance:
            6371 *
            2 *
            Math.asin(
              Math.min(
                1,
                Math.sqrt(
                  Math.sin(rad(p.lat - center.lat!) / 2) ** 2 +
                    Math.cos(rad(center.lat!)) *
                      Math.cos(rad(p.lat)) *
                      Math.sin(rad(p.lng - center.lng!) / 2) ** 2,
                ),
              ),
            ),
        }))
        .filter((p) => p.distance <= radius)
        .sort((a, b) => a.distance! - b.distance!);
    }
    const areas: Record<string, number> = {};
    for (const p of result.filter((p) => p.kind === 'Cây đang thuê'))
      areas[p.region || 'Chưa phân vùng'] =
        (areas[p.region || 'Chưa phân vùng'] ?? 0) + (p.plantCount ?? 0);
    return { points: result, areas };
  }
  async rentalLocation(
    user: CurrentUser,
    id: number,
    body: { maDiaChi: number },
  ) {
    return transaction(this.db.getConnection().native, (c) =>
      relocateRental(c, user, id, { maDiaChi: idValue(body?.maDiaChi) }),
    );
  }
  async coordinates(
    user: CurrentUser,
    kind: string,
    id: number,
    body: { kinhDo: number; viDo: number },
  ) {
    requireRoles(user, roles.admin);
    const point = coordinatePair(body?.kinhDo, body?.viDo);
    if (
      point.lng === null ||
      point.lat === null ||
      !['address', 'rental'].includes(kind)
    )
      throw new BadRequestException('Chọn địa điểm và tọa độ hợp lệ');
    return transaction(this.db.getConnection().native, (c) =>
      kind === 'rental'
        ? relocateRental(c, user, id, { kinhDo: point.lng!, viDo: point.lat! })
        : updateAddressCoordinates(c, user, id, {
            lng: point.lng!,
            lat: point.lat!,
          }),
    );
  }
}
