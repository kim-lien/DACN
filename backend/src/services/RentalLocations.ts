import { BadRequestException } from '@nestjs/common';
import { CurrentUser } from '../guards/JwtGuard';
import {
  coordinatePair,
  history,
  notify,
  QueryClient,
  requireRoles,
  roles,
} from './WorkflowCommon';

export async function relocateRental(
  c: QueryClient,
  user: CurrentUser,
  id: number,
  options: { maDiaChi?: number; kinhDo?: number; viDo?: number },
) {
  requireRoles(user, roles.admin);
  const rental = (
    await c.query(
      `SELECT d.*,kh."MaNguoiDung" AS owner FROM public."DonThue" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE d."MaDT"=$1 FOR UPDATE OF d`,
      [id],
    )
  ).rows[0];
  if (!rental || ['Đã trả', 'Đã hủy'].includes(rental.TrangThai))
    throw new BadRequestException('Đơn thuê không thể cập nhật địa điểm');
  const source = (
    await c.query(
      `SELECT * FROM public."DiaChi" WHERE "MaDiaChi"=$1 AND "MaNguoiDung"=$2 AND ($3::boolean OR "LaBanSaoDonHang"=0)`,
      [
        options.maDiaChi ?? rental.MaDiaChiGiao,
        rental.owner,
        options.maDiaChi === undefined,
      ],
    )
  ).rows[0];
  if (!source)
    throw new BadRequestException('Chọn địa chỉ thuộc khách hàng của đơn thuê');
  const point = coordinatePair(
    options.kinhDo ?? source.KinhDo,
    options.viDo ?? source.ViDo,
  );
  if (point.lng === null || point.lat === null)
    throw new BadRequestException('Cần có đủ tọa độ địa điểm mới');
  // Match numeric(9,6) storage before comparing, so saving the same point
  // does not create another snapshot or reset customer consent again.
  point.lng = Number(point.lng.toFixed(6));
  point.lat = Number(point.lat.toFixed(6));
  const previous = (
    await c.query(`SELECT * FROM public."DiaChi" WHERE "MaDiaChi"=$1`, [
      rental.MaDiaChiGiao,
    ])
  ).rows[0];
  const fields = [
    'TenNguoiNhan',
    'SDT',
    'TinhThanh',
    'QuanHuyen',
    'PhuongXa',
    'DiaChiChiTiet',
  ];
  if (
    fields.every((field) => source[field] === previous[field]) &&
    point.lng === Number(previous.KinhDo) &&
    point.lat === Number(previous.ViDo) &&
    previous.KinhDo !== null &&
    previous.ViDo !== null
  )
    return { success: true, maDiaChi: rental.MaDiaChiGiao };
  if (
    (
      await c.query(
        `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND ("TrangThai" IN('Đã nhận','Đang thực hiện') OR ("LoaiCongViec"='Thu hồi cây' AND "TrangThai"='Hoàn tất'))`,
        [id],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Không đổi địa điểm khi giao nhận đã nhận việc hoặc cây đã thu hồi',
    );
  if (
    (
      await c.query(
        `SELECT 1 FROM public."LichChamSoc" WHERE "MaDT"=$1 AND "TrangThai"='Đang thực hiện'`,
        [id],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Cần kết thúc chăm sóc đang thực hiện trước khi đổi địa điểm',
    );
  const frozen = (
    await c.query(`SELECT public."copy_delivery_address"($1,$2) AS id`, [
      source.MaDiaChi,
      rental.owner,
    ])
  ).rows[0].id;
  await c.query(
    `UPDATE public."DiaChi" SET "KinhDo"=$1,"ViDo"=$2 WHERE "MaDiaChi"=$3`,
    [point.lng, point.lat, frozen],
  );
  await c.query(
    `UPDATE public."DonThue" SET "MaDiaChiGiao"=$1 WHERE "MaDT"=$2`,
    [frozen, id],
  );
  const tasks = (
    await c.query(
      `UPDATE public."CongViecGiaoNhan" SET "DiaChi"=$1,"KinhDo"=$2,"ViDo"=$3 WHERE "MaDT"=$4 AND "TrangThai"='Chờ nhận' RETURNING "MaCongViec","MaNV"`,
      [
        [source.DiaChiChiTiet, source.TinhThanh].filter(Boolean).join(', '),
        point.lng,
        point.lat,
        id,
      ],
    )
  ).rows;
  const care = (
    await c.query(
      `UPDATE public."LichChamSoc" SET "MaDiaChi"=$1,"TrangThai"='Chờ xác nhận',"KhachDongYPhi"=0 WHERE "MaDT"=$2 AND "TrangThai" IN('Chờ xác nhận','Đã xác nhận') RETURNING "MaLichCS","MaNV"`,
      [frozen, id],
    )
  ).rows;
  for (const task of tasks) {
    await history(
      c,
      user,
      'CongViecGiaoNhan',
      task.MaCongViec,
      'Địa điểm thay đổi theo đơn thuê',
      { maDT: id, maDiaChi: frozen },
    );
    const worker = (
      await c.query(
        `SELECT "MaNguoiDung" FROM public."NhanVien" WHERE "MaNV"=$1`,
        [task.MaNV],
      )
    ).rows[0];
    if (worker)
      await notify(
        c,
        worker.MaNguoiDung,
        'Địa điểm giao nhận đã thay đổi',
        source.DiaChiChiTiet,
        '/delivery/tasks?id=' + task.MaCongViec,
        'task-location-' + task.MaCongViec + '-' + frozen,
      );
  }
  for (const appointment of care) {
    await history(
      c,
      user,
      'LichChamSoc',
      appointment.MaLichCS,
      'Đổi địa điểm; cần xác nhận lại lịch và phí',
      { maDT: id, maDiaChiCu: rental.MaDiaChiGiao, maDiaChi: frozen },
    );
    const worker = (
      await c.query(
        `SELECT "MaNguoiDung" FROM public."NhanVien" WHERE "MaNV"=$1`,
        [appointment.MaNV],
      )
    ).rows[0];
    if (worker)
      await notify(
        c,
        worker.MaNguoiDung,
        'Địa điểm chăm sóc đã thay đổi',
        source.DiaChiChiTiet,
        '/staff/care?id=' + appointment.MaLichCS,
        'care-location-' + appointment.MaLichCS + '-' + frozen,
      );
  }
  await history(c, user, 'DonThue', id, 'Cập nhật địa điểm sử dụng', {
    maDiaChiCu: rental.MaDiaChiGiao,
    maDiaChi: frozen,
    kinhDo: point.lng,
    viDo: point.lat,
  });
  await notify(
    c,
    rental.owner,
    'Địa điểm sử dụng cây đã thay đổi',
    source.DiaChiChiTiet +
      (care.length ? ' · Vui lòng xác nhận lại lịch chăm sóc và phí.' : ''),
    '/customer/rentals?id=' + id,
    'rental-location-' + id + '-' + frozen,
  );
  return { success: true, maDiaChi: frozen };
}

export async function updateAddressCoordinates(
  c: QueryClient,
  user: CurrentUser,
  id: number,
  point: { lng: number; lat: number },
) {
  requireRoles(user, roles.admin);
  const updated = await c.query(
    `UPDATE public."DiaChi" SET "KinhDo"=$1,"ViDo"=$2 WHERE "MaDiaChi"=$3 AND "LaBanSaoDonHang"=0 RETURNING "MaDiaChi"`,
    [point.lng, point.lat, id],
  );
  if (!updated.rowCount)
    throw new BadRequestException('Không tìm thấy địa chỉ trong sổ địa chỉ');
  await history(c, user, 'DiaChi', id, 'Cập nhật tọa độ bản đồ', point);
  return { success: true };
}
