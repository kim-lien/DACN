import { BadRequestException } from '@nestjs/common';
import { CurrentUser } from '../guards/JwtGuard';
import { history, notify, QueryClient } from './WorkflowCommon';

export async function assertNoCareInProgress(c: QueryClient, rentalId: number) {
  if (
    (
      await c.query(
        `SELECT 1 FROM public."LichChamSoc" WHERE "MaDT"=$1 AND "TrangThai"='Đang thực hiện'`,
        [rentalId],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Cần hoàn tất hoặc hủy công việc chăm sóc đang thực hiện trước khi thu hồi hoặc nhận trả cây',
    );
}

export async function cancelPendingRentalCare(
  c: QueryClient,
  user: CurrentUser,
  rentalId: number,
  reason: string,
) {
  await assertNoCareInProgress(c, rentalId);
  const canceled = await c.query(
    `UPDATE public."LichChamSoc" SET "TrangThai"='Đã hủy',"KetQua"=$2 WHERE "MaDT"=$1 AND "TrangThai" IN('Chờ xác nhận','Đã xác nhận') RETURNING "MaLichCS","MaNV"`,
    [rentalId, reason],
  );
  const owner = (
    await c.query(
      `SELECT k."MaNguoiDung" FROM public."DonThue" d JOIN public."KhachHang" k ON k."MaKH"=d."MaKH" WHERE d."MaDT"=$1`,
      [rentalId],
    )
  ).rows[0];
  for (const care of canceled.rows) {
    await history(
      c,
      user,
      'LichChamSoc',
      care.MaLichCS,
      'Hủy lịch do kết thúc chăm sóc tại khách hàng',
      { maDT: rentalId, lyDo: reason },
    );
    const worker = (
      await c.query(
        `SELECT "MaNguoiDung" FROM public."NhanVien" WHERE "MaNV"=$1`,
        [care.MaNV],
      )
    ).rows[0];
    if (worker)
      await notify(
        c,
        worker.MaNguoiDung,
        'Lịch chăm sóc đã hủy',
        reason,
        '/staff/care?id=' + care.MaLichCS,
        'care-rental-end-' + care.MaLichCS,
      );
    if (owner)
      await notify(
        c,
        owner.MaNguoiDung,
        'Lịch chăm sóc đã hủy',
        reason,
        '/customer/care?id=' + care.MaLichCS,
        'care-rental-end-' + care.MaLichCS,
      );
  }
}
