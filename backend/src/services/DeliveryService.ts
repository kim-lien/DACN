import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import * as sql from '../config/Postgres';
import { pgTimestamp } from '../config/Postgres';
import { advancePurchase, advanceRental } from './OrderWorkflows';
import { AssetService } from './AssetService';
import { relocateRental } from './RentalLocations';
import { assertScheduleAvailable, assertNoWorkInProgress } from './Scheduling';
import { assertNoCareInProgress, cancelPendingRentalCare } from './RentalCare';
import {
  coordinatePair,
  history,
  idValue,
  notify,
  notifyRole,
  QueryClient,
  requireRoles,
  roles,
  textValue,
  timestampValue,
  transaction,
} from './WorkflowCommon';
type TaskInput = {
  maDH?: number;
  maDT?: number;
  maNV: number;
  loaiCongViec: string;
  ngayHen: string;
  ghiChu?: string;
  kinhDo?: number;
  viDo?: number;
};
type TaskUpdate = {
  trangThai?: string;
  ketQua?: string;
  maNV?: number;
  ngayHen?: string;
  kiemTra?: { maCay: number; tinhTrang: string }[];
};
@Injectable()
export class DeliveryService {
  constructor(
    private readonly db: DatabaseConfig,
    private readonly assets: AssetService,
  ) {}
  async worker(c: QueryClient, id: number) {
    const worker = (
      await c.query(
        `SELECT nv."MaNV",nv."MaNguoiDung" FROM public."NhanVien" nv JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" WHERE nv."MaNV"=$1 AND nv."TrangThai"=1 AND n."TrangThai"=1 AND r."TenVaiTro"='Nhân viên giao nhận'`,
        [id],
      )
    ).rows[0];
    if (!worker)
      throw new BadRequestException('Chọn nhân viên giao nhận đang hoạt động');
    return worker;
  }
  async row(c: QueryClient, user: CurrentUser, id: number, lock = false) {
    const row = (
      await c.query(
        `SELECT g.*,COALESCE(dh."MaKH",dt."MaKH") AS "MaKH",COALESCE(dh."MaNV",dt."MaNV") AS "MaNVXuLy",kh."MaNguoiDung" AS "MaNguoiDungKH",dc."TenNguoiNhan",dc."SDT",nd."HoTen" AS "TenKhachHang",nv."MaNguoiDung" AS "MaNguoiDungNV" FROM public."CongViecGiaoNhan" g LEFT JOIN public."DonHang" dh ON dh."MaDH"=g."MaDH" LEFT JOIN public."DonThue" dt ON dt."MaDT"=g."MaDT" JOIN public."KhachHang" kh ON kh."MaKH"=COALESCE(dh."MaKH",dt."MaKH") JOIN public."NguoiDung" nd ON nd."MaNguoiDung"=kh."MaNguoiDung" JOIN public."DiaChi" dc ON dc."MaDiaChi"=COALESCE(dh."MaDiaChiGiao",dt."MaDiaChiGiao") JOIN public."NhanVien" nv ON nv."MaNV"=g."MaNV" WHERE g."MaCongViec"=$1 ${lock ? 'FOR UPDATE OF g' : ''}`,
        [id],
      )
    ).rows[0];
    if (!row) throw new NotFoundException('Không tìm thấy công việc giao nhận');
    if (
      user.role === roles.admin ||
      (user.role === roles.delivery && user.maNV && row.MaNV === user.maNV) ||
      (user.role === roles.staff && user.maNV && row.MaNVXuLy === user.maNV) ||
      (user.role === roles.customer && user.maKH && row.MaKH === user.maKH)
    )
      return row;
    throw new ForbiddenException('Công việc không được phân công cho bạn');
  }
  async list(user: CurrentUser) {
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT g.*,n."HoTen" AS "TenNhanVien",khnd."HoTen" AS "TenKhachHang",dc."SDT",dc."TenNguoiNhan" FROM public."CongViecGiaoNhan" g JOIN public."NhanVien" nv ON nv."MaNV"=g."MaNV" JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" LEFT JOIN public."DonHang" dh ON dh."MaDH"=g."MaDH" LEFT JOIN public."DonThue" dt ON dt."MaDT"=g."MaDT" JOIN public."KhachHang" kh ON kh."MaKH"=COALESCE(dh."MaKH",dt."MaKH") JOIN public."NguoiDung" khnd ON khnd."MaNguoiDung"=kh."MaNguoiDung" JOIN public."DiaChi" dc ON dc."MaDiaChi"=COALESCE(dh."MaDiaChiGiao",dt."MaDiaChiGiao") WHERE ($1='Quản trị viên' OR ($1='Nhân viên giao nhận' AND g."MaNV"=$2) OR ($1='Nhân viên' AND COALESCE(dh."MaNV",dt."MaNV")=$2) OR ($1='Khách hàng' AND kh."MaKH"=$3)) ORDER BY g."NgayHen" DESC,g."MaCongViec" DESC LIMIT 500`,
          [user.role, user.maNV, user.maKH],
        )
    ).rows;
  }
  async taskAssets(
    c: QueryClient,
    row: { MaDH: number | null; MaDT: number | null },
  ) {
    if (
      row.MaDT &&
      (
        await c.query(
          `SELECT 1 FROM public."DonThue" WHERE "MaDT"=$1 AND "TrangThai" IN('Đã trả','Đã hủy')`,
          [row.MaDT],
        )
      ).rowCount
    ) {
      return (
        await c.query(
          `SELECT c."MaCay",ct."MaCayThucTe" AS "MaDinhDanh",'Đã kết thúc hợp đồng'::text AS "TrangThai",COALESCE(ct."TinhTrangKhiTra",ct."TinhTrangKhiGiao") AS "TinhTrang",p."TenSP",ct."MaCTDT",ct."TinhTrangKhiGiao",ct."TinhTrangKhiTra" FROM public."ChiTietDonThue" ct JOIN public."SanPham" p ON p."MaSP"=ct."MaSP" LEFT JOIN public."CayTrongKho" c ON c."MaDinhDanh"=ct."MaCayThucTe" WHERE ct."MaDT"=$1 ORDER BY ct."MaCTDT"`,
          [row.MaDT],
        )
      ).rows;
    }
    return (
      await c.query(
        `SELECT c."MaCay",c."MaDinhDanh",c."TrangThai",c."TinhTrang",p."TenSP",ct."MaCTDT",ct."TinhTrangKhiGiao",ct."TinhTrangKhiTra" FROM public."CayTrongKho" c JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."SanPham" p ON p."MaSP"=t."MaSP" JOIN public."PhanBoTonKho" a ON a."MaPhanBo"=c."MaPhanBo" LEFT JOIN public."ChiTietDonHang" dh ON dh."MaCTDH"=a."MaCTDH" LEFT JOIN public."ChiTietDonThue" ct ON ct."MaCTDT"=a."MaCTDT" WHERE (($1::integer IS NOT NULL AND dh."MaDH"=$1) OR ($2::integer IS NOT NULL AND ct."MaDT"=$2)) ORDER BY c."MaCay"`,
        [row.MaDH, row.MaDT],
      )
    ).rows;
  }
  async detail(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native,
      task = await this.row(c, user, id);
    const historyRows = (
      await c.query(
        `SELECT l.*,n."HoTen" FROM public."LichSuNghiepVu" l LEFT JOIN public."NguoiDung" n ON n."MaNguoiDung"=l."MaNguoiDung" WHERE l."DoiTuong"='CongViecGiaoNhan' AND l."MaDoiTuong"=$1 ORDER BY l."MaLichSu" DESC`,
        [id],
      )
    ).rows;
    return {
      task,
      assets: await this.taskAssets(c, task),
      history: historyRows,
    };
  }
  async create(user: CurrentUser, body: TaskInput) {
    requireRoles(user, roles.admin);
    if (
      !body ||
      !['Giao hàng mua', 'Giao cây thuê', 'Thu hồi cây'].includes(
        body.loaiCongViec,
      ) ||
      Number(!!body.maDH) + Number(!!body.maDT) !== 1 ||
      (body.loaiCongViec === 'Giao hàng mua') !== !!body.maDH
    )
      throw new BadRequestException(
        'Chọn đúng loại công việc và một đơn liên quan',
      );
    const when = timestampValue(body.ngayHen);
    if (when.getTime() < Date.now() - 60000)
      throw new BadRequestException('Ngày hẹn phải ở tương lai');
    return transaction(this.db.getConnection().native, async (c) => {
      const purchase = !!body.maDH,
        orderId = idValue(purchase ? body.maDH : body.maDT);
      const order = (
        await c.query(
          purchase
            ? `SELECT d.*,dc."KinhDo",dc."ViDo",dc."DiaChiChiTiet",dc."TinhThanh",kh."MaNguoiDung" AS "MaNguoiDungKH" FROM public."DonHang" d JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE d."MaDH"=$1 FOR UPDATE OF d`
            : `SELECT d.*,dc."KinhDo",dc."ViDo",dc."DiaChiChiTiet",dc."TinhThanh",kh."MaNguoiDung" AS "MaNguoiDungKH" FROM public."DonThue" d JOIN public."DiaChi" dc ON dc."MaDiaChi"=d."MaDiaChiGiao" JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE d."MaDT"=$1 FOR UPDATE OF d`,
          [orderId],
        )
      ).rows[0];
      const allowed = purchase
        ? ['Đang chuẩn bị', 'Đang giao']
        : body.loaiCongViec === 'Giao cây thuê'
          ? ['Đã xác nhận']
          : ['Đang thuê', 'Chờ trả cây'];
      if (!order || !allowed.includes(order.TrangThai))
        throw new BadRequestException('Đơn chưa sẵn sàng cho công việc này');
      if (
        body.loaiCongViec === 'Thu hồi cây' &&
        (
          await c.query(
            `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND "LoaiCongViec"='Thu hồi cây' AND "TrangThai"='Hoàn tất'`,
            [orderId],
          )
        ).rowCount
      )
        throw new BadRequestException(
          'Cây đã được thu hồi, đang chờ kiểm tra nhập kho',
        );
      const worker = await this.worker(c, idValue(body.maNV));
      const point = coordinatePair(
        body.kinhDo ?? order.KinhDo,
        body.viDo ?? order.ViDo,
      );
      if (point.lng === null || point.lat === null)
        throw new BadRequestException(
          'Cập nhật tọa độ giao nhận trước khi phân công',
        );
      await assertScheduleAvailable(c, worker.MaNV, when);
      const row = (
        await c.query(
          `INSERT INTO public."CongViecGiaoNhan"("MaDH","MaDT","LoaiCongViec","MaNV","NgayHen","DiaChi","KinhDo","ViDo","GhiChu") VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            purchase ? orderId : null,
            purchase ? null : orderId,
            body.loaiCongViec,
            worker.MaNV,
            pgTimestamp(when),
            [order.DiaChiChiTiet, order.TinhThanh].join(', '),
            point.lng,
            point.lat,
            body.ghiChu ? textValue(body.ghiChu, 'Ghi chú', 1000) : null,
          ],
        )
      ).rows[0];
      await history(
        c,
        user,
        'CongViecGiaoNhan',
        row.MaCongViec,
        'Phân công giao nhận',
      );
      await notify(
        c,
        worker.MaNguoiDung,
        'Nhiệm vụ giao nhận mới',
        body.loaiCongViec + ' #' + row.MaCongViec,
        '/delivery/tasks?id=' + row.MaCongViec,
        'task-new-' + row.MaCongViec,
      );
      await notify(
        c,
        order.MaNguoiDungKH,
        'Đã lên lịch giao nhận',
        body.loaiCongViec,
        '/customer/my-orders',
        'task-new-' + row.MaCongViec,
      );
      return { success: true, ...row };
    });
  }
  async update(user: CurrentUser, id: number, body: TaskUpdate) {
    requireRoles(user, roles.admin, roles.delivery);
    const tx = new sql.Transaction(this.db.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const c = tx.client!,
        g = await this.row(c, user, id, true);
      if (body.maNV || body.ngayHen) {
        requireRoles(user, roles.admin);
        if (g.TrangThai !== 'Chờ nhận')
          throw new BadRequestException('Chỉ điều chỉnh nhiệm vụ chưa nhận');
        const worker = await this.worker(
            c,
            body.maNV ? idValue(body.maNV) : g.MaNV,
          ),
          when = body.ngayHen
            ? timestampValue(body.ngayHen)
            : new Date(g.NgayHen);
        if (when.getTime() < Date.now())
          throw new BadRequestException('Ngày hẹn phải ở tương lai');
        await assertScheduleAvailable(c, worker.MaNV, when, { taskId: id });
        await c.query(
          `UPDATE public."CongViecGiaoNhan" SET "MaNV"=$1,"NgayHen"=$2 WHERE "MaCongViec"=$3`,
          [worker.MaNV, pgTimestamp(when), id],
        );
        await history(
          c,
          user,
          'CongViecGiaoNhan',
          id,
          'Điều chỉnh phân công/lịch',
        );
        await notify(
          c,
          worker.MaNguoiDung,
          'Nhiệm vụ được điều chỉnh',
          g.LoaiCongViec,
          '/delivery/tasks?id=' + id,
          'task-change-' + id + '-' + Date.now(),
        );
        await tx.commit();
        return { success: true };
      }
      const state = body.trangThai,
        allowed: Record<string, string[]> = {
          'Chờ nhận': ['Đã nhận', 'Đã hủy'],
          'Đã nhận': ['Đang thực hiện', 'Đã hủy'],
          'Đang thực hiện': ['Hoàn tất', 'Thất bại'],
        };
      if (!state || !allowed[g.TrangThai]?.includes(state))
        throw new BadRequestException(
          'Chuyển trạng thái giao nhận không hợp lệ',
        );
      if (state === 'Đã hủy') requireRoles(user, roles.admin);
      if (
        state === 'Đang thực hiện' &&
        new Date(g.NgayHen).getTime() > Date.now() + 3600000
      )
        throw new BadRequestException('Chưa đến thời gian giao nhận');
      const result = ['Hoàn tất', 'Thất bại', 'Đã hủy'].includes(state)
        ? textValue(body.ketQua, 'Kết quả/lý do', 2000)
        : (body.ketQua?.trim() ?? null);
      await c.query(
        `UPDATE public."CongViecGiaoNhan" SET "TrangThai"=$1::varchar,"KetQua"=$2,"NgayHoanTat"=CASE WHEN $1 IN('Hoàn tất','Thất bại') THEN LOCALTIMESTAMP(0) ELSE NULL END WHERE "MaCongViec"=$3`,
        [state === 'Hoàn tất' ? 'Đang thực hiện' : state, result, id],
      );
      const assets = await this.taskAssets(c, g);
      if (state === 'Đang thực hiện') {
        await assertNoWorkInProgress(c, g.MaNV, { taskId: id });
        if (g.LoaiCongViec === 'Thu hồi cây')
          await assertNoCareInProgress(c, g.MaDT);
        if (g.MaDH) {
          const order = (
            await c.query(
              `SELECT "TrangThai" FROM public."DonHang" WHERE "MaDH"=$1 FOR UPDATE`,
              [g.MaDH],
            )
          ).rows[0];
          if (order.TrangThai === 'Đang chuẩn bị')
            await advancePurchase(tx, user, g.MaDH, 'Đang giao', id);
          else if (order.TrangThai !== 'Đang giao')
            throw new BadRequestException('Đơn không còn sẵn sàng giao');
        } else {
          const order = (
            await c.query(
              `SELECT "TrangThai" FROM public."DonThue" WHERE "MaDT"=$1 FOR UPDATE`,
              [g.MaDT],
            )
          ).rows[0];
          if (
            !order ||
            (g.LoaiCongViec === 'Giao cây thuê'
              ? order.TrangThai !== 'Đã xác nhận'
              : !['Đang thuê', 'Chờ trả cây'].includes(order.TrangThai))
          )
            throw new BadRequestException('Đơn thuê đã thay đổi');
        }
        await c.query(
          `UPDATE public."CayTrongKho" SET "TrangThai"=$1 WHERE "MaCay"=ANY($2::integer[])`,
          [
            g.LoaiCongViec === 'Thu hồi cây' ? 'Đang thu hồi' : 'Đang giao',
            assets.map((a) => a.MaCay),
          ],
        );
      }
      if (state === 'Hoàn tất') {
        if (!assets.length)
          throw new BadRequestException('Chưa phân bổ mã cây cho đơn');
        if (g.MaDT) {
          if (
            !Array.isArray(body.kiemTra) ||
            body.kiemTra.length !== assets.length ||
            new Set(body.kiemTra.map((x) => x.maCay)).size !== assets.length
          )
            throw new BadRequestException('Ghi nhận hiện trạng cho từng cây');
          for (const asset of assets) {
            const inspection = body.kiemTra.find(
              (x) => x.maCay === asset.MaCay,
            );
            if (!inspection)
              throw new BadRequestException(
                'Thiếu hiện trạng cây ' + asset.MaDinhDanh,
              );
            const condition = textValue(
              inspection.tinhTrang,
              'Hiện trạng cây',
              500,
            );
            await c.query(
              g.LoaiCongViec === 'Thu hồi cây'
                ? `UPDATE public."ChiTietDonThue" SET "TinhTrangKhiTra"=$1 WHERE "MaCTDT"=$2`
                : `UPDATE public."ChiTietDonThue" SET "TinhTrangKhiGiao"=$1 WHERE "MaCTDT"=$2`,
              [condition, asset.MaCTDT],
            );
            await c.query(
              `UPDATE public."CayTrongKho" SET "TinhTrang"=$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=$2`,
              [condition, asset.MaCay],
            );
            await history(c, user, 'CayTrongKho', asset.MaCay, g.LoaiCongViec, {
              maCongViec: id,
              maDT: g.MaDT,
              tinhTrang: condition,
            });
          }
          if (g.LoaiCongViec === 'Giao cây thuê')
            await advanceRental(tx, user, g.MaDT, 'Đang thuê', id);
          else {
            const d = (
              await c.query(
                `SELECT "TrangThai" FROM public."DonThue" WHERE "MaDT"=$1 FOR UPDATE`,
                [g.MaDT],
              )
            ).rows[0];
            if (d.TrangThai === 'Đang thuê')
              await advanceRental(tx, user, g.MaDT, 'Chờ trả cây', id);
            else if (d.TrangThai !== 'Chờ trả cây')
              throw new BadRequestException('Đơn không ở trạng thái thu hồi');
            await c.query(
              `UPDATE public."CayTrongKho" SET "TrangThai"='Chờ nhận kho' WHERE "MaCay"=ANY($1::integer[])`,
              [assets.map((a) => a.MaCay)],
            );
            await cancelPendingRentalCare(
              c,
              user,
              g.MaDT,
              'Cây đã được thu hồi về kho',
            );
          }
        } else await advancePurchase(tx, user, g.MaDH, 'Đã giao', id);
        await c.query(
          `UPDATE public."CongViecGiaoNhan" SET "TrangThai"='Hoàn tất',"NgayHoanTat"=LOCALTIMESTAMP(0) WHERE "MaCongViec"=$1`,
          [id],
        );
      }
      if (state === 'Thất bại' || state === 'Đã hủy')
        await c.query(
          `UPDATE public."CayTrongKho" SET "TrangThai"=$1 WHERE "MaCay"=ANY($2::integer[]) AND "TrangThai" IN('Đang giao','Đang thu hồi')`,
          [
            g.LoaiCongViec === 'Thu hồi cây' ? 'Đang thuê' : 'Giữ chỗ',
            assets.map((a) => a.MaCay),
          ],
        );
      await history(c, user, 'CongViecGiaoNhan', id, 'Trạng thái: ' + state, {
        ketQua: result,
      });
      await notify(
        c,
        g.MaNguoiDungKH,
        'Cập nhật giao nhận',
        g.LoaiCongViec + ' · ' + state,
        '/customer/my-orders',
        'task-state-' + id + '-' + state,
      );
      await notifyRole(
        c,
        roles.admin,
        'Cập nhật công việc giao nhận',
        '#' + id + ' · ' + state,
        '/admin/delivery?id=' + id,
        'task-state-' + id + '-' + state,
      );
      await tx.commit();
      return { success: true };
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
  async photos(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native;
    await this.row(c, user, id);
    return (
      await c.query(
        `SELECT "MaAnh","Mime","NoiDungAnh","ChuThich","NgayTao" FROM public."AnhNghiepVu" WHERE "MaCongViec"=$1 ORDER BY "MaAnh" DESC LIMIT 10`,
        [id],
      )
    ).rows.map(({ NoiDungAnh, ...row }) => ({
      ...row,
      dataUrl: `data:${row.Mime};base64,${(NoiDungAnh as Buffer).toString('base64')}`,
    }));
  }
  async addPhoto(
    user: CurrentUser,
    id: number,
    body: { dataUrl: string; chuThich?: string },
  ) {
    requireRoles(user, roles.admin, roles.delivery);
    const image = this.assets.decodePhoto(body?.dataUrl);
    return transaction(this.db.getConnection().native, async (c) => {
      const task = await this.row(c, user, id, true);
      if (
        !['Đã nhận', 'Đang thực hiện', 'Hoàn tất', 'Thất bại'].includes(
          task.TrangThai,
        )
      )
        throw new BadRequestException('Nhận nhiệm vụ trước khi bổ sung ảnh');
      if (
        Number(
          (
            await c.query(
              `SELECT count(*) AS n FROM public."AnhNghiepVu" WHERE "MaCongViec"=$1`,
              [id],
            )
          ).rows[0].n,
        ) >= 10
      )
        throw new BadRequestException('Mỗi nhiệm vụ tối đa 10 ảnh');
      const row = (
        await c.query(
          `INSERT INTO public."AnhNghiepVu"("MaCongViec","MaNguoiDung","Mime","NoiDungAnh","ChuThich") VALUES($1,$2,$3,$4,$5) RETURNING "MaAnh"`,
          [
            id,
            user.sub,
            image.mime,
            image.bytes,
            body.chuThich ? textValue(body.chuThich, 'Chú thích', 500) : null,
          ],
        )
      ).rows[0];
      await history(c, user, 'CongViecGiaoNhan', id, 'Bổ sung ảnh giao nhận', {
        maAnh: row.MaAnh,
      });
      return { success: true, ...row };
    });
  }
}
