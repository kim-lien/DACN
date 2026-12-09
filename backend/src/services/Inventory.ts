import { BadRequestException } from '@nestjs/common';
import * as sql from '../config/Postgres';
import {synchronizeStockAssets,moveAllocatedAssets} from './AssetInventory';
import {releasePromotion} from './PromotionPricing';
type Kind = 'purchase' | 'rental';
export async function reserveLine(
  tx: sql.Transaction,
  kind: Kind,
  lineId: number,
  productId: number,
  quantity: number,
) {
  const client = tx.client!;
  const column = kind === 'purchase' ? 'MaCTDH' : 'MaCTDT';
  const existing = await client.query(
    `SELECT "MaTonKho" FROM public."PhanBoTonKho" WHERE "${column}"=$1`,
    [lineId],
  );
  if (existing.rowCount) {for(const row of existing.rows)await synchronizeStockAssets(client,row.MaTonKho);return;}
  const stocks = await client.query(
    `SELECT tk.*,tk."SoLuongKhaDung"-tk."SoLuongGiuCho"-tk."SoLuongBaoDuong" AS available FROM public."TonKho" tk JOIN public."Kho" k ON k."MaKho"=tk."MaKho" WHERE tk."MaSP"=$1 AND k."TrangThai"=1 ORDER BY tk."MaTonKho" FOR UPDATE OF tk`,
    [productId],
  );
  let left = quantity;
  for (const stock of stocks.rows) {
    const count = Math.min(left, Number(stock.available));
    if (count <= 0) continue;
    await synchronizeStockAssets(client,stock.MaTonKho);
    await client.query(
      `UPDATE public."TonKho" SET "SoLuongGiuCho"="SoLuongGiuCho"+$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaTonKho"=$2`,
      [count, stock.MaTonKho],
    );
    await client.query(
      `INSERT INTO public."PhanBoTonKho"("MaTonKho","${column}","SoLuong") VALUES($1,$2,$3)`,
      [stock.MaTonKho, lineId, count],
    );
    await synchronizeStockAssets(client,stock.MaTonKho);
    left -= count;
    if (!left) break;
  }
  if (left)
    throw new BadRequestException(
      `Sản phẩm #${productId} không đủ tồn kho khả dụng`,
    );
}
export async function moveOrderStock(
  tx: sql.Transaction,
  kind: Kind,
  id: number,
  action: 'dispatch' | 'cancel' | 'return',
) {
  const c = tx.client!,
    lineTable = kind === 'purchase' ? 'ChiTietDonHang' : 'ChiTietDonThue',
    lineColumn = kind === 'purchase' ? 'MaCTDH' : 'MaCTDT',
    orderColumn = kind === 'purchase' ? 'MaDH' : 'MaDT';
  const lines = (
    await c.query(
      `SELECT * FROM public."${lineTable}" WHERE "${orderColumn}"=$1 ORDER BY "MaSP","${lineColumn}" FOR UPDATE`,
      [id],
    )
  ).rows;
  for (const line of lines) {
    if (action === 'dispatch')
      await reserveLine(tx, kind, line[lineColumn], line.MaSP, line.SoLuong);
    const allocations = (
      await c.query(
        `SELECT * FROM public."PhanBoTonKho" WHERE "${lineColumn}"=$1 ORDER BY "MaTonKho" FOR UPDATE`,
        [line[lineColumn]],
      )
    ).rows;
    if (action === 'return' && !allocations.length)
      throw new BadRequestException(
        'Đơn thuê cũ chưa có phân bổ kho. Cần đối soát tồn kho trước khi nhận trả.',
      );
    for (const a of allocations) {
      if (action === 'dispatch' && a.TrangThai === 'Giữ chỗ') {
        await c.query(
          kind === 'purchase'
            ? `UPDATE public."TonKho" SET "SoLuongGiuCho"="SoLuongGiuCho"-$1,"SoLuongTon"="SoLuongTon"-$1 WHERE "MaTonKho"=$2`
            : `UPDATE public."TonKho" SET "SoLuongGiuCho"="SoLuongGiuCho"-$1,"SoLuongDangThue"="SoLuongDangThue"+$1 WHERE "MaTonKho"=$2`,
          [a.SoLuong, a.MaTonKho],
        );
      } else if (action === 'cancel' && a.TrangThai === 'Giữ chỗ')
        await c.query(
          `UPDATE public."TonKho" SET "SoLuongGiuCho"="SoLuongGiuCho"-$1 WHERE "MaTonKho"=$2`,
          [a.SoLuong, a.MaTonKho],
        );
      else if (action === 'return' && a.TrangThai === 'Đã xuất')
        await c.query(
          `UPDATE public."TonKho" SET "SoLuongDangThue"="SoLuongDangThue"-$1,"SoLuongBaoDuong"="SoLuongBaoDuong"+$1 WHERE "MaTonKho"=$2`,
          [a.SoLuong, a.MaTonKho],
        );
      else continue;
      await moveAllocatedAssets(c,a.MaPhanBo,action,kind);
      await c.query(
        `UPDATE public."PhanBoTonKho" SET "TrangThai"=$1,"NgayCapNhat"=LOCALTIMESTAMP(0) WHERE "MaPhanBo"=$2`,
        [
          action === 'dispatch'
            ? 'Đã xuất'
            : action === 'cancel'
              ? 'Đã hủy'
              : 'Đã hoàn',
          a.MaPhanBo,
        ],
      );
    }
  }
  if(action==='cancel')await releasePromotion(c,kind,id);
}

// Run once on upgrade, inside the migration transaction. Existing rental counters
// are reconciled rather than incremented a second time.
export async function reconcileExistingStock(tx: sql.Transaction) {
  const c = tx.client!;
  const active = (
    await c.query(
      `SELECT ct.* FROM public."ChiTietDonThue" ct JOIN public."DonThue" d ON d."MaDT"=ct."MaDT" WHERE d."TrangThai" IN ('Đang thuê','Chờ trả cây') AND NOT EXISTS(SELECT 1 FROM public."PhanBoTonKho" a WHERE a."MaCTDT"=ct."MaCTDT") ORDER BY ct."MaSP",ct."MaCTDT"`,
    )
  ).rows;
  for (const line of active) {
    const stock = (
      await c.query(
        `SELECT tk."MaTonKho",tk."SoLuongDangThue"-COALESCE((SELECT SUM(a."SoLuong") FROM public."PhanBoTonKho" a WHERE a."MaTonKho"=tk."MaTonKho" AND a."MaCTDT" IS NOT NULL AND a."TrangThai"='Đã xuất'),0) AS remaining FROM public."TonKho" tk WHERE tk."MaSP"=$1 ORDER BY tk."MaTonKho" FOR UPDATE`,
        [line.MaSP],
      )
    ).rows.find((r) => Number(r.remaining) >= line.SoLuong);
    if (!stock)
      throw new Error(
        `Cần đối soát số cây đang thuê cho sản phẩm #${line.MaSP} trước khi cập nhật database.`,
      );
    await c.query(
      `INSERT INTO public."PhanBoTonKho"("MaTonKho","MaCTDT","SoLuong","TrangThai") VALUES($1,$2,$3,'Đã xuất')`,
      [stock.MaTonKho, line.MaCTDT, line.SoLuong],
    );
  }
  const pending = (
    await c.query(
      `SELECT ct."MaCTDH" AS id,ct."MaSP",ct."SoLuong",'purchase' AS kind FROM public."ChiTietDonHang" ct JOIN public."DonHang" d ON d."MaDH"=ct."MaDH" WHERE d."TrangThai" NOT IN ('Đã giao','Đã hủy') UNION ALL SELECT ct."MaCTDT",ct."MaSP",ct."SoLuong",'rental' FROM public."ChiTietDonThue" ct JOIN public."DonThue" d ON d."MaDT"=ct."MaDT" WHERE d."TrangThai" IN ('Chờ xác nhận','Đã xác nhận') ORDER BY "MaSP",id`,
    )
  ).rows;
  for (const line of pending)
    await reserveLine(tx, line.kind, line.id, line.MaSP, line.SoLuong);
  return { active: active.length, pending: pending.length };
}
