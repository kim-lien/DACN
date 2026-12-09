import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import { pgTimestamp } from '../config/Postgres';
import {
  assertPlantScheduleAvailable,
  assertScheduleAvailable,
  assertNoWorkInProgress,
} from './Scheduling';
import { updateAssetHealth } from './AssetInventory';
import {
  history,
  idValue,
  moneyValue,
  notify,
  requireRoles,
  roles,
  textValue,
  timestampValue,
  transaction,
  QueryClient,
} from './WorkflowCommon';
@Injectable()
export class CareService {
  constructor(private readonly db: DatabaseConfig) {}
  async row(c: QueryClient, user: CurrentUser, id: number, lock = false) {
    const row = (
      await c.query(
        `SELECT l.*,kh."MaNguoiDung" AS "MaNguoiDungKH",d."MaKH",nv."MaNguoiDung" AS "MaNguoiDungNV",c."MaDinhDanh",c."TrangThai" AS "TrangThaiCay",CASE WHEN l."MaDT" IS NULL THEN k."DiaChi" ELSE dc."DiaChiChiTiet" END AS "DiaChi",CASE WHEN l."MaDT" IS NULL THEN k."KinhDo" ELSE dc."KinhDo" END AS "KinhDo",CASE WHEN l."MaDT" IS NULL THEN k."ViDo" ELSE dc."ViDo" END AS "ViDo" FROM public."LichChamSoc" l JOIN public."CayTrongKho" c ON c."MaCay"=l."MaCay" JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."Kho" k ON k."MaKho"=t."MaKho" JOIN public."NhanVien" nv ON nv."MaNV"=l."MaNV" LEFT JOIN public."DonThue" d ON d."MaDT"=l."MaDT" LEFT JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" LEFT JOIN public."DiaChi" dc ON dc."MaDiaChi"=l."MaDiaChi" WHERE l."MaLichCS"=$1 ${lock ? 'FOR UPDATE OF l' : ''}`,
        [id],
      )
    ).rows[0];
    if (!row) throw new NotFoundException('Không tìm thấy lịch chăm sóc');
    if (
      user.role === roles.admin ||
      (user.role === roles.staff && row.MaNV === user.maNV && user.maNV) ||
      (user.role === roles.customer && row.MaKH === user.maKH && user.maKH)
    )
      return row;
    throw new ForbiddenException('Lịch không thuộc quyền truy cập');
  }
  async list(user: CurrentUser) {
    requireRoles(user, roles.admin, roles.staff, roles.customer);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT l.*,c."MaDinhDanh",p."TenSP",nd."HoTen" AS "TenNhanVien",CASE WHEN l."MaDT" IS NULL THEN k."DiaChi" ELSE dc."DiaChiChiTiet" END AS "DiaChi",CASE WHEN l."MaDT" IS NULL THEN k."KinhDo" ELSE dc."KinhDo" END AS "KinhDo",CASE WHEN l."MaDT" IS NULL THEN k."ViDo" ELSE dc."ViDo" END AS "ViDo",COALESCE(dc."TinhThanh",k."TenKho") AS "KhuVuc",khnd."HoTen" AS "TenKhachHang" FROM public."LichChamSoc" l JOIN public."CayTrongKho" c ON c."MaCay"=l."MaCay" JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."SanPham" p ON p."MaSP"=t."MaSP" JOIN public."Kho" k ON k."MaKho"=t."MaKho" JOIN public."NhanVien" nv ON nv."MaNV"=l."MaNV" JOIN public."NguoiDung" nd ON nd."MaNguoiDung"=nv."MaNguoiDung" LEFT JOIN public."DonThue" d ON d."MaDT"=l."MaDT" LEFT JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" LEFT JOIN public."NguoiDung" khnd ON khnd."MaNguoiDung"=kh."MaNguoiDung" LEFT JOIN public."DiaChi" dc ON dc."MaDiaChi"=l."MaDiaChi" WHERE ($1='Quản trị viên' OR ($1='Nhân viên' AND l."MaNV"=$2) OR ($1='Khách hàng' AND d."MaKH"=$3)) ORDER BY l."NgayHen" DESC LIMIT 500`,
          [user.role, user.maNV, user.maKH],
        )
    ).rows;
  }
  async detail(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native,
      row = await this.row(c, user, id);
    return {
      care: row,
      history: (
        await c.query(
          `SELECT l.*,n."HoTen" FROM public."LichSuNghiepVu" l LEFT JOIN public."NguoiDung" n ON n."MaNguoiDung"=l."MaNguoiDung" WHERE l."DoiTuong"='LichChamSoc' AND l."MaDoiTuong"=$1 ORDER BY l."MaLichSu" DESC`,
          [id],
        )
      ).rows,
    };
  }
  async staff(c: QueryClient, id: number) {
    const row = (
      await c.query(
        `SELECT nv."MaNV",nv."MaNguoiDung" FROM public."NhanVien" nv JOIN public."NguoiDung" n ON n."MaNguoiDung"=nv."MaNguoiDung" JOIN public."VaiTro" r ON r."MaVaiTro"=n."MaVaiTro" WHERE nv."MaNV"=$1 AND nv."TrangThai"=1 AND n."TrangThai"=1 AND r."TenVaiTro"='Nhân viên'`,
        [id],
      )
    ).rows[0];
    if (!row)
      throw new BadRequestException('Nhân viên chăm sóc không hoạt động');
    return row;
  }
  async context(c: QueryClient, care: { MaCay: number; MaDT: number | null }) {
    const asset = (
      await c.query(
        `SELECT a.*,ct."MaDT",d."TrangThai" AS "TrangThaiDon",d."TrangThaiQuyetToan" FROM public."CayTrongKho" a LEFT JOIN public."ChiTietDonThue" ct ON ct."MaCTDT"=a."MaCTDT" LEFT JOIN public."DonThue" d ON d."MaDT"=ct."MaDT" WHERE a."MaCay"=$1 FOR UPDATE OF a`,
        [care.MaCay],
      )
    ).rows[0];
    const valid =
      asset &&
      (care.MaDT
        ? asset.MaDT === care.MaDT &&
          asset.TrangThai === 'Đang thuê' &&
          asset.TrangThaiDon === 'Đang thuê' &&
          asset.TrangThaiQuyetToan === 'Chưa quyết toán'
        : !asset.MaCTDT &&
          ['Trong kho', 'Chờ kiểm tra', 'Bảo dưỡng', 'Ngừng sử dụng'].includes(
            asset.TrangThai,
          ));
    if (!valid)
      throw new BadRequestException(
        'Cây đã thay đổi vị trí, phân bổ hoặc hợp đồng; không thể tiếp tục lịch chăm sóc cũ',
      );
    return asset;
  }
  async create(
    user: CurrentUser,
    body: {
      maCay: number;
      maNV: number;
      ngayHen: string;
      noiDung: string;
      phiDuKien?: number;
    },
  ) {
    requireRoles(user, roles.admin);
    const id = idValue(body?.maCay),
      staffId = idValue(body.maNV),
      when = timestampValue(body.ngayHen),
      content = textValue(body.noiDung, 'Công việc', 1000),
      fee = moneyValue(body.phiDuKien ?? 0);
    if (when.getTime() < Date.now() - 60000)
      throw new BadRequestException('Ngày chăm sóc phải ở tương lai');
    return transaction(this.db.getConnection().native, async (c) => {
      const asset = (
        await c.query(
          `SELECT c.*,ct."MaDT",d."MaDiaChiGiao",d."NgayBatDau",d."NgayKetThuc",kh."MaNguoiDung" AS "MaNguoiDungKH" FROM public."CayTrongKho" c LEFT JOIN public."ChiTietDonThue" ct ON ct."MaCTDT"=c."MaCTDT" LEFT JOIN public."DonThue" d ON d."MaDT"=ct."MaDT" LEFT JOIN public."KhachHang" kh ON kh."MaKH"=d."MaKH" WHERE c."MaCay"=$1 FOR UPDATE OF c`,
          [id],
        )
      ).rows[0];
      if (
        !asset ||
        ['Đã bán', 'Đã loại', 'Giữ chỗ', 'Đang giao', 'Đang thu hồi'].includes(
          asset.TrangThai,
        ) ||
        asset.TrangThai === 'Chờ nhận kho'
      )
        throw new BadRequestException('Cây chưa thể lên lịch chăm sóc');
      const worker = await this.staff(c, staffId);
      await this.context(c, { MaCay: id, MaDT: asset.MaDT ?? null });
      const localDate = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(when);
      if (
        asset.MaDT &&
        (localDate < asset.NgayBatDau || localDate > asset.NgayKetThuc)
      )
        throw new BadRequestException(
          'Lịch chăm sóc phải trong thời gian thuê',
        );
      if (fee > 0 && !asset.MaDT)
        throw new BadRequestException(
          'Chăm sóc cây trong kho không thu phí khách hàng',
        );
      await assertPlantScheduleAvailable(c, id, when);
      await assertScheduleAvailable(c, staffId, when);
      const row = (
        await c.query(
          `INSERT INTO public."LichChamSoc"("MaCay","MaDT","MaNV","MaDiaChi","NgayHen","NoiDung","PhiDuKien") VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            id,
            asset.MaDT ?? null,
            staffId,
            asset.MaDiaChiGiao ?? null,
            pgTimestamp(when),
            content,
            fee,
          ],
        )
      ).rows[0];
      await history(c, user, 'LichChamSoc', row.MaLichCS, 'Tạo lịch chăm sóc', {
        maCay: id,
      });
      await notify(
        c,
        worker.MaNguoiDung,
        'Lịch chăm sóc mới',
        asset.MaDinhDanh + ' · ' + content,
        '/staff/care?id=' + row.MaLichCS,
        'care-new-' + row.MaLichCS,
      );
      if (asset.MaNguoiDungKH)
        await notify(
          c,
          asset.MaNguoiDungKH,
          'Xác nhận lịch chăm sóc',
          content,
          '/customer/care?id=' + row.MaLichCS,
          'care-new-' + row.MaLichCS,
        );
      return { success: true, ...row };
    });
  }
  async consent(user: CurrentUser, id: number, agree: boolean) {
    requireRoles(user, roles.customer);
    if (typeof agree !== 'boolean')
      throw new BadRequestException('Cần xác nhận đồng ý');
    return transaction(this.db.getConnection().native, async (c) => {
      const l = await this.row(c, user, id, true);
      if (l.TrangThai !== 'Chờ xác nhận')
        throw new BadRequestException('Lịch đã được xử lý');
      await this.context(c, l);
      await c.query(
        `UPDATE public."LichChamSoc" SET "KhachDongYPhi"=$1,"TrangThai"=$2 WHERE "MaLichCS"=$3`,
        [agree ? 1 : 0, agree ? 'Đã xác nhận' : 'Đã hủy', id],
      );
      await history(
        c,
        user,
        'LichChamSoc',
        id,
        agree ? 'Khách xác nhận lịch và phí' : 'Khách từ chối lịch',
        { phiDuKien: l.PhiDuKien },
      );
      await notify(
        c,
        l.MaNguoiDungNV,
        'Khách cập nhật lịch chăm sóc',
        agree ? 'Đã xác nhận' : 'Đã từ chối',
        '/staff/care?id=' + id,
        'care-consent-' + id + '-' + agree,
      );
      return { success: true };
    });
  }
  async update(
    user: CurrentUser,
    id: number,
    body: {
      trangThai: string;
      ketQua?: string;
      tinhTrang?: string;
      ngayHen?: string;
      maNV?: number;
      noiDung?: string;
    },
  ) {
    requireRoles(user, roles.admin, roles.staff);
    if (!body || typeof body !== 'object')
      throw new BadRequestException('Nội dung cập nhật không hợp lệ');
    return transaction(this.db.getConnection().native, async (c) => {
      const l = await this.row(c, user, id, true),
        state = body?.trangThai;
      const asset = state === 'Đã hủy' ? null : await this.context(c, l);
      if (body.ngayHen || body.maNV || body.noiDung) {
        requireRoles(user, roles.admin);
        if (['Đang thực hiện', 'Hoàn tất', 'Đã hủy'].includes(l.TrangThai))
          throw new BadRequestException('Không sửa lịch đã bắt đầu');
        const when = body.ngayHen
          ? timestampValue(body.ngayHen)
          : new Date(l.NgayHen);
        if (when.getTime() < Date.now())
          throw new BadRequestException('Ngày hẹn phải ở tương lai');
        const worker = await this.staff(
          c,
          body.maNV ? idValue(body.maNV) : l.MaNV,
        );
        if (l.MaDT) {
          const d = (
            await c.query(
              `SELECT "NgayBatDau","NgayKetThuc" FROM public."DonThue" WHERE "MaDT"=$1`,
              [l.MaDT],
            )
          ).rows[0];
          const date = new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(when);
          if (date < d.NgayBatDau || date > d.NgayKetThuc)
            throw new BadRequestException('Lịch nằm ngoài thời hạn thuê');
        }
        await assertPlantScheduleAvailable(c, l.MaCay, when, id);
        await assertScheduleAvailable(c, worker.MaNV, when, { careId: id });
        await c.query(
          `UPDATE public."LichChamSoc" SET "NgayHen"=$1,"MaNV"=$2,"NoiDung"=$3,"TrangThai"='Chờ xác nhận',"KhachDongYPhi"=0 WHERE "MaLichCS"=$4`,
          [
            pgTimestamp(when),
            worker.MaNV,
            body.noiDung
              ? textValue(body.noiDung, 'Công việc', 1000)
              : l.NoiDung,
            id,
          ],
        );
        await history(
          c,
          user,
          'LichChamSoc',
          id,
          'Điều chỉnh lịch và phân công',
        );
        await notify(
          c,
          worker.MaNguoiDung,
          'Lịch chăm sóc được điều chỉnh',
          l.MaDinhDanh,
          '/staff/care?id=' + id,
          'care-reschedule-' + id + '-' + when.toISOString(),
        );
        if (l.MaNguoiDungKH)
          await notify(
            c,
            l.MaNguoiDungKH,
            'Lịch chăm sóc thay đổi',
            'Vui lòng xác nhận lại thời gian',
            '/customer/care?id=' + id,
            'care-reschedule-' + id + '-' + when.toISOString(),
          );
        return { success: true };
      }
      const transitions: Record<string, string> = {
        'Chờ xác nhận': 'Đã xác nhận',
        'Đã xác nhận': 'Đang thực hiện',
        'Đang thực hiện': 'Hoàn tất',
      };
      if (
        !(
          state === 'Đã hủy' && !['Hoàn tất', 'Đã hủy'].includes(l.TrangThai)
        ) &&
        transitions[l.TrangThai] !== state
      )
        throw new BadRequestException('Chuyển trạng thái lịch không hợp lệ');
      if (l.PhiDuKien > 0 && !l.KhachDongYPhi && state !== 'Đã hủy')
        throw new BadRequestException(
          'Khách cần xác nhận phí trước khi thực hiện',
        );
      const result =
        state === 'Hoàn tất' || state === 'Đã hủy'
          ? textValue(body.ketQua, 'Kết quả chăm sóc', 3000)
          : (body.ketQua?.trim() ?? null);
      if (
        state === 'Đang thực hiện' &&
        new Date(l.NgayHen).getTime() > Date.now() + 3600000
      )
        throw new BadRequestException(
          'Chỉ bắt đầu chăm sóc trong vòng một giờ trước lịch hẹn',
        );
      if (state === 'Đang thực hiện') {
        await assertNoWorkInProgress(c, l.MaNV, { careId: id });
        if (
          (
            await c.query(
              `SELECT 1 FROM public."LichChamSoc" WHERE "MaCay"=$1 AND "MaLichCS"<>$2 AND "TrangThai"='Đang thực hiện'`,
              [l.MaCay, id],
            )
          ).rowCount
        )
          throw new BadRequestException(
            'Cây đang được chăm sóc trong một công việc khác',
          );
      }
      if (
        state === 'Đang thực hiện' &&
        !l.MaDT &&
        ['Trong kho', 'Chờ kiểm tra'].includes(asset.TrangThai)
      )
        await updateAssetHealth(
          c,
          user,
          l.MaCay,
          body.tinhTrang?.trim() ||
            asset.TinhTrang ||
            'Đang chăm sóc trong kho',
          'Bảo dưỡng',
        );
      if (state === 'Hoàn tất') {
        if (new Date(l.NgayHen).getTime() > Date.now())
          throw new BadRequestException('Chưa đến ngày thực hiện');
        if (l.MaDT) {
          const d = (
            await c.query(
              `SELECT * FROM public."DonThue" WHERE "MaDT"=$1 FOR UPDATE`,
              [l.MaDT],
            )
          ).rows[0];
          if (
            d.TrangThaiQuyetToan !== 'Chưa quyết toán' ||
            d.TrangThai === 'Đã hủy'
          )
            throw new BadRequestException('Đơn đã kết thúc đối soát');
        }
        if (Number(l.PhiDuKien) > 0)
          await c.query(
            `INSERT INTO public."ThanhToan"("MaDT","LoaiThanhToan","SoTien","PhuongThuc","GhiChu") VALUES($1,'Dịch vụ',$2,'Chuyển khoản',$3)`,
            [l.MaDT, l.PhiDuKien, 'Chăm sóc #' + id],
          );
        if (body.tinhTrang) {
          await c.query(
            `UPDATE public."CayTrongKho" SET "TinhTrang"=$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=$2`,
            [textValue(body.tinhTrang, 'Hiện trạng', 2000), l.MaCay],
          );
          await history(
            c,
            user,
            'CayTrongKho',
            l.MaCay,
            'Hoàn thành chăm sóc',
            { maLichCS: id, maDT: l.MaDT, ketQua: result },
          );
        }
      }
      await c.query(
        `UPDATE public."LichChamSoc" SET "TrangThai"=$1::varchar,"KetQua"=$2,"PhiThucTe"=CASE WHEN $1='Hoàn tất' THEN "PhiDuKien" ELSE "PhiThucTe" END,"NgayHoanTat"=CASE WHEN $1='Hoàn tất' THEN LOCALTIMESTAMP(0) ELSE "NgayHoanTat" END WHERE "MaLichCS"=$3`,
        [state, result, id],
      );
      await history(c, user, 'LichChamSoc', id, 'Trạng thái: ' + state, {
        ketQua: result,
      });
      if (l.MaNguoiDungKH)
        await notify(
          c,
          l.MaNguoiDungKH,
          'Cập nhật lịch chăm sóc',
          state,
          '/customer/care?id=' + id,
          'care-state-' + id + '-' + state,
        );
      return { success: true };
    });
  }
}
