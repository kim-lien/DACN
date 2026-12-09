BEGIN;
ALTER TABLE public."TonKho" ADD COLUMN IF NOT EXISTS "SoLuongGiuCho" integer NOT NULL DEFAULT 0 CHECK ("SoLuongGiuCho">=0 AND "SoLuongGiuCho"<="SoLuongKhaDung");
CREATE TABLE IF NOT EXISTS public."PhanBoTonKho" (
 "MaPhanBo" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 "MaTonKho" integer NOT NULL REFERENCES public."TonKho"("MaTonKho"),
 "MaCTDH" integer REFERENCES public."ChiTietDonHang"("MaCTDH"),
 "MaCTDT" integer REFERENCES public."ChiTietDonThue"("MaCTDT"),
 "SoLuong" integer NOT NULL CHECK("SoLuong">0),
 "TrangThai" varchar(30) NOT NULL DEFAULT 'Giữ chỗ' CHECK("TrangThai" IN('Giữ chỗ','Đã xuất','Đã hoàn','Đã hủy')),
 "NgayCapNhat" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
 CHECK(num_nonnulls("MaCTDH","MaCTDT")=1)
);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_PhanBoMua" ON public."PhanBoTonKho"("MaCTDH","MaTonKho") WHERE "MaCTDH" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_PhanBoThue" ON public."PhanBoTonKho"("MaCTDT","MaTonKho") WHERE "MaCTDT" IS NOT NULL;
CREATE OR REPLACE VIEW public."vwTonKho" AS SELECT tk."MaTonKho",k."MaKho",k."TenKho",sp."MaSP",sp."TenSP",tk."SoLuongTon",tk."SoLuongDangThue",(tk."SoLuongKhaDung"-tk."SoLuongGiuCho") AS "SoLuongKhaDung",tk."SoLuongGiuCho" FROM public."TonKho" tk JOIN public."Kho" k ON k."MaKho"=tk."MaKho" JOIN public."SanPham" sp ON sp."MaSP"=tk."MaSP";
CREATE TABLE IF NOT EXISTS public."NhatKyQuanTri"("MaNhatKy" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"MaNguoiDung" integer REFERENCES public."NguoiDung"("MaNguoiDung"),"DoiTuong" text NOT NULL,"MaDoiTuong" integer NOT NULL,"ThaoTac" text NOT NULL,"DuLieu" jsonb,"ThoiGian" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0));
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_GiaoDichQuyetToanCho" ON public."ThanhToan"("MaDT","LoaiThanhToan") WHERE "TrangThai"='Chờ thanh toán' AND "LoaiThanhToan" IN('Hoàn cọc','Bồi thường');
COMMIT;
