import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseConfig } from '../config/DatabaseConfig';
import { CurrentUser } from '../guards/JwtGuard';

type TrackingInput = {
  lat?: number;
  lng?: number;
  accuracy?: number;
  enabled?: boolean;
};

@Injectable()
export class DeliveryTrackingService {
  constructor(private readonly db: DatabaseConfig) {}

  private async task(user: CurrentUser, id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException('Mã công việc không hợp lệ');
    }

    const result = await this.db.getConnection().native.query(
      `SELECT
         g."MaCongViec",
         g."MaDH",
         g."MaDT",
         g."MaNV",
         g."LoaiCongViec",
         g."TrangThai",
         g."NgayHen",
         g."NgayHoanTat",
         g."DiaChi",
         g."KinhDo",
         g."ViDo",
         COALESCE(dh."MaKH", dt."MaKH") AS "MaKH",
         COALESCE(dh."MaNV", dt."MaNV") AS "MaNVXuLy",
         n."HoTen" AS "TenNhanVien"
       FROM public."CongViecGiaoNhan" g
       LEFT JOIN public."DonHang" dh
         ON dh."MaDH" = g."MaDH"
       LEFT JOIN public."DonThue" dt
         ON dt."MaDT" = g."MaDT"
       JOIN public."NhanVien" nv
         ON nv."MaNV" = g."MaNV"
       JOIN public."NguoiDung" n
         ON n."MaNguoiDung" = nv."MaNguoiDung"
       WHERE g."MaCongViec" = $1`,
      [id],
    );

    const task = result.rows[0];

    if (!task) {
      throw new NotFoundException('Không tìm thấy công việc giao nhận');
    }

    const permitted =
      user.role === 'Quản trị viên' ||
      (user.role === 'Nhân viên giao nhận' &&
        Number(user.maNV) === Number(task.MaNV)) ||
      (user.role === 'Nhân viên' &&
        Number(user.maNV) === Number(task.MaNVXuLy)) ||
      (user.role === 'Khách hàng' &&
        Number(user.maKH) === Number(task.MaKH));

    if (!permitted) {
      throw new ForbiddenException(
        'Bạn không có quyền xem công việc giao nhận này',
      );
    }

    return task;
  }

  async update(
    user: CurrentUser,
    id: number,
    body: TrackingInput,
  ) {
    if (user.role !== 'Nhân viên giao nhận') {
      throw new ForbiddenException(
        'Chỉ nhân viên giao nhận được cập nhật GPS',
      );
    }

    const task = await this.task(user, id);

    if (Number(task.MaNV) !== Number(user.maNV)) {
      throw new ForbiddenException(
        'Công việc không được phân công cho bạn',
      );
    }

    if (body?.enabled === false) {
      await this.db.getConnection().native.query(
        `DELETE FROM public."ViTriGiaoNhan"
         WHERE "MaCongViec" = $1 AND "MaNV" = $2`,
        [id, user.maNV],
      );

      return {
        success: true,
        sharing: false,
      };
    }

    if (task.TrangThai !== 'Đang thực hiện') {
      throw new BadRequestException(
        'Chỉ được chia sẻ vị trí khi đang thực hiện giao nhận',
      );
    }

    if (body?.enabled !== true) {
      throw new BadRequestException(
        'Cần bật chia sẻ vị trí trước khi gửi GPS',
      );
    }

    const lat = Number(body.lat);
    const lng = Number(body.lng);

    if (
      body.lat == null ||
      body.lng == null ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new BadRequestException('Tọa độ GPS không hợp lệ');
    }

    const accuracy =
      body.accuracy == null
        ? null
        : Number(body.accuracy);

    if (
      accuracy !== null &&
      (!Number.isFinite(accuracy) ||
        accuracy < 0 ||
        accuracy > 10000)
    ) {
      throw new BadRequestException('Độ chính xác GPS không hợp lệ');
    }

    const result = await this.db.getConnection().native.query(
      `INSERT INTO public."ViTriGiaoNhan"
         (
           "MaCongViec",
           "MaNV",
           "ViTri",
           "DoChinhXac",
           "DangChiaSe",
           "ThoiGianCapNhat"
         )
       SELECT
         g."MaCongViec",
         g."MaNV",
         ST_SetSRID(ST_MakePoint($3, $4), 4326),
         $5,
         TRUE,
         NOW()
       FROM public."CongViecGiaoNhan" g
       WHERE g."MaCongViec" = $1
         AND g."MaNV" = $2
         AND g."TrangThai" = 'Đang thực hiện'
       ON CONFLICT ("MaCongViec")
       DO UPDATE SET
         "ViTri" = EXCLUDED."ViTri",
         "DoChinhXac" = EXCLUDED."DoChinhXac",
         "DangChiaSe" = TRUE,
         "ThoiGianCapNhat" = NOW()
       RETURNING "MaCongViec"`,
      [id, user.maNV, lng, lat, accuracy],
    );

    if (!result.rowCount) {
      throw new BadRequestException(
        'Công việc không còn ở trạng thái đang thực hiện',
      );
    }

    return {
      success: true,
      sharing: true,
    };
  }

  async get(user: CurrentUser, id: number) {
    const task = await this.task(user, id);

    const result = await this.db.getConnection().native.query(
      `SELECT
         ST_Y(v."ViTri") AS lat,
         ST_X(v."ViTri") AS lng,
         v."DoChinhXac" AS accuracy,
         v."ThoiGianCapNhat" AS "updatedAt",
         v."DangChiaSe" AS sharing
       FROM public."ViTriGiaoNhan" v
       WHERE v."MaCongViec" = $1
         AND v."MaNV" = $2
         AND v."DangChiaSe" = TRUE
         AND v."ThoiGianCapNhat" >= NOW() - INTERVAL '2 minutes'
         AND $3 = 'Đang thực hiện'`,
      [id, task.MaNV, task.TrangThai],
    );

    const position = result.rows[0] ?? null;

    return {
      maCongViec: task.MaCongViec,
      maDH: task.MaDH,
      maDT: task.MaDT,
      loaiCongViec: task.LoaiCongViec,
      trangThai: task.TrangThai,
      tenNhanVien: task.TenNhanVien,
      ngayGiaoDuKien: task.NgayHen,
      ngayGiaoThucTe:
        task.TrangThai === 'Hoàn tất'
          ? task.NgayHoanTat
          : null,
      destination: {
        address: task.DiaChi,
        lat:
          task.ViDo == null
            ? null
            : Number(task.ViDo),
        lng:
          task.KinhDo == null
            ? null
            : Number(task.KinhDo),
      },
      workerPosition: position
        ? {
            lat: Number(position.lat),
            lng: Number(position.lng),
            accuracy:
              position.accuracy == null
                ? null
                : Number(position.accuracy),
            updatedAt: position.updatedAt,
          }
        : null,
      sharing: position !== null,
    };
  }
}