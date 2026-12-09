import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';
import {
  history,
  notifyRole,
  QueryClient,
  requireRoles,
  roles,
  textValue,
  transaction,
} from './WorkflowCommon';
import { synchronizeAllAssets, updateAssetHealth } from './AssetInventory';
@Injectable()
export class AssetService {
  constructor(private readonly db: DatabaseConfig) {}
  async list(user: CurrentUser, q = '', state = '') {
    requireRoles(user, roles.admin, roles.staff);
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT c.*,p."TenSP",t."MaSP",t."MaKho",k."TenKho",ct."MaDT" FROM public."CayTrongKho" c JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."SanPham" p ON p."MaSP"=t."MaSP" JOIN public."Kho" k ON k."MaKho"=t."MaKho" LEFT JOIN public."ChiTietDonThue" ct ON ct."MaCTDT"=c."MaCTDT" WHERE concat_ws(' ',c."MaDinhDanh",p."TenSP",k."TenKho") ILIKE $1 AND ($2='' OR c."TrangThai"=$2) ORDER BY c."MaCay" DESC LIMIT 500`,
          ['%' + q.slice(0, 150) + '%', state],
        )
    ).rows;
  }
  async access(c: QueryClient, user: CurrentUser, id: number, write = false) {
    const asset = (
      await c.query(
        `SELECT c.*,t."MaSP",p."TenSP",k."TenKho",ct."MaDT",d."MaKH",d."MaNV" FROM public."CayTrongKho" c JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" JOIN public."Kho" k ON k."MaKho"=t."MaKho" JOIN public."SanPham" p ON p."MaSP"=t."MaSP" LEFT JOIN public."ChiTietDonThue" ct ON ct."MaCTDT"=c."MaCTDT" LEFT JOIN public."DonThue" d ON d."MaDT"=ct."MaDT" WHERE c."MaCay"=$1`,
        [id],
      )
    ).rows[0];
    if (!asset) throw new NotFoundException('Không tìm thấy cây');
    if (user.role === roles.admin) return asset;
    if (user.role === roles.staff) {
      if (
        !write ||
        !asset.MaDT ||
        asset.MaNV === user.maNV ||
        (
          await c.query(
            `SELECT 1 FROM public."LichChamSoc" WHERE "MaCay"=$1 AND "MaNV"=$2 AND "MaDT" IS NOT DISTINCT FROM $3::integer AND "TrangThai" NOT IN('Hoàn tất','Đã hủy')`,
            [id, user.maNV, asset.MaDT],
          )
        ).rowCount
      )
        return asset;
    }
    if (
      !write &&
      user.role === roles.customer &&
      asset.MaKH === user.maKH &&
      user.maKH
    )
      return asset;
    throw new ForbiddenException('Cây không thuộc quyền truy cập');
  }
  async detail(user: CurrentUser, id: number) {
    const c = this.db.getConnection().native,
      asset = await this.access(c, user, id);
    const events = (
      await c.query(
        `SELECT l.*,n."HoTen" FROM public."LichSuNghiepVu" l LEFT JOIN public."NguoiDung" n ON n."MaNguoiDung"=l."MaNguoiDung" WHERE l."DoiTuong"='CayTrongKho' AND l."MaDoiTuong"=$1 AND ($2<>'Khách hàng' OR l."DuLieu"->>'maCTDT'=$3::text OR l."DuLieu"->>'maDT'=$4::text) ORDER BY l."MaLichSu" DESC LIMIT 100`,
        [id, user.role, asset.MaCTDT, asset.MaDT],
      )
    ).rows;
    return { asset, history: events };
  }
  async health(
    user: CurrentUser,
    id: number,
    body: { tinhTrang: string; trangThai?: string },
  ) {
    requireRoles(user, roles.admin, roles.staff);
    const condition = textValue(body?.tinhTrang, 'Hiện trạng', 2000);
    return transaction(this.db.getConnection().native, async (c) => {
      await this.access(c, user, id, true);
      const result = await updateAssetHealth(
        c,
        user,
        id,
        condition,
        body.trangThai,
      );
      if (user.role === roles.staff)
        await notifyRole(
          c,
          roles.admin,
          'Cập nhật kiểm tra cây #' + id,
          condition,
          '/admin/assets?id=' + id,
          'asset-health-' + id + '-' + Date.now(),
        );
      return result;
    });
  }
  async sync(user: CurrentUser) {
    requireRoles(user, roles.admin);
    return transaction(this.db.getConnection().native, async (c) => ({
      success: true,
      stocks: await synchronizeAllAssets(c),
    }));
  }
  decodePhoto(data: unknown) {
    const value = textValue(data, 'Ảnh', 2900000),
      match =
        /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
          value,
        );
    if (!match) throw new BadRequestException('Chỉ nhận PNG, JPEG, WebP');
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.length > 2097152)
      throw new BadRequestException('Ảnh tối đa 2 MB');
    const valid =
      match[1] === 'image/png'
        ? bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : match[1] === 'image/jpeg'
          ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
          : bytes.toString('ascii', 0, 4) === 'RIFF' &&
            bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!valid)
      throw new BadRequestException('Nội dung ảnh không khớp định dạng');
    return { bytes, mime: match[1] };
  }
  async photos(user: CurrentUser, id: number) {
    requireRoles(user, roles.admin, roles.staff);
    const c = this.db.getConnection().native;
    await this.access(c, user, id);
    return (
      await c.query(
        `SELECT "MaAnh","Mime","NoiDungAnh","ChuThich","NgayTao" FROM public."AnhNghiepVu" WHERE "MaCay"=$1 ORDER BY "MaAnh" DESC LIMIT 10`,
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
    requireRoles(user, roles.admin, roles.staff);
    const photo = this.decodePhoto(body?.dataUrl);
    return transaction(this.db.getConnection().native, async (c) => {
      await this.access(c, user, id, true);
      if (
        Number(
          (
            await c.query(
              `SELECT count(*) AS n FROM public."AnhNghiepVu" WHERE "MaCay"=$1`,
              [id],
            )
          ).rows[0].n,
        ) >= 10
      )
        throw new BadRequestException('Mỗi cây lưu tối đa 10 ảnh kiểm tra');
      const row = (
        await c.query(
          `INSERT INTO public."AnhNghiepVu"("MaCay","MaNguoiDung","Mime","NoiDungAnh","ChuThich") VALUES($1,$2,$3,$4,$5) RETURNING "MaAnh"`,
          [
            id,
            user.sub,
            photo.mime,
            photo.bytes,
            body.chuThich ? textValue(body.chuThich, 'Chú thích', 500) : null,
          ],
        )
      ).rows[0];
      await history(c, user, 'CayTrongKho', id, 'Bổ sung ảnh kiểm tra', {
        maAnh: row.MaAnh,
      });
      return { success: true, ...row };
    });
  }
}
