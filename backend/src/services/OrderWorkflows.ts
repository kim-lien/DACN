import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as sql from '../config/Postgres';
import { CurrentUser } from '../guards/JwtGuard';
import { moveOrderStock } from './Inventory';
import { requireRoles, roles } from './WorkflowCommon';
import { assertNoCareInProgress, cancelPendingRentalCare } from './RentalCare';
export async function advancePurchase(
  transaction: sql.Transaction,
  user: CurrentUser,
  maDH: number,
  newStatus: string,
  taskId?: number,
) {
  requireRoles(user, roles.admin, roles.staff, roles.delivery);
  if (
    typeof newStatus !== 'string' ||
    ![
      'Đã xác nhận',
      'Đang chuẩn bị',
      'Đang giao',
      'Đã giao',
      'Đã hủy',
    ].includes(newStatus)
  )
    throw new BadRequestException('Trạng thái đơn mua không hợp lệ');
  if (
    user.role === roles.delivery &&
    (!['Đang giao', 'Đã giao'].includes(newStatus) ||
      !(
        await transaction.client!.query(
          `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDH"=$1 AND "MaNV"=$2 AND "LoaiCongViec"='Giao hàng mua' AND "TrangThai"='Đang thực hiện'`,
          [maDH, user.maNV],
        )
      ).rowCount)
  )
    throw new ForbiddenException(
      'Đơn không thuộc nhiệm vụ giao nhận đang thực hiện',
    );
  const nextStatus: Record<string, string> = {
    'Chờ xác nhận': 'Đã xác nhận',
    'Đã xác nhận': 'Đang chuẩn bị',
    'Đang chuẩn bị': 'Đang giao',
    'Đang giao': 'Đã giao',
  };

  const currentResult = await new sql.Request(transaction).input(
    'MaDH',
    sql.Int,
    maDH,
  ).query(`
          SELECT "MaDH", "MaNV", "TrangThai", "TrangThaiThanhToan"
          FROM (SELECT * FROM public."DonHang" FOR UPDATE) locked_rows
          WHERE "MaDH" = @MaDH
        `);

  const order = currentResult.recordset[0];

  if (!order) {
    throw new NotFoundException('Không tìm thấy đơn hàng');
  }
  if (user.role === roles.staff && order.MaNV !== user.maNV)
    throw new ForbiddenException('Đơn chưa được phân công cho bạn');
  if (
    !taskId &&
    ['Đang giao', 'Đã giao'].includes(newStatus) &&
    (
      await transaction.client!.query(
        `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDH"=$1 AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện')`,
        [maDH],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Đơn đã phân công giao nhận. Cập nhật từ hồ sơ công việc giao nhận.',
    );
  const failedDelivery =
    order.TrangThai === 'Đang giao' &&
    (
      await transaction.client!.query(
        `SELECT 1 WHERE EXISTS(SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDH"=$1 AND "TrangThai"='Thất bại') AND NOT EXISTS(SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDH"=$1 AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện'))`,
        [maDH],
      )
    ).rowCount;

  if (
    !(
      newStatus === 'Đã hủy' &&
      (['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị'].includes(
        order.TrangThai,
      ) ||
        failedDelivery)
    ) &&
    nextStatus[order.TrangThai] !== newStatus
  ) {
    throw new BadRequestException(
      `Không thể chuyển từ "${order.TrangThai}" sang "${newStatus}"`,
    );
  }

  if (newStatus === 'Đã giao' && order.TrangThaiThanhToan !== 'Đã thanh toán') {
    throw new BadRequestException(
      'Chưa thể hoàn tất giao hàng vì chưa xác nhận thanh toán. Cần kiểm tra giao dịch thực tế.',
    );
  }

  if (newStatus === 'Đã hủy') {
    if (order.TrangThaiThanhToan !== 'Chưa thanh toán')
      throw new BadRequestException(
        'Đơn đã thu tiền cần đối soát hoàn tiền trước khi hủy',
      );
    await moveOrderStock(transaction, 'purchase', maDH, 'cancel');
    await transaction.client!.query(
      `UPDATE public."CongViecGiaoNhan" SET "TrangThai"='Đã hủy',"KetQua"='Đơn mua đã hủy' WHERE "MaDH"=$1 AND "TrangThai" IN('Chờ nhận','Đã nhận')`,
      [maDH],
    );
    await transaction.client!.query(
      `UPDATE public."ThanhToan" SET "TrangThai"='Thất bại' WHERE "MaDH"=$1 AND "TrangThai"='Chờ thanh toán'`,
      [maDH],
    );
  }
  if (newStatus === 'Đã giao')
    await moveOrderStock(transaction, 'purchase', maDH, 'dispatch');
  const result = await new sql.Request(transaction)
    .input('MaDH', sql.Int, maDH)
    .input('TrangThai', sql.NVarChar(40), newStatus).query(`
          UPDATE public."DonHang"
          SET "TrangThai" = @TrangThai,
              "NgayGiaoThucTe" = CASE
                WHEN @TrangThai = 'Đã giao'
                THEN LOCALTIMESTAMP(0)
                ELSE "NgayGiaoThucTe"
              END,
              "NgayCapNhat" = LOCALTIMESTAMP(0)
          WHERE "MaDH" = @MaDH;

          SELECT
            "MaDH",
            "TrangThai",
            "TrangThaiThanhToan",
            "NgayGiaoThucTe"
          FROM public."DonHang"
          WHERE "MaDH" = @MaDH;
        `);

  return { success: true, data: result.recordset[0] };
}
export async function advanceRental(
  transaction: sql.Transaction,
  user: CurrentUser,
  id: number,
  newStatus: string,
  taskId?: number,
) {
  requireRoles(user, roles.admin, roles.staff, roles.delivery);
  if (
    typeof newStatus !== 'string' ||
    !['Đã xác nhận', 'Đang thuê', 'Chờ trả cây', 'Đã trả', 'Đã hủy'].includes(
      newStatus,
    )
  )
    throw new BadRequestException('Trạng thái đơn thuê không hợp lệ');
  if (
    user.role === roles.delivery &&
    (!['Đang thuê', 'Chờ trả cây'].includes(newStatus) ||
      !(
        await transaction.client!.query(
          `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND "MaNV"=$2 AND "LoaiCongViec"=$3 AND "TrangThai"='Đang thực hiện'`,
          [
            id,
            user.maNV,
            newStatus === 'Đang thuê' ? 'Giao cây thuê' : 'Thu hồi cây',
          ],
        )
      ).rowCount)
  )
    throw new ForbiddenException(
      'Đơn không thuộc nhiệm vụ giao nhận đang thực hiện',
    );
  const role = user.role;
  if (
    !taskId &&
    ['Đang thuê', 'Chờ trả cây'].includes(newStatus) &&
    (
      await transaction.client!.query(
        `SELECT 1 FROM public."CongViecGiaoNhan" WHERE "MaDT"=$1 AND "TrangThai" IN('Chờ nhận','Đã nhận','Đang thực hiện')`,
        [id],
      )
    ).rowCount
  )
    throw new BadRequestException(
      'Đơn đã phân công giao nhận. Cập nhật từ hồ sơ công việc giao nhận.',
    );
  const transitions: Record<string, string> = {
    'Chờ xác nhận': 'Đã xác nhận',
    'Đã xác nhận': 'Đang thuê',
    'Đang thuê': 'Chờ trả cây',
    'Chờ trả cây': 'Đã trả',
  };

  const request = new sql.Request(transaction).input('MaDT', sql.Int, id);

  let condition = '';

  if (role === 'Nhân viên') {
    condition = 'AND "MaNV" = @MaNV';
    request.input('MaNV', sql.Int, user.maNV);
  }

  const currentResult = await request.query(`
        SELECT
          "MaDT",
          "MaNV",
          "TrangThai",
          "TrangThaiCoc",
          "TienCocDuKien",
          "TienCocDaThu",
          "NgayBatDau",
          "NgayGiaoThucTe",
          "NgayTraThucTe"
        FROM (SELECT * FROM public."DonThue" FOR UPDATE) locked_rows
        WHERE "MaDT" = @MaDT
        ${condition}
      `);

  const order = currentResult.recordset[0];

  if (!order) {
    throw new NotFoundException('Không tìm thấy đơn thuê thuộc quyền xử lý');
  }

  if (
    !(
      newStatus === 'Đã hủy' &&
      ['Chờ xác nhận', 'Đã xác nhận'].includes(order.TrangThai)
    ) &&
    transitions[order.TrangThai] !== newStatus
  ) {
    throw new BadRequestException(
      `Không thể chuyển từ "${order.TrangThai}" sang "${newStatus}"`,
    );
  }

  if (newStatus === 'Đang thuê') {
    if (
      order.TrangThaiCoc !== 'Đã thu' ||
      Number(order.TienCocDaThu) < Number(order.TienCocDuKien)
    ) {
      throw new BadRequestException(
        'Phải xác nhận đã thu đủ tiền cọc trước khi bàn giao cây',
      );
    }

    const paymentResult = await new sql.Request(transaction).input(
      'MaDT',
      sql.Int,
      id,
    ).query(`
            SELECT
              COALESCE(SUM(
                CASE
                  WHEN "LoaiThanhToan" IN (
                    'Đặt cọc',
                    'Tiền thuê',
                    'Dịch vụ'
                  )
                  AND "TrangThai" IN (
                    'Chờ thanh toán',
                    'Đã thanh toán'
                  )
                  THEN "SoTien"
                  ELSE 0
                END
              ), 0) AS "TongPhaiThu",
              COALESCE(SUM(
                CASE
                  WHEN "LoaiThanhToan" IN (
                    'Đặt cọc',
                    'Tiền thuê',
                    'Dịch vụ'
                  )
                  AND "TrangThai" = 'Đã thanh toán'
                  THEN "SoTien"
                  ELSE 0
                END
              ), 0) AS "DaThanhToan"
            FROM (SELECT * FROM public."ThanhToan" FOR UPDATE) locked_rows
            WHERE "MaDT" = @MaDT
          `);

    const payment = paymentResult.recordset[0];

    if (
      Number(payment.TongPhaiThu) <= 0 ||
      Number(payment.DaThanhToan) < Number(payment.TongPhaiThu)
    ) {
      throw new BadRequestException(
        'Chưa xác nhận đủ tiền thuê, tiền cọc và phí dịch vụ',
      );
    }
  }

  if (newStatus === 'Đang thuê') {
    await moveOrderStock(transaction, 'rental', id, 'dispatch');
    await transaction.client!.query(
      `UPDATE public."ChiTietDonThue" SET "MaCayThucTe"=COALESCE("MaCayThucTe",'CTDT-'||"MaCTDT"::text) WHERE "MaDT"=$1`,
      [id],
    );
  }
  if (newStatus === 'Chờ trả cây')
    await assertNoCareInProgress(transaction.client!, id);
  if (newStatus === 'Đã trả') {
    await assertNoCareInProgress(transaction.client!, id);
    const pending = (
      await transaction.client!.query(
        `SELECT 1 FROM public."ChiTietDonThue" WHERE "MaDT"=$1 AND ("NgayKiemTra" IS NULL OR "TrachNhiem" IN('Chưa kiểm tra','Tranh chấp') OR ("TienBoiThuongDuKien">0 AND "KhachDongYBoiThuong"=0))`,
        [id],
      )
    ).rows;
    if (pending.length)
      throw new BadRequestException(
        'Cần kiểm tra tất cả cây và có xác nhận bồi thường của khách trước khi nhận trả',
      );
    await moveOrderStock(transaction, 'rental', id, 'return');
    await cancelPendingRentalCare(
      transaction.client!,
      user,
      id,
      'Đơn thuê đã hoàn tất trả cây',
    );
  }
  if (newStatus === 'Đã hủy') {
    await cancelPendingRentalCare(
      transaction.client!,
      user,
      id,
      'Đơn thuê đã hủy',
    );
    await transaction.client!.query(
      `UPDATE public."CongViecGiaoNhan" SET "TrangThai"='Đã hủy',"KetQua"='Đơn thuê đã hủy' WHERE "MaDT"=$1 AND "TrangThai" IN('Chờ nhận','Đã nhận')`,
      [id],
    );
    const paid = await transaction.client!.query(
      `SELECT 1 FROM public."ThanhToan" WHERE "MaDT"=$1 AND "TrangThai"='Đã thanh toán'`,
      [id],
    );
    if (paid.rowCount)
      throw new BadRequestException(
        'Đơn đã thu tiền cần đối soát hoàn tiền trước khi hủy',
      );
    await moveOrderStock(transaction, 'rental', id, 'cancel');
    await transaction.client!.query(
      `UPDATE public."ThanhToan" SET "TrangThai"='Thất bại' WHERE "MaDT"=$1 AND "TrangThai"='Chờ thanh toán'`,
      [id],
    );
  }
  const updated = await new sql.Request(transaction)
    .input('MaDT', sql.Int, id)
    .input('TrangThaiCu', sql.NVarChar(40), order.TrangThai)
    .input('TrangThaiMoi', sql.NVarChar(40), newStatus).query(`
          WITH changed_rows AS (UPDATE public."DonThue"
          SET
            "TrangThai" = @TrangThaiMoi,
            "NgayGiaoThucTe" = CASE
              WHEN @TrangThaiMoi = 'Đang thuê'
              THEN LOCALTIMESTAMP(0)
              ELSE "NgayGiaoThucTe"
            END,
            "NgayTraThucTe" = CASE
              WHEN @TrangThaiMoi = 'Đã trả'
              THEN LOCALTIMESTAMP(0)
              ELSE "NgayTraThucTe"
            END,
            "NgayXacNhanHopDong" = CASE
              WHEN @TrangThaiMoi = 'Đã xác nhận'
              THEN COALESCE(
                "NgayXacNhanHopDong",
                LOCALTIMESTAMP(0)
              )
              ELSE "NgayXacNhanHopDong"
            END
          WHERE "MaDT" = @MaDT
            AND "TrangThai" = @TrangThaiCu RETURNING 1) SELECT COUNT(*)::integer AS "SoDong" FROM changed_rows;
        `);

  if (updated.recordset[0]?.SoDong !== 1) {
    throw new ConflictException('Đơn thuê đã được cập nhật bởi người khác');
  }

  return { success: true, maDT: id, trangThai: newStatus };
}
