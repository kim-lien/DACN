import { BadRequestException } from '@nestjs/common';
import { QueryClient } from './WorkflowCommon';
import { pgTimestamp } from '../config/Postgres';

export async function assertScheduleAvailable(
  c: QueryClient,
  employeeId: number,
  when: Date,
  exclude: { careId?: number; appointmentId?: number; taskId?: number } = {},
) {
  // All calendar writes lock the same employee row inside their transaction.
  await c.query(
    `SELECT "MaNV" FROM public."NhanVien" WHERE "MaNV"=$1 FOR UPDATE`,
    [employeeId],
  );
  const busy = await c.query(
    `SELECT 1 FROM (
      SELECT "NgayHen" FROM public."LichChamSoc" WHERE "MaNV"=$1 AND "MaLichCS"<>COALESCE($3,0) AND "TrangThai" NOT IN('Hoàn tất','Đã hủy')
      UNION ALL
      SELECT "NgayHen" FROM public."LichHenChamSoc" WHERE "MaNV"=$1 AND "MaLich"<>COALESCE($4,0) AND "TrangThai" NOT IN('Hoàn tất','Đã hủy')
      UNION ALL
      SELECT "NgayHen" FROM public."CongViecGiaoNhan" WHERE "MaNV"=$1 AND "MaCongViec"<>COALESCE($5,0) AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện')
    ) schedule WHERE abs(EXTRACT(EPOCH FROM("NgayHen"-$2::timestamp)))<3600 LIMIT 1`,
    [
      employeeId,
      pgTimestamp(when),
      exclude.careId ?? null,
      exclude.appointmentId ?? null,
      exclude.taskId ?? null,
    ],
  );
  if (busy.rowCount)
    throw new BadRequestException(
      'Nhân viên đã có lịch chăm sóc, hậu mãi hoặc giao nhận trong khoảng một giờ này',
    );
}

export async function assertPlantScheduleAvailable(
  c: QueryClient,
  plantId: number,
  when: Date,
  excludeCareId?: number,
) {
  await c.query(
    `SELECT "MaCay" FROM public."CayTrongKho" WHERE "MaCay"=$1 FOR UPDATE`,
    [plantId],
  );
  if (
    (
      await c.query(
        `SELECT 1 FROM public."LichChamSoc" WHERE "MaCay"=$1 AND "MaLichCS"<>COALESCE($3,0) AND "TrangThai" NOT IN('Hoàn tất','Đã hủy') AND abs(EXTRACT(EPOCH FROM("NgayHen"-$2::timestamp)))<3600`,
        [plantId, pgTimestamp(when), excludeCareId ?? null],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Cây đã có lịch chăm sóc trong khoảng một giờ này',
    );
}

export async function assertNoWorkInProgress(
  c: QueryClient,
  employeeId: number,
  exclude: { careId?: number; appointmentId?: number; taskId?: number } = {},
) {
  await c.query(
    `SELECT "MaNV" FROM public."NhanVien" WHERE "MaNV"=$1 FOR UPDATE`,
    [employeeId],
  );
  const busy = await c.query(
    `SELECT 1 FROM (
    SELECT "MaNV" FROM public."LichChamSoc" WHERE "MaNV"=$1 AND "MaLichCS"<>COALESCE($2,0) AND "TrangThai"='Đang thực hiện'
    UNION ALL
    SELECT "MaNV" FROM public."LichHenChamSoc" WHERE "MaNV"=$1 AND "MaLich"<>COALESCE($3,0) AND "TrangThai"='Đang thực hiện'
    UNION ALL
    SELECT "MaNV" FROM public."CongViecGiaoNhan" WHERE "MaNV"=$1 AND "MaCongViec"<>COALESCE($4,0) AND "TrangThai"='Đang thực hiện'
  ) work LIMIT 1`,
    [
      employeeId,
      exclude.careId ?? null,
      exclude.appointmentId ?? null,
      exclude.taskId ?? null,
    ],
  );
  if (busy.rowCount)
    throw new BadRequestException(
      'Nhân viên đang thực hiện công việc khác; cần hoàn tất hoặc hủy trước khi bắt đầu việc mới',
    );
}
