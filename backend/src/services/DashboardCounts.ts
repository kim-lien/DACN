import { CurrentUser } from '../guards/JwtGuard';
import { QueryClient } from './WorkflowCommon';

export async function dashboardCounts(c: QueryClient, user: CurrentUser) {
  return (
    await c.query(
      `WITH work AS (
    SELECT 'delivery'::text AS kind,g."TrangThai",g."LoaiCongViec",g."NgayHen" FROM public."CongViecGiaoNhan" g WHERE $1='Quản trị viên' OR ($1='Nhân viên giao nhận' AND g."MaNV"=$2)
    UNION ALL
    SELECT 'care',l."TrangThai",NULL,l."NgayHen" FROM public."LichChamSoc" l LEFT JOIN public."DonThue" d ON d."MaDT"=l."MaDT" WHERE $1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND d."MaKH"=$3)
    UNION ALL
    SELECT 'appointment',l."TrangThai",NULL,l."NgayHen" FROM public."LichHenChamSoc" l JOIN public."YeuCauHauMai" y ON y."MaYC"=l."MaYC" WHERE $1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND y."MaKH"=$3)
  ) SELECT
    count(*) FILTER(WHERE kind='delivery')::int AS "assignedTasks",
    count(*) FILTER(WHERE kind='delivery' AND "NgayHen"::date=CURRENT_DATE AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện'))::int AS "tasksToday",
    count(*) FILTER(WHERE kind='delivery' AND "TrangThai"='Đang thực hiện')::int AS "inProgress",
    count(*) FILTER(WHERE kind='delivery' AND "TrangThai"='Hoàn tất')::int AS "delivered",
    count(*) FILTER(WHERE kind='delivery' AND "TrangThai"='Thất bại')::int AS "failed",
    count(*) FILTER(WHERE kind='delivery' AND "LoaiCongViec"='Thu hồi cây' AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện'))::int AS "pickups",
    count(*) FILTER(WHERE kind IN('care','appointment') AND "NgayHen"::date=CURRENT_DATE AND "TrangThai" NOT IN('Hoàn tất','Đã hủy'))::int AS "careToday",
    count(*) FILTER(WHERE kind='care' AND "TrangThai"='Hoàn tất')::int AS "careCompleted",
    count(*) FILTER(WHERE "NgayHen"<LOCALTIMESTAMP(0) AND "TrangThai" NOT IN('Hoàn tất','Thất bại','Đã hủy'))::int AS "overdue"
  FROM work`,
      [user.role, user.maNV, user.maKH],
    )
  ).rows[0];
}
