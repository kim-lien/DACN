import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import { notify, notifyRole, roles } from './WorkflowCommon';
@Injectable()
export class NotificationService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private lastRun = 0;
  private logger = new Logger(NotificationService.name);
  constructor(private readonly db: DatabaseConfig) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.reminders().catch((e) =>
        this.logger.warn('Không thể tạo nhắc lịch: ' + e.message),
      );
    }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async reminders() {
    if (this.running || Date.now() - this.lastRun < 30000) return;
    this.running = true;
    try {
      const c = this.db.getConnection().native;
      const rentals = (
        await c.query(
          `SELECT d."MaDT",d."NgayKetThuc",kh."MaNguoiDung",d."TrangThai" FROM public."DonThue" d JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE d."TrangThai" IN('Đang thuê','Chờ trả cây') AND d."NgayKetThuc"<=CURRENT_DATE+3 AND NOT EXISTS(SELECT 1 FROM public."CongViecGiaoNhan" g WHERE g."MaDT"=d."MaDT" AND g."LoaiCongViec"='Thu hồi cây' AND g."TrangThai"='Hoàn tất')`,
        )
      ).rows;
      for (const r of rentals) {
        const key = 'rental-due-' + r.MaDT + '-' + r.NgayKetThuc;
        await notify(
          c,
          r.MaNguoiDung,
          'Đơn thuê sắp/hết hạn',
          'Đơn thuê #' + r.MaDT + ' · Hạn trả ' + r.NgayKetThuc,
          '/customer/rentals?id=' + r.MaDT,
          key,
        );
        await notifyRole(
          c,
          roles.admin,
          'Đơn thuê cần thu hồi',
          '#' + r.MaDT + ' · ' + r.NgayKetThuc,
          '/admin/delivery',
          key,
        );
      }
      const care = (
        await c.query(
          `SELECT l."MaLichCS",l."NoiDung",l."NgayHen",nv."MaNguoiDung",kh."MaNguoiDung" AS customer FROM public."LichChamSoc" l JOIN public."NhanVien" nv ON nv."MaNV"=l."MaNV" LEFT JOIN public."DonThue" d ON d."MaDT"=l."MaDT" LEFT JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE l."TrangThai" NOT IN('Hoàn tất','Đã hủy') AND l."NgayHen"<=LOCALTIMESTAMP(0)+INTERVAL '1 day'`,
        )
      ).rows;
      for (const l of care) {
        const day = new Date(l.NgayHen).toISOString(),
          key = 'care-reminder-' + l.MaLichCS + '-' + day;
        await notify(
          c,
          l.MaNguoiDung,
          'Nhắc lịch chăm sóc',
          l.NoiDung,
          '/staff/care?id=' + l.MaLichCS,
          key,
        );
        if (l.customer)
          await notify(
            c,
            l.customer,
            'Nhắc lịch chăm sóc',
            l.NoiDung,
            '/customer/care?id=' + l.MaLichCS,
            key,
          );
        if (new Date(l.NgayHen).getTime() < Date.now())
          await notifyRole(
            c,
            roles.admin,
            'Lịch chăm sóc quá hạn',
            '#' + l.MaLichCS + ' · ' + l.NoiDung,
            '/admin/care?id=' + l.MaLichCS,
            'overdue-' + key,
          );
      }
      const tasks = (
        await c.query(
          `SELECT g."MaCongViec",g."LoaiCongViec",g."NgayHen",nv."MaNguoiDung" FROM public."CongViecGiaoNhan" g JOIN public."NhanVien" nv ON nv."MaNV"=g."MaNV" WHERE g."TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện') AND g."NgayHen"<=LOCALTIMESTAMP(0)+INTERVAL '1 day'`,
        )
      ).rows;
      const appointments = (
        await c.query(
          `SELECT l."MaLich",l."NgayHen",y."TieuDe",nv."MaNguoiDung",kh."MaNguoiDung" AS customer FROM public."LichHenChamSoc" l JOIN public."YeuCauHauMai" y ON y."MaYC"=l."MaYC" JOIN public."NhanVien" nv ON nv."MaNV"=l."MaNV" JOIN public."KhachHang" kh ON kh."MaKH"=y."MaKH" WHERE l."TrangThai" NOT IN('Hoàn tất','Đã hủy') AND y."TrangThai" NOT IN('Đã đóng','Đã hủy','Từ chối') AND l."NgayHen"<=LOCALTIMESTAMP(0)+INTERVAL '1 day'`,
        )
      ).rows;
      for (const appointment of appointments) {
        const key =
          'appointment-reminder-' +
          appointment.MaLich +
          '-' +
          new Date(appointment.NgayHen).toISOString();
        await notify(
          c,
          appointment.MaNguoiDung,
          'Nhắc lịch hẹn hậu mãi',
          appointment.TieuDe,
          '/staff/appointments-detail?id=' + appointment.MaLich,
          key,
        );
        await notify(
          c,
          appointment.customer,
          'Nhắc lịch hẹn hỗ trợ',
          appointment.TieuDe,
          '/customer/appointments',
          key,
        );
        if (new Date(appointment.NgayHen).getTime() < Date.now())
          await notifyRole(
            c,
            roles.admin,
            'Lịch hẹn hậu mãi quá hạn',
            appointment.TieuDe,
            '/admin/appointments-detail?id=' + appointment.MaLich,
            'overdue-' + key,
          );
      }
      for (const g of tasks)
        await notify(
          c,
          g.MaNguoiDung,
          'Nhắc lịch giao nhận',
          g.LoaiCongViec + ' #' + g.MaCongViec,
          '/delivery/tasks?id=' + g.MaCongViec,
          'task-reminder-' +
            g.MaCongViec +
            '-' +
            new Date(g.NgayHen).toISOString(),
        );
      this.lastRun = Date.now();
    } finally {
      this.running = false;
    }
  }
  async list(user: CurrentUser) {
    await this.reminders();
    const c = this.db.getConnection().native;
    return {
      unread: Number(
        (
          await c.query(
            `SELECT count(*) AS n FROM public."ThongBao" WHERE "MaNguoiDung"=$1 AND "DaDoc"=0`,
            [user.sub],
          )
        ).rows[0].n,
      ),
      items: (
        await c.query(
          `SELECT * FROM public."ThongBao" WHERE "MaNguoiDung"=$1 ORDER BY "MaThongBao" DESC LIMIT 100`,
          [user.sub],
        )
      ).rows,
    };
  }
  async read(user: CurrentUser, id: number | 'all') {
    await this.db
      .getConnection()
      .native.query(
        `UPDATE public."ThongBao" SET "DaDoc"=1 WHERE "MaNguoiDung"=$1 AND ($2::bigint IS NULL OR "MaThongBao"=$2)`,
        [user.sub, id === 'all' ? null : id],
      );
    return { success: true };
  }
}
