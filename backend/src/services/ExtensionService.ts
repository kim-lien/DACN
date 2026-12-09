import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import {
  dateValue,
  history,
  moneyValue,
  notify,
  notifyRole,
  rentalForUser,
  requireRoles,
  roles,
  textValue,
  transaction,
  QueryClient,
} from './WorkflowCommon';
@Injectable()
export class ExtensionService {
  constructor(private readonly db: DatabaseConfig) {}
  async quote(c: QueryClient, user: CurrentUser, id: number, end: unknown) {
    const d = await rentalForUser(c, user, id),
      date = dateValue(end);
    if (d.TrangThai !== 'Đang thuê')
      throw new BadRequestException('Chỉ gia hạn cây đang thuê');
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (today > d.NgayKetThuc)
      throw new BadRequestException(
        'Đơn đã hết hạn; liên hệ cửa hàng để đối soát trước',
      );
    const days = (Date.parse(date) - Date.parse(d.NgayKetThuc)) / 86400000;
    if (
      days < 1 ||
      days > 365 ||
      (Date.parse(date) - Date.parse(d.NgayBatDau)) / 86400000 > 365
    )
      throw new BadRequestException(
        'Gia hạn ít nhất 1 ngày, tổng thời gian thuê tối đa 365 ngày',
      );
    const daily = Number(
      (
        await c.query(
          `SELECT SUM("GiaThueTheoNgay") AS daily FROM public."ChiTietDonThue" WHERE "MaDT"=$1`,
          [id],
        )
      ).rows[0].daily,
    );
    if (!daily || !Number.isFinite(daily))
      throw new BadRequestException('Không xác định được giá thuê');
    return {
      ngayCu: d.NgayKetThuc,
      ngayMoi: date,
      soNgay: days,
      tienBoSung: Math.round(daily * days * 100) / 100,
    };
  }
  async quoteRequest(user: CurrentUser, id: number, end: unknown) {
    requireRoles(user, roles.customer);
    return this.quote(this.db.getConnection().native, user, id, end);
  }
  async create(
    user: CurrentUser,
    id: number,
    body: { ngayKetThucMoi: string; tienDaXacNhan: number },
  ) {
    requireRoles(user, roles.customer);
    return transaction(this.db.getConnection().native, async (c) => {
      await rentalForUser(c, user, id, true);
      const quoted = await this.quote(c, user, id, body?.ngayKetThucMoi);
      if (moneyValue(body.tienDaXacNhan) !== quoted.tienBoSung)
        throw new ConflictException(
          'Phí gia hạn thay đổi. Vui lòng xem lại báo giá',
        );
      if (
        (
          await c.query(
            `SELECT 1 FROM public."GiaHanDonThue" WHERE "MaDT"=$1 AND "TrangThai"='Chờ duyệt'`,
            [id],
          )
        ).rowCount
      )
        throw new BadRequestException('Đã có yêu cầu gia hạn đang chờ');
      if (
        (
          await c.query(
            `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND "LoaiCongViec"='Thu hồi cây' AND "TrangThai" IN('Đã nhận','Đang thực hiện')`,
            [id],
          )
        ).rowCount
      )
        throw new BadRequestException('Đã bắt đầu thu hồi, không thể gia hạn');
      const row = (
        await c.query(
          `INSERT INTO public."GiaHanDonThue"("MaDT","NgayKetThucCu","NgayKetThucMoi","TienBoSung") VALUES($1,$2,$3,$4) RETURNING *`,
          [id, quoted.ngayCu, quoted.ngayMoi, quoted.tienBoSung],
        )
      ).rows[0];
      await history(c, user, 'DonThue', id, 'Khách yêu cầu gia hạn', {
        maGiaHan: row.MaGiaHan,
        ...quoted,
      });
      await notifyRole(
        c,
        roles.admin,
        'Yêu cầu gia hạn thuê',
        '#' + id + ' · Đến ' + quoted.ngayMoi,
        '/admin/extensions?id=' + row.MaGiaHan,
        'extension-new-' + row.MaGiaHan,
      );
      return { success: true, ...row };
    });
  }
  async list(user: CurrentUser) {
    requireRoles(user, roles.admin, roles.customer);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT g.*,n."HoTen" AS "TenKhachHang" FROM public."GiaHanDonThue" g JOIN public."DonThue" d ON d."MaDT"=g."MaDT" JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" JOIN public."NguoiDung" n ON n."MaNguoiDung"=kh."MaNguoiDung" WHERE ($1='Quản trị viên' OR d."MaKH"=$2) ORDER BY g."MaGiaHan" DESC LIMIT 300`,
          [user.role, user.maKH],
        )
    ).rows;
  }
  async review(
    user: CurrentUser,
    id: number,
    body: { agree: boolean; lyDo?: string },
  ) {
    requireRoles(user, roles.admin);
    if (typeof body?.agree !== 'boolean')
      throw new BadRequestException('Chọn duyệt hoặc từ chối');
    return transaction(this.db.getConnection().native, async (c) => {
      const g = (
        await c.query(
          `SELECT * FROM public."GiaHanDonThue" WHERE "MaGiaHan"=$1 FOR UPDATE`,
          [id],
        )
      ).rows[0];
      if (!g || g.TrangThai !== 'Chờ duyệt')
        throw new BadRequestException('Yêu cầu đã xử lý hoặc không tồn tại');
      const d = await rentalForUser(c, user, g.MaDT, true);
      if (body.agree) {
        if (d.TrangThai !== 'Đang thuê' || d.NgayKetThuc !== g.NgayKetThucCu)
          throw new ConflictException('Đơn thuê đã thay đổi');
        if (
          (
            await c.query(
              `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND "LoaiCongViec"='Thu hồi cây' AND "TrangThai" IN('Đã nhận','Đang thực hiện')`,
              [g.MaDT],
            )
          ).rowCount
        )
          throw new BadRequestException('Nhiệm vụ thu hồi đã bắt đầu');
        await c.query(
          `UPDATE public."DonThue" SET "NgayKetThuc"=$1 WHERE "MaDT"=$2`,
          [g.NgayKetThucMoi, g.MaDT],
        );
        const canceled = await c.query(
          `UPDATE public."CongViecGiaoNhan" SET "TrangThai"='Đã hủy',"GhiChu"=COALESCE("GhiChu",'')||' · Hủy do gia hạn thuê' WHERE "MaDT"=$1 AND "LoaiCongViec"='Thu hồi cây' AND "TrangThai"='Chờ nhận' RETURNING "MaCongViec","MaNV"`,
          [g.MaDT],
        );
        for (const task of canceled.rows) {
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
              'Hủy lịch thu hồi do gia hạn',
              'Đơn thuê #' +
                g.MaDT +
                ' đã được gia hạn. Công việc #' +
                task.MaCongViec +
                ' đã hủy.',
              '/delivery/tasks?id=' + task.MaCongViec,
              'extension-cancel-' + task.MaCongViec,
            );
          await history(
            c,
            user,
            'CongViecGiaoNhan',
            task.MaCongViec,
            'Hủy do duyệt gia hạn thuê',
            { maGiaHan: id },
          );
        }
        if (Number(g.TienBoSung) > 0)
          await c.query(
            `INSERT INTO public."ThanhToan"("MaDT","LoaiThanhToan","SoTien","PhuongThuc","GhiChu") VALUES($1,'Tiền thuê',$2,'Chuyển khoản',$3)`,
            [g.MaDT, g.TienBoSung, 'Gia hạn #' + id],
          );
      } else textValue(body.lyDo, 'Lý do từ chối', 1000);
      await c.query(
        `UPDATE public."GiaHanDonThue" SET "TrangThai"=$1,"MaNguoiDuyet"=$2,"NgayDuyet"=LOCALTIMESTAMP(0),"LyDo"=$3 WHERE "MaGiaHan"=$4`,
        [
          body.agree ? 'Đã duyệt' : 'Từ chối',
          user.sub,
          body.lyDo?.trim() ?? null,
          id,
        ],
      );
      await history(
        c,
        user,
        'DonThue',
        g.MaDT,
        body.agree ? 'Duyệt gia hạn' : 'Từ chối gia hạn',
        { maGiaHan: id, ngayMoi: g.NgayKetThucMoi, phi: g.TienBoSung },
      );
      await notify(
        c,
        d.MaNguoiDungKH,
        'Kết quả gia hạn thuê',
        body.agree
          ? 'Đã duyệt đến ' + g.NgayKetThucMoi
          : 'Từ chối: ' + body.lyDo,
        '/customer/rentals?id=' + g.MaDT,
        'extension-result-' + id,
      );
      return { success: true };
    });
  }
}
