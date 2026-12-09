import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import * as sql from '../config/Postgres';
type User = {
  role?: string;
  maNV?: number | null;
  maKH?: number | null;
  sub?: number;
};
type Inspection = {
  maCTDT: number;
  tinhTrang: string;
  nguyenNhan?: string;
  trachNhiem: string;
  tienBoiThuong: number;
};
@Injectable()
export class RentalSettlementService {
  constructor(private readonly database: DatabaseConfig) {}
  private async order(
    c: Pick<NonNullable<sql.Transaction['client']>, 'query'>,
    user: User,
    id: number,
    lock = false,
  ) {
    const row = (
      await c.query(
        `SELECT * FROM public."DonThue" WHERE "MaDT"=$1 ${lock ? 'FOR UPDATE' : ''}`,
        [id],
      )
    ).rows[0];
    if (!row) throw new NotFoundException('Không tìm thấy đơn thuê');
    if (
      user.role === 'Quản trị viên' ||
      (user.role === 'Nhân viên' && user.maNV && row.MaNV === user.maNV) ||
      (user.role === 'Khách hàng' && user.maKH && row.MaKH === user.maKH)
    )
      return row;
    throw new ForbiddenException('Đơn thuê không thuộc quyền truy cập');
  }
  async detail(user: User, id: number) {
    const c = this.database.getConnection().native;
    const order = await this.order(c, user, id);
    const items = (
      await c.query(
        `SELECT ct.*,sp."TenSP" FROM public."ChiTietDonThue" ct JOIN public."SanPham" sp ON sp."MaSP"=ct."MaSP" WHERE ct."MaDT"=$1 ORDER BY ct."MaCTDT"`,
        [id],
      )
    ).rows;
    const balance =
      (
        await c.query(
          `SELECT * FROM public."vwQuyetToanThue" WHERE "MaDT"=$1`,
          [id],
        )
      ).rows[0] ?? null;
    const payments = (
      await c.query(
        `SELECT "MaTT","LoaiThanhToan","SoTien","TrangThai" FROM public."ThanhToan" WHERE "MaDT"=$1 ORDER BY "MaTT"`,
        [id],
      )
    ).rows;
    return { order, items, balance, payments };
  }
  async inspect(user: User, id: number, body: Inspection) {
    if (!['Quản trị viên', 'Nhân viên'].includes(user.role ?? ''))
      throw new ForbiddenException();
    if (
      !body ||
      !Number.isSafeInteger(body.maCTDT) ||
      !body.tinhTrang?.trim() ||
      body.tinhTrang.length > 500 ||
      (body.nguyenNhan?.length ?? 0) > 500 ||
      ![
        'Không có lỗi',
        'Lỗi cửa hàng',
        'Lỗi khách hàng',
        'Tranh chấp',
      ].includes(body.trachNhiem) ||
      !Number.isFinite(body.tienBoiThuong) ||
      body.tienBoiThuong < 0 ||
      (body.trachNhiem !== 'Lỗi khách hàng' && body.tienBoiThuong !== 0)
    )
      throw new BadRequestException(
        'Thông tin kiểm tra hoặc bồi thường không hợp lệ',
      );
    const tx = new sql.Transaction(this.database.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const order = await this.order(tx.client!, user, id, true);
      if (order.TrangThai !== 'Chờ trả cây')
        throw new BadRequestException('Chỉ kiểm tra khi đơn đang chờ trả cây');
      const item = (
        await tx.client!.query(
          `SELECT * FROM public."ChiTietDonThue" WHERE "MaDT"=$1 AND "MaCTDT"=$2 FOR UPDATE`,
          [id, body.maCTDT],
        )
      ).rows[0];
      if (!item) throw new NotFoundException('Chi tiết thuê không thuộc đơn');
      if (body.tienBoiThuong > Number(item.GiaTriCayKhiGiao))
        throw new BadRequestException(
          'Bồi thường không được vượt giá trị cây lúc giao',
        );
      await tx.client!.query(
        `UPDATE public."ChiTietDonThue" SET "TinhTrangKhiTra"=$1,"NguyenNhanHuHong"=$2,"TrachNhiem"=$3,"TienBoiThuongDuKien"=$4,"TienBoiThuongChot"=0,"KhachDongYBoiThuong"=0,"NgayKiemTra"=LOCALTIMESTAMP(0),"MaNVKiemTra"=$5 WHERE "MaCTDT"=$6`,
        [
          body.tinhTrang.trim(),
          body.nguyenNhan?.trim() ?? '',
          body.trachNhiem,
          body.tienBoiThuong,
          user.maNV ?? order.MaNV,
          body.maCTDT,
        ],
      );
      await this.audit(tx, user, id, 'Kiểm tra cây trả', {
        maCTDT: body.maCTDT,
        tienBoiThuong: body.tienBoiThuong,
      });
      await tx.commit();
      return { success: true };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
  async compensation(user: User, id: number, itemId: number, agree: boolean) {
    if (user.role !== 'Khách hàng')
      throw new ForbiddenException('Chỉ khách hàng được xác nhận bồi thường');
    if (typeof agree !== 'boolean')
      throw new BadRequestException(
        'Cần xác nhận đồng ý hoặc yêu cầu đối chiếu',
      );
    const tx = new sql.Transaction(this.database.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const order = await this.order(tx.client!, user, id, true);
      if (order.TrangThai !== 'Chờ trả cây')
        throw new BadRequestException('Đơn không ở bước xác nhận trả cây');
      const item = (
        await tx.client!.query(
          `SELECT * FROM public."ChiTietDonThue" WHERE "MaDT"=$1 AND "MaCTDT"=$2 FOR UPDATE`,
          [id, itemId],
        )
      ).rows[0];
      if (
        !item ||
        !item.NgayKiemTra ||
        item.TrachNhiem !== 'Lỗi khách hàng' ||
        Number(item.TienBoiThuongDuKien) <= 0
      )
        throw new BadRequestException('Chưa có đề nghị bồi thường hợp lệ');
      await tx.client!.query(
        `UPDATE public."ChiTietDonThue" SET "KhachDongYBoiThuong"=$1::smallint,"TienBoiThuongChot"=CASE WHEN $1::smallint=1 THEN "TienBoiThuongDuKien" ELSE 0 END,"TrachNhiem"=CASE WHEN $1::smallint=1 THEN 'Lỗi khách hàng' ELSE 'Tranh chấp' END WHERE "MaCTDT"=$2`,
        [agree ? 1 : 0, itemId],
      );
      await this.audit(
        tx,
        user,
        id,
        agree ? 'Đồng ý bồi thường' : 'Yêu cầu đối chiếu bồi thường',
        { maCTDT: itemId },
      );
      await tx.commit();
      return { success: true };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
  async settle(user: User, id: number) {
    if (user.role !== 'Quản trị viên')
      throw new ForbiddenException('Chỉ quản trị viên được lập quyết toán');
    const tx = new sql.Transaction(this.database.getConnection());
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const order = await this.order(tx.client!, user, id, true);
      if (order.TrangThai !== 'Đã trả')
        throw new BadRequestException('Phải nhận trả cây trước khi quyết toán');
      if (
        ['Chờ thanh toán', 'Đã quyết toán'].includes(order.TrangThaiQuyetToan)
      ) {
        await tx.commit();
        return { success: true, alreadyCreated: true };
      }
      const settled = (
        await tx.client!.query(`SELECT * FROM public."spQuyetToanThue"($1)`, [
          id,
        ])
      ).rows[0];
      const charge = Number(settled.SoTienPhaiThuThem),
        refund = Number(settled.SoTienHoanKhach);
      if (charge > 0 || refund > 0)
        await tx.client!.query(
          `INSERT INTO public."ThanhToan"("MaDT","LoaiThanhToan","SoTien","PhuongThuc","GhiChu") VALUES($1,$2,$3,'Chuyển khoản','Quyết toán thuê cây')`,
          [id, refund > 0 ? 'Hoàn cọc' : 'Bồi thường', refund || charge],
        );
      await this.audit(tx, user, id, 'Lập quyết toán', settled);
      await tx.commit();
      return { success: true, ...settled };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
  private async audit(
    tx: sql.Transaction,
    user: User,
    id: number,
    action: string,
    data: object,
  ) {
    await tx.client!.query(
      `INSERT INTO public."NhatKyQuanTri"("MaNguoiDung","DoiTuong","MaDoiTuong","ThaoTac","DuLieu") VALUES($1,'DonThue',$2,$3,$4::jsonb)`,
      [user.sub ?? null, id, action, JSON.stringify(data)],
    );
  }
}
