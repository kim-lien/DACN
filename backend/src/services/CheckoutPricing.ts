import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  chooseRule,
  discountedPrice,
  promotionForQuote,
} from './PromotionPricing';
export type QuoteItem = {
  maSP: number;
  loaiGiaoDich: 'Mua' | 'Thuê';
  soLuong: number;
  ngayBatDauThue?: string | null;
  ngayKetThucThue?: string | null;
  goiThue?: string | null;
};
export async function quoteCart(
  client: Pick<PoolClient, 'query'>,
  items: QuoteItem[],
  promotionId?: number | null,
  lock = false,
) {
  const promotion = await promotionForQuote(client, promotionId, lock),
    usage = new Map<number, number>();
  if (!Array.isArray(items) || !items.length || items.length > 100)
    throw new BadRequestException('Giỏ hàng không hợp lệ');
  let purchase = 0,
    rental = 0,
    deposit = 0,
    packages = 0;
  const lines = [];
  const keys = new Set<string>();
  let discount = 0;
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !Number.isSafeInteger(item.maSP) ||
      item.maSP < 1 ||
      !Number.isSafeInteger(item.soLuong) ||
      item.soLuong < 1 ||
      item.soLuong > 99 ||
      !['Mua', 'Thuê'].includes(item.loaiGiaoDich)
    )
      throw new BadRequestException('Sản phẩm hoặc số lượng không hợp lệ');
    const p = (
      await client.query(
        `SELECT * FROM public."SanPham" WHERE "MaSP"=$1 AND "TrangThai"=1`,
        [item.maSP],
      )
    ).rows[0];
    if (
      !p ||
      !(
        item.loaiGiaoDich === 'Mua'
          ? ['Bán', 'Bán và thuê']
          : ['Thuê', 'Bán và thuê']
      ).includes(p.LoaiSanPham)
    )
      throw new BadRequestException('Sản phẩm không còn hỗ trợ giao dịch này');
    let days = 1,
      packageFee = 0;
    let packagePolicyId: number | null = null;
    if (item.loaiGiaoDich === 'Thuê') {
      const start = item.ngayBatDauThue ?? '',
        end = item.ngayKetThucThue ?? '';
      const valid = (value: string) =>
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value;
      if (!valid(start) || !valid(end) || start < today)
        throw new BadRequestException('Ngày thuê không hợp lệ');
      days = (Date.parse(end) - Date.parse(start)) / 86400000;
      if (
        days < 1 ||
        days > 365 ||
        !['Cơ bản', 'Cao cấp'].includes(item.goiThue ?? '') ||
        (item.goiThue === 'Cao cấp' && days < 15)
      )
        throw new BadRequestException(
          'Gói Cao cấp cần thuê ít nhất 15 ngày; thời gian thuê tối đa 365 ngày',
        );
      if (item.goiThue === 'Cao cấp') {
        const policy = (
          await client.query(
            `SELECT "MaChinhSach","PhiMacDinh" FROM public."ChinhSachDichVu" WHERE "TenDichVu"='Chăm sóc cây tại nơi thuê' AND "NhomDichVu"='Hậu mãi' AND "HinhThuc"='Thuê' AND "GoiApDung"='Cao cấp' AND "YeuCauGoiCoPhi"=1 AND "TrangThai"=1 AND "HieuLucTu"<=CURRENT_DATE AND ("HieuLucDen" IS NULL OR "HieuLucDen">=CURRENT_DATE) ORDER BY "MaChinhSach" LIMIT 1`,
          )
        ).rows[0];
        packageFee = Number(policy?.PhiMacDinh ?? 0);
        packagePolicyId = policy?.MaChinhSach ?? null;
        if (packageFee <= 0)
          throw new BadRequestException(
            'Gói Cao cấp chưa có chính sách phí hợp lệ',
          );
      }
    }
    const key = JSON.stringify([
      item.maSP,
      item.loaiGiaoDich,
      item.ngayBatDauThue,
      item.ngayKetThucThue,
      item.goiThue,
    ]);
    if (keys.has(key))
      throw new BadRequestException('Sản phẩm bị lặp trong giỏ');
    keys.add(key);
    const originalPrice = Number(
      item.loaiGiaoDich === 'Mua' ? p.GiaBan : p.GiaThueTheoNgay,
    );
    const rule = chooseRule(
        promotion,
        item.loaiGiaoDich === 'Mua' ? 'Mua cây' : 'Thuê cây',
        item.maSP,
        originalPrice,
        item.soLuong,
        usage,
      ),
      price = rule ? discountedPrice(originalPrice, rule) : originalPrice;
    const originalPackageFee = packageFee,
      packageRule = packagePolicyId
        ? chooseRule(
            promotion,
            'Dịch vụ',
            packagePolicyId,
            packageFee,
            1,
            usage,
          )
        : null;
    if (packageRule) packageFee = discountedPrice(packageFee, packageRule);
    const amount = Math.round(price * item.soLuong * days * 100) / 100,
      coc =
        item.loaiGiaoDich === 'Thuê'
          ? Math.round(Number(p.GiaTriCay) * 1.5) * item.soLuong
          : 0;
    if (!Number.isFinite(amount) || amount < 0)
      throw new BadRequestException('Giá sản phẩm không hợp lệ');
    if (item.loaiGiaoDich === 'Mua') purchase += amount;
    else rental += amount;
    deposit += coc;
    packages += packageFee;
    discount +=
      Math.round((originalPrice - price) * item.soLuong * days * 100) / 100 +
      originalPackageFee -
      packageFee;
    lines.push({
      maSP: item.maSP,
      tenSP: p.TenSP,
      loaiGiaoDich: item.loaiGiaoDich,
      soLuong: item.soLuong,
      days,
      amount,
      deposit: coc,
      packageFee,
      originalPrice,
      unitPrice: price,
      originalPackageFee,
      ruleId: rule?.MaCTKM ?? null,
      packageRuleId: packageRule?.MaCTKM ?? null,
    });
  }
  const totals = {
    purchase,
    rental,
    deposit,
    packages,
    total: purchase + rental + deposit + packages,
    discount,
  };
  if (promotion) {
    if (!usage.size)
      throw new BadRequestException(
        'Khuyến mãi không áp dụng cho giỏ hàng này hoặc đã hết số lượng',
      );
    const orders =
      (lines.some((l) => l.loaiGiaoDich === 'Mua' && l.ruleId) ? 1 : 0) +
      lines.filter(
        (l) => l.loaiGiaoDich === 'Thuê' && (l.ruleId || l.packageRuleId),
      ).length;
    if (
      promotion.SoLuotToiDa !== null &&
      Number(promotion.SoLuotDaDung) + orders > promotion.SoLuotToiDa
    )
      throw new BadRequestException('Khuyến mãi đã hết lượt');
  }
  return {
    lines,
    promotion,
    ...totals,
    hash: createHash('sha256')
      .update(JSON.stringify({ lines, totals }))
      .digest('hex'),
  };
}
