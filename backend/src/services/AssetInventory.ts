import { BadRequestException, ConflictException } from '@nestjs/common';
import { history, QueryClient } from './WorkflowCommon';
import type { CurrentUser } from '../guards/JwtGuard';
const excluded = ['Đã bán', 'Đã loại'];
export async function synchronizeStockAssets(c: QueryClient, stockId: number) {
  const stock = (
    await c.query(
      `SELECT * FROM public."TonKho" WHERE "MaTonKho"=$1 FOR UPDATE`,
      [stockId],
    )
  ).rows[0];
  if (!stock) throw new BadRequestException('Không tìm thấy dòng tồn kho');
  const count = Number(
    (
      await c.query(
        `SELECT count(*) AS n FROM public."CayTrongKho" WHERE "MaTonKho"=$1 AND "TrangThai"<>ALL($2::varchar[])`,
        [stockId, excluded],
      )
    ).rows[0].n,
  );
  const missing = Number(stock.SoLuongTon) - count;
  if (missing > 0)
    await c.query(
      `INSERT INTO public."CayTrongKho"("MaTonKho") SELECT $1 FROM generate_series(1,$2::integer)`,
      [stockId, missing],
    );
  if (missing < 0) {
    const extras = (
      await c.query(
        `SELECT "MaCay" FROM public."CayTrongKho" WHERE "MaTonKho"=$1 AND "TrangThai"='Trong kho' AND "MaPhanBo" IS NULL ORDER BY "MaCay" DESC LIMIT $2 FOR UPDATE`,
        [stockId, -missing],
      )
    ).rows;
    if (extras.length !== -missing)
      throw new BadRequestException('Không đủ cây tự do để giảm tồn kho');
    await c.query(
      `UPDATE public."CayTrongKho" SET "TrangThai"='Đã loại',"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=ANY($1::integer[])`,
      [extras.map((r) => r.MaCay)],
    );
  }
  const allocations = (
    await c.query(
      `SELECT a.* FROM public."PhanBoTonKho" a WHERE a."MaTonKho"=$1 AND (a."TrangThai"='Giữ chỗ' OR (a."TrangThai"='Đã xuất' AND a."MaCTDT" IS NOT NULL)) ORDER BY a."MaPhanBo" FOR UPDATE`,
      [stockId],
    )
  ).rows;
  for (const a of allocations) {
    const assigned = Number(
        (
          await c.query(
            `SELECT count(*) AS n FROM public."CayTrongKho" WHERE "MaPhanBo"=$1`,
            [a.MaPhanBo],
          )
        ).rows[0].n,
      ),
      need = Number(a.SoLuong) - assigned;
    if (need <= 0) continue;
    const free = (
      await c.query(
        `SELECT "MaCay" FROM public."CayTrongKho" WHERE "MaTonKho"=$1 AND "TrangThai"='Trong kho' AND "MaPhanBo" IS NULL ORDER BY "MaCay" LIMIT $2 FOR UPDATE`,
        [stockId, need],
      )
    ).rows;
    if (free.length !== need)
      throw new ConflictException(
        'Chưa đủ mã cây khả dụng để phân bổ. Kiểm tra lại tồn kho.',
      );
    await c.query(
      `UPDATE public."CayTrongKho" SET "MaPhanBo"=$1,"MaCTDT"=$2,"TrangThai"=$3,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=ANY($4::integer[])`,
      [
        a.MaPhanBo,
        a.MaCTDT,
        a.TrangThai === 'Giữ chỗ' ? 'Giữ chỗ' : 'Đang thuê',
        free.map((r) => r.MaCay),
      ],
    );
    if (a.MaCTDT)
      await c.query(
        `UPDATE public."ChiTietDonThue" SET "MaCayThucTe"=(SELECT "MaDinhDanh" FROM public."CayTrongKho" WHERE "MaCTDT"=$1) WHERE "MaCTDT"=$1`,
        [a.MaCTDT],
      );
  }
}
export async function synchronizeAllAssets(c: QueryClient) {
  const stocks = (
    await c.query(`SELECT "MaTonKho" FROM public."TonKho" ORDER BY "MaTonKho"`)
  ).rows;
  for (const stock of stocks) await synchronizeStockAssets(c, stock.MaTonKho);
  return stocks.length;
}
export async function moveAllocatedAssets(
  c: QueryClient,
  allocationId: number,
  action: 'dispatch' | 'cancel' | 'return',
  kind: 'purchase' | 'rental',
) {
  const assets = (
    await c.query(
      `SELECT * FROM public."CayTrongKho" WHERE "MaPhanBo"=$1 ORDER BY "MaCay" FOR UPDATE`,
      [allocationId],
    )
  ).rows;
  for (const asset of assets) {
    const state =
      action === 'dispatch'
        ? kind === 'purchase'
          ? 'Đã bán'
          : 'Đang thuê'
        : action === 'cancel'
          ? 'Trong kho'
          : 'Chờ kiểm tra';
    await c.query(
      `UPDATE public."CayTrongKho" SET "TrangThai"=$1,"MaPhanBo"=CASE WHEN $2 THEN NULL ELSE "MaPhanBo" END,"MaCTDT"=CASE WHEN $2 THEN NULL ELSE "MaCTDT" END,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=$3`,
      [state, action !== 'dispatch', asset.MaCay],
    );
    await history(c, null, 'CayTrongKho', asset.MaCay, state, {
      maCTDT: asset.MaCTDT,
      maPhanBo: allocationId,
    });
  }
}
export async function updateAssetHealth(
  c: QueryClient,
  user: CurrentUser,
  id: number,
  condition: string,
  state?: string,
) {
  const asset = (
    await c.query(
      `SELECT c.*,t."MaSP",t."MaKho" FROM public."CayTrongKho" c JOIN public."TonKho" t ON t."MaTonKho"=c."MaTonKho" WHERE c."MaCay"=$1 FOR UPDATE OF c,t`,
      [id],
    )
  ).rows[0];
  if (!asset) throw new BadRequestException('Không tìm thấy cây');
  const target = state ?? asset.TrangThai,
    mutable = ['Trong kho', 'Chờ kiểm tra', 'Bảo dưỡng', 'Ngừng sử dụng'];
  if (
    target === 'Trong kho' &&
    (
      await c.query(
        `SELECT 1 FROM public."LichChamSoc" WHERE "MaCay"=$1 AND "TrangThai"='Đang thực hiện'`,
        [id],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Cần hoàn tất hoặc hủy công việc chăm sóc trước khi đưa cây trở lại sử dụng',
    );
  if (
    target !== asset.TrangThai &&
    (!mutable.includes(asset.TrangThai) ||
      !['Trong kho', 'Bảo dưỡng', 'Ngừng sử dụng'].includes(target))
  )
    throw new BadRequestException(
      'Cây đang giao hoặc đang thuê chỉ được cập nhật hiện trạng',
    );
  if (['Đã bán', 'Đã loại'].includes(asset.TrangThai))
    throw new BadRequestException('Cây không còn thuộc kho');
  const blocked = (s: string) =>
      ['Chờ kiểm tra', 'Bảo dưỡng', 'Ngừng sử dụng'].includes(s) ? 1 : 0,
    delta = blocked(target) - blocked(asset.TrangThai);
  if (delta)
    await c.query(
      `UPDATE public."TonKho" SET "SoLuongBaoDuong"="SoLuongBaoDuong"+$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaTonKho"=$2`,
      [delta, asset.MaTonKho],
    );
  await c.query(
    `UPDATE public."CayTrongKho" SET "TinhTrang"=$1,"TrangThai"=$2,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaCay"=$3`,
    [condition, target, id],
  );
  await history(c, user, 'CayTrongKho', id, 'Cập nhật hiện trạng', {
    tu: asset.TrangThai,
    den: target,
    tinhTrang: condition,
  });
  return { success: true };
}
