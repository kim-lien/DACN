import { Injectable, NotFoundException } from '@nestjs/common';
import * as sql from '../config/Postgres';
import { DatabaseConfig } from '../config/DatabaseConfig';

@Injectable()
export class PlantService {
  constructor(private readonly databaseConfig: DatabaseConfig) {}

  async getAllPlants() {
    const pool = this.databaseConfig.getConnection();

    const result = await pool.request().query(`
      SELECT
        "MaSP",
        "MaDM",
        "TenSP",
        "MoTa",
        "HinhAnh",
        "LoaiSanPham",
        "GiaBan",
        "GiaThueTheoNgay",
        "GiaTriCay",
        "DuDieuKienBaoHanh",
        "ChieuCao",
        "NhuCauAnhSang",
        "HuongDanChamSoc",
        "DonViTinh",
        "TrangThai",
        "NoiBat",
        (SELECT COALESCE(SUM(tk."SoLuongKhaDung"-tk."SoLuongGiuCho"-tk."SoLuongBaoDuong"),0) FROM public."TonKho" tk JOIN public."Kho" k ON k."MaKho"=tk."MaKho" WHERE tk."MaSP"=SP."MaSP" AND k."TrangThai"=1) AS "SoLuongKhaDung"
      FROM public."SanPham" SP
      WHERE SP."TrangThai"=1 ORDER BY "MaSP" DESC
    `);

    return {
      success: true,
      total: result.recordset.length,
      data: result.recordset,
    };
  }

  async getPlantById(id: number) {
    const pool = this.databaseConfig.getConnection();

    const result = await pool.request().input('MaSP', sql.Int, id).query(`
        SELECT
          "MaSP",
          "MaDM",
          "TenSP",
          "MoTa",
          "HinhAnh",
          "LoaiSanPham",
          "GiaBan",
          "GiaThueTheoNgay",
          "GiaTriCay",
          "DuDieuKienBaoHanh",
          "ChieuCao",
          "NhuCauAnhSang",
          "HuongDanChamSoc",
          "DonViTinh",
          "TrangThai",
        "NoiBat",
        (SELECT COALESCE(SUM(tk."SoLuongKhaDung"-tk."SoLuongGiuCho"-tk."SoLuongBaoDuong"),0) FROM public."TonKho" tk JOIN public."Kho" k ON k."MaKho"=tk."MaKho" WHERE tk."MaSP"=SP."MaSP" AND k."TrangThai"=1) AS "SoLuongKhaDung"
        FROM public."SanPham" SP
        WHERE SP."MaSP" = @MaSP AND SP."TrangThai"=1
      `);

    if (result.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy sản phẩm');
    }

    return {
      success: true,
      data: result.recordset[0],
    };
  }
}
