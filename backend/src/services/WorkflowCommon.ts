import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient, Pool } from 'pg';
import type { CurrentUser } from '../guards/JwtGuard';
export type QueryClient = Pick<PoolClient, 'query'>;
export const roles = {
  admin: 'Quản trị viên',
  staff: 'Nhân viên',
  delivery: 'Nhân viên giao nhận',
  customer: 'Khách hàng',
} as const;
export function requireRoles(user: CurrentUser, ...allowed: string[]) {
  if (!allowed.includes(user.role))
    throw new ForbiddenException('Không có quyền thực hiện thao tác này');
}
export function textValue(
  value: unknown,
  label: string,
  max = 1000,
  required = true,
) {
  if (
    typeof value !== 'string' ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    throw new BadRequestException(label + ' không hợp lệ');
  return value.trim();
}
export function idValue(value: unknown, label = 'Mã') {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new BadRequestException(label + ' không hợp lệ');
  return id;
}
export function moneyValue(value: unknown) {
  const amount = Number(value);
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > 1e12 ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 0.0001
  )
    throw new BadRequestException('Số tiền không hợp lệ');
  return amount;
}
export function dateValue(value: unknown) {
  const text = typeof value === 'string' ? value : '';
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(text) ||
    !Number.isFinite(Date.parse(text)) ||
    new Date(text).toISOString().slice(0, 10) !== text
  )
    throw new BadRequestException('Ngày không hợp lệ');
  return text;
}
export function timestampValue(value: unknown) {
  const text = textValue(value, 'Ngày giờ', 40);
  const match =
    /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:[zZ]|[+-](?:0\d|1[0-4]):[0-5]\d)?$/.exec(
      text,
    );
  if (!match) throw new BadRequestException('Ngày giờ không hợp lệ');
  dateValue(match[1]);
  const date = new Date(
    /[zZ]|[+-]\d{2}:\d{2}$/.test(text) ? text : text + '+07:00',
  );
  if (!Number.isFinite(date.getTime()))
    throw new BadRequestException('Ngày giờ không hợp lệ');
  return date;
}
export function coordinatePair(lng: unknown, lat: unknown) {
  if ((lng == null || lng === '') && (lat == null || lat === ''))
    return { lng: null, lat: null };
  if (lng == null || lng === '' || lat == null || lat === '')
    throw new BadRequestException('Cần nhập đủ kinh độ và vĩ độ');
  const x = Number(lng),
    y = Number(lat);
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < -180 ||
    x > 180 ||
    y < -90 ||
    y > 90
  )
    throw new BadRequestException('Tọa độ không hợp lệ');
  return { lng: x, lat: y };
}
export async function transaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const result = await work(c);
    await c.query('COMMIT');
    return result;
  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  } finally {
    c.release();
  }
}
export async function history(
  c: QueryClient,
  user: CurrentUser | null,
  entity: string,
  id: number,
  note: string,
  data: object = {},
) {
  await c.query(
    `INSERT INTO public."LichSuNghiepVu"("MaNguoiDung","DoiTuong","MaDoiTuong","NoiDung","DuLieu") VALUES($1,$2,$3,$4,$5::jsonb)`,
    [user?.sub ?? null, entity, id, note, JSON.stringify(data)],
  );
}
export async function notify(
  c: QueryClient,
  userId: number,
  title: string,
  body: string,
  link: string,
  key: string,
) {
  await c.query(
    `INSERT INTO public."ThongBao"("MaNguoiDung","TieuDe","NoiDung","LienKet","Khoa") SELECT "MaNguoiDung",$2,$3,$4,$5 FROM public."NguoiDung" WHERE "MaNguoiDung"=$1 AND "TrangThai"=1 ON CONFLICT("MaNguoiDung","Khoa") DO NOTHING`,
    [userId, title, body, link, key],
  );
}
export async function notifyRole(
  c: QueryClient,
  role: string,
  title: string,
  body: string,
  link: string,
  key: string,
) {
  await c.query(
    `INSERT INTO public."ThongBao"("MaNguoiDung","TieuDe","NoiDung","LienKet","Khoa") SELECT n."MaNguoiDung",$2,$3,$4,$5 FROM public."NguoiDung" n JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" WHERE r."TenVaiTro"=$1 AND n."TrangThai"=1 ON CONFLICT("MaNguoiDung","Khoa") DO NOTHING`,
    [role, title, body, link, key],
  );
}
export async function rentalForUser(
  c: QueryClient,
  user: CurrentUser,
  id: number,
  lock = false,
) {
  const row = (
    await c.query(
      `SELECT d.*,kh."MaNguoiDung" AS "MaNguoiDungKH",dc."DiaChiChiTiet",dc."TinhThanh",dc."KinhDo",dc."ViDo" FROM public."DonThue" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" WHERE d."MaDT"=$1 ${lock ? 'FOR UPDATE OF d' : ''}`,
      [id],
    )
  ).rows[0];
  if (!row) throw new NotFoundException('Không tìm thấy đơn thuê');
  if (
    user.role === roles.admin ||
    (user.role === roles.customer && row.MaKH === user.maKH) ||
    (user.role === roles.staff && row.MaNV === user.maNV && !!user.maNV)
  )
    return row;
  throw new ForbiddenException('Đơn thuê không thuộc quyền truy cập');
}
