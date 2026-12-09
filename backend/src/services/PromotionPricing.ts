import { BadRequestException, ConflictException } from '@nestjs/common';
import { QueryClient } from './WorkflowCommon';
export type PromotionRule = {
  MaCTKM: number;
  MaKM: number;
  DoiTuong: string;
  MaSP: number | null;
  MaChinhSach: number | null;
  PhanTramGiam: number | null;
  GiaKhuyenMai: number | null;
  SoLuongGioiHan: number | null;
  SoLuongDaDung: number;
};
export type Promotion = {
  MaKM: number;
  TenKM: string;
  SoLuotToiDa: number | null;
  SoLuotDaDung: number;
  rules: PromotionRule[];
};
export async function promotionForQuote(
  c: QueryClient,
  id?: number | null,
  lock = false,
): Promise<Promotion | null> {
  if (id == null) return null;
  if (!Number.isSafeInteger(id) || id < 1)
    throw new BadRequestException('Khuyến mãi không hợp lệ');
  const row = (
    await c.query(
      `SELECT * FROM public."KhuyenMai" WHERE "MaKM"=$1 AND "TrangThai"=1 AND "NgayBatDau"<=LOCALTIMESTAMP(0) AND "NgayKetThuc">=LOCALTIMESTAMP(0) ${lock ? 'FOR UPDATE' : ''}`,
      [id],
    )
  ).rows[0];
  if (!row)
    throw new BadRequestException('Khuyến mãi đã kết thúc hoặc chưa bắt đầu');
  const rules = (
    await c.query(
      `SELECT * FROM public."ChiTietKhuyenMai" WHERE "MaKM"=$1 ORDER BY "MaCTKM" ${lock ? 'FOR UPDATE' : ''}`,
      [id],
    )
  ).rows;
  return { ...row, rules };
}
export function discountedPrice(original: number, rule: PromotionRule) {
  return Math.min(
    original,
    Math.max(
      0,
      Math.round(
        (rule.GiaKhuyenMai !== null
          ? Number(rule.GiaKhuyenMai)
          : original * (1 - Number(rule.PhanTramGiam) / 100)) * 100,
      ) / 100,
    ),
  );
}
export function chooseRule(
  promo: Promotion | null,
  target: string,
  id: number,
  price: number,
  qty: number,
  usage: Map<number, number>,
) {
  if (!promo) return null;
  const candidates = promo.rules
    .filter(
      (r) =>
        r.DoiTuong === target &&
        (target === 'Dịch vụ' ? r.MaChinhSach === id : r.MaSP === id) &&
        discountedPrice(price, r) < price &&
        (r.SoLuongGioiHan === null ||
          Number(r.SoLuongDaDung) + (usage.get(r.MaCTKM) ?? 0) + qty <=
            r.SoLuongGioiHan),
    )
    .sort((a, b) => discountedPrice(price, a) - discountedPrice(price, b));
  const rule = candidates[0] ?? null;
  if (rule) usage.set(rule.MaCTKM, (usage.get(rule.MaCTKM) ?? 0) + qty);
  return rule;
}
type Line = {
  loaiGiaoDich: string;
  soLuong: number;
  ruleId: number | null;
  packageRuleId: number | null;
};
export async function consumePromotion(
  c: QueryClient,
  promo: Promotion | null,
  lines: Line[],
  purchaseId: number | null,
  rentalIds: number[],
) {
  if (!promo) return;
  let rentalIndex = 0;
  const uses: {
    rule: number;
    quantity: number;
    maDH: number | null;
    maDT: number | null;
  }[] = [];
  for (const line of lines) {
    const maDT = line.loaiGiaoDich === 'Thuê' ? rentalIds[rentalIndex++] : null,
      maDH = line.loaiGiaoDich === 'Mua' ? purchaseId : null;
    if (line.ruleId)
      uses.push({ rule: line.ruleId, quantity: line.soLuong, maDH, maDT });
    if (line.packageRuleId)
      uses.push({ rule: line.packageRuleId, quantity: 1, maDH, maDT });
  }
  const orders = new Set(
    uses.map((u) => (u.maDH ? 'M' + u.maDH : 'T' + u.maDT)),
  );
  if (!orders.size)
    throw new BadRequestException('Không có sản phẩm phù hợp khuyến mãi');
  const updated = await c.query(
    `UPDATE public."KhuyenMai" SET "SoLuotDaDung"="SoLuotDaDung"+$1 WHERE "MaKM"=$2 AND ("SoLuotToiDa" IS NULL OR "SoLuotDaDung"+$1<="SoLuotToiDa") RETURNING "MaKM"`,
    [orders.size, promo.MaKM],
  );
  if (!updated.rowCount) throw new ConflictException('Khuyến mãi đã hết lượt');
  for (const use of uses) {
    const rule = await c.query(
      `UPDATE public."ChiTietKhuyenMai" SET "SoLuongDaDung"="SoLuongDaDung"+$1 WHERE "MaCTKM"=$2 AND ("SoLuongGioiHan" IS NULL OR "SoLuongDaDung"+$1<="SoLuongGioiHan") RETURNING "MaCTKM"`,
      [use.quantity, use.rule],
    );
    if (!rule.rowCount) throw new ConflictException('Ưu đãi đã hết số lượng');
    await c.query(
      `INSERT INTO public."SuDungKhuyenMai"("MaKM","MaCTKM","MaDH","MaDT","SoLuong") VALUES($1,$2,$3,$4,$5)`,
      [promo.MaKM, use.rule, use.maDH, use.maDT, use.quantity],
    );
  }
}
export async function releasePromotion(
  c: QueryClient,
  kind: 'purchase' | 'rental',
  id: number,
) {
  const column = kind === 'purchase' ? 'MaDH' : 'MaDT';
  const uses = (
    await c.query(
      `SELECT * FROM public."SuDungKhuyenMai" WHERE "${column}"=$1 AND "DaHuy"=0 ORDER BY "MaSuDung" FOR UPDATE`,
      [id],
    )
  ).rows;
  for (const use of uses) {
    await c.query(
      `UPDATE public."ChiTietKhuyenMai" SET "SoLuongDaDung"=GREATEST(0,"SoLuongDaDung"-$1) WHERE "MaCTKM"=$2`,
      [use.SoLuong, use.MaCTKM],
    );
    await c.query(
      `UPDATE public."SuDungKhuyenMai" SET "DaHuy"=1 WHERE "MaSuDung"=$1`,
      [use.MaSuDung],
    );
  }
  for (const promoId of new Set(uses.map((u) => u.MaKM)))
    await c.query(
      `UPDATE public."KhuyenMai" SET "SoLuotDaDung"=GREATEST(0,"SoLuotDaDung"-1) WHERE "MaKM"=$1`,
      [promoId],
    );
}
