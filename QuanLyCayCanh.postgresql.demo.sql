-- Optional demonstration transactions. Import once after the base schema.
BEGIN;
INSERT INTO "DiaChi"("MaNguoiDung","TenNguoiNhan","SDT","TinhThanh","DiaChiChiTiet","MacDinh") SELECT "MaNguoiDung","HoTen","SDT",'TP.HCM','28 Nguyễn Thị Minh Khai',1 FROM "NguoiDung" WHERE "TenDangNhap" IN ('nhai4','nhai5','nhai6');
INSERT INTO "DonHang"("MaKH","MaNV","MaDiaChiGiao","TrangThai","TrangThaiThanhToan","NgayGiaoThucTe") SELECT kh."MaKH",(SELECT "MaNV" FROM "NhanVien" WHERE "MaNguoiDung"=(SELECT "MaNguoiDung" FROM "NguoiDung" WHERE "TenDangNhap"='nhai3')),dc."MaDiaChi",'Đã giao','Đã thanh toán',LOCALTIMESTAMP(0)-INTERVAL '1 day' FROM "KhachHang" kh JOIN "DiaChi" dc ON dc."MaNguoiDung"=kh."MaNguoiDung";
INSERT INTO "ChiTietDonHang"("MaDH","MaSP","SoLuong","DonGiaGoc","DonGia","CoGoiBaoHanh","CoGoiChamSoc") SELECT d."MaDH",p."MaSP",1,p."GiaBan",p."GiaBan",1,1 FROM "DonHang" d CROSS JOIN LATERAL(SELECT * FROM "SanPham" WHERE "DuDieuKienBaoHanh"=1 AND "GiaBan" IS NOT NULL ORDER BY "GiaTriCay" DESC LIMIT 1)p;
INSERT INTO "ThanhToan"("MaDH","LoaiThanhToan","SoTien","PhuongThuc","TrangThai") SELECT "MaDH",'Mua hàng',"ThanhTien",'Chuyển khoản','Đã thanh toán' FROM "ChiTietDonHang";
INSERT INTO "DonThue"("MaKH","MaNV","MaDiaChiGiao","NgayBatDau","NgayKetThuc","MaHopDong","TienCocDuKien") SELECT kh."MaKH",(SELECT "MaNV" FROM "NhanVien" WHERE "MaNguoiDung"=(SELECT "MaNguoiDung" FROM "NguoiDung" WHERE "TenDangNhap"='nhai3')),dc."MaDiaChi",CURRENT_DATE+1,CURRENT_DATE+8,'DEMO-PG-'||kh."MaKH",(SELECT ROUND("GiaTriCay"*1.5) FROM "SanPham" WHERE "TenSP"='Cây Kim Tiền') FROM "KhachHang" kh JOIN "DiaChi" dc ON dc."MaNguoiDung"=kh."MaNguoiDung";
INSERT INTO "ChiTietDonThue"("MaDT","MaSP","GiaTriCayKhiGiao","GiaThueGocTheoNgay","GiaThueTheoNgay","TienCoc") SELECT d."MaDT",p."MaSP",p."GiaTriCay",p."GiaThueTheoNgay",p."GiaThueTheoNgay",ROUND(p."GiaTriCay"*1.5) FROM "DonThue" d CROSS JOIN "SanPham" p WHERE p."TenSP"='Cây Kim Tiền';
INSERT INTO "YeuCauHauMai"("MaKH","MaDH","MaCTDH","MaChinhSach","MaNVXuLy","MaKenhTiepNhan","NhomYeuCau","LoaiYeuCau","TieuDe","MoTa","HanPhanHoi","HanXuLy") SELECT d."MaKH",d."MaDH",ct."MaCTDH",cs."MaChinhSach",d."MaNV",k."MaKenh",cs."NhomDichVu",CASE WHEN cs."NhomDichVu"='Bảo hành' THEN 'Kiểm tra' ELSE 'Tư vấn' END,cs."TenDichVu",'Yêu cầu kiểm tra và chăm sóc cây',LOCALTIMESTAMP(0)+INTERVAL '2 hours',LOCALTIMESTAMP(0)+INTERVAL '24 hours' FROM "DonHang" d JOIN "ChiTietDonHang" ct ON ct."MaDH"=d."MaDH" CROSS JOIN "ChinhSachDichVu" cs CROSS JOIN "KenhHoTro" k WHERE k."TenKenh"='Website' AND cs."TenDichVu" IN ('Tư vấn chăm sóc cây sau mua','Bảo hành chất lượng cây sau mua');
INSERT INTO "BaoHanh"("MaYC","NgayBatDau","NgayHetHan") SELECT "MaYC",LOCALTIMESTAMP(0)-INTERVAL '1 day',LOCALTIMESTAMP(0)+INTERVAL '29 days' FROM "YeuCauHauMai" WHERE "NhomYeuCau"='Bảo hành';
-- Pending rentals hold stock just like real checkouts.
DO $demo_stock$
DECLARE line record; stock_id integer;
BEGIN
 FOR line IN SELECT "MaCTDT","MaSP","SoLuong" FROM "ChiTietDonThue" ORDER BY "MaSP","MaCTDT" LOOP
  SELECT "MaTonKho" INTO stock_id FROM "TonKho" WHERE "MaSP"=line."MaSP" AND "SoLuongKhaDung"-"SoLuongGiuCho">=line."SoLuong" ORDER BY "MaTonKho" LIMIT 1 FOR UPDATE;
  IF stock_id IS NULL THEN RAISE EXCEPTION 'Demo: insufficient stock for product %',line."MaSP"; END IF;
  UPDATE "TonKho" SET "SoLuongGiuCho"="SoLuongGiuCho"+line."SoLuong" WHERE "MaTonKho"=stock_id;
  INSERT INTO "PhanBoTonKho"("MaTonKho","MaCTDT","SoLuong") VALUES(stock_id,line."MaCTDT",line."SoLuong");
 END LOOP;
END;
$demo_stock$;
SELECT public."freeze_order_addresses"();
COMMIT;


BEGIN;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
DO $data$
DECLARE
  v_staff_role integer;
  v_user integer;
  v_worker integer;
  v_admin integer;
  v_customer integer;
  v_cart integer;
  v_cay integer;
  v_yeucau integer;
  v_kenh integer;
  v_sp integer;
  v_donhang integer;
  v_donthue integer;
  v_ctkm integer;
  v_km integer;
  v_job integer;
  v_date date;
  v_seq integer;
  r record;
BEGIN
  SELECT "MaVaiTro" INTO v_staff_role FROM public."VaiTro" WHERE "TenVaiTro"='Nhân viên';
  IF v_staff_role IS NULL THEN RAISE EXCEPTION 'Không tìm thấy vai trò Nhân viên'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public."NguoiDung" WHERE lower("TenDangNhap")='tu1') THEN
    INSERT INTO public."NguoiDung"("MaVaiTro","HoTen","Email","MatKhau","SDT","TenDangNhap","TrangThai")
    VALUES(v_staff_role,'Nguyễn Thanh Tú','tu1@quanlycaycanh.test','$2b$10$gGc6f2RY4kVi6OIy9zrYx.xqBaH.4s38WRsizFRKsEaqifaRSzV0G','0900000101','tu1',1)
    RETURNING "MaNguoiDung" INTO v_user;
  ELSE
    SELECT "MaNguoiDung" INTO v_user FROM public."NguoiDung" WHERE lower("TenDangNhap")='tu1';
    IF NOT EXISTS(SELECT 1 FROM public."NguoiDung" WHERE "MaNguoiDung"=v_user AND "MaVaiTro"=v_staff_role) THEN
      RAISE EXCEPTION 'Tên đăng nhập tu1 hiện thuộc vai trò khác, không thay đổi tài khoản này';
    END IF;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."NhanVien" WHERE "MaNguoiDung"=v_user) THEN
    INSERT INTO public."NhanVien"("MaNguoiDung","ChucVu","NgayVaoLam","TrangThai")
    VALUES(v_user,'Nhân viên chăm sóc cây cảnh',DATE '2026-11-20',1);
  END IF;
  SELECT "MaNV" INTO v_worker FROM public."NhanVien" WHERE "MaNguoiDung"=v_user;
  SELECT n."MaNguoiDung" INTO v_admin FROM public."NguoiDung" n JOIN public."VaiTro" vt ON vt."MaVaiTro"=n."MaVaiTro" WHERE vt."TenVaiTro"='Quản trị viên' ORDER BY n."MaNguoiDung" LIMIT 1;
  IF v_admin IS NULL THEN v_admin:=v_user; END IF;
  SELECT "MaKH" INTO v_customer FROM public."KhachHang" ORDER BY "MaKH" LIMIT 1;
  SELECT "MaSP" INTO v_sp FROM public."SanPham" ORDER BY "MaSP" LIMIT 1;
  SELECT "MaCay" INTO v_cay FROM public."CayTrongKho" ORDER BY "MaCay" LIMIT 1;
  SELECT "MaDH" INTO v_donhang FROM public."DonHang" ORDER BY "MaDH" LIMIT 1;
  SELECT "MaDT" INTO v_donthue FROM public."DonThue" ORDER BY "MaDT" LIMIT 1;
  SELECT "MaKenh" INTO v_kenh FROM public."KenhHoTro" WHERE "TenKenh"='Website' LIMIT 1;
  IF v_kenh IS NULL THEN SELECT "MaKenh" INTO v_kenh FROM public."KenhHoTro" ORDER BY "MaKenh" LIMIT 1; END IF;

  IF NOT EXISTS(SELECT 1 FROM public."GioHang") THEN
    INSERT INTO public."GioHang"("MaKH")
      SELECT kh."MaKH" FROM public."KhachHang" kh WHERE NOT EXISTS(SELECT 1 FROM public."GioHang" gh WHERE gh."MaKH"=kh."MaKH") ORDER BY kh."MaKH" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."ChiTietGioHang") THEN
    INSERT INTO public."ChiTietGioHang"("MaGioHang","MaSP","SoLuong","LoaiGiaoDich")
      SELECT gh."MaGioHang",v_sp,1,'Mua' FROM public."GioHang" gh WHERE v_sp IS NOT NULL ORDER BY gh."MaGioHang" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."DanhGia") THEN
    INSERT INTO public."DanhGia"("MaKH","MaSP","SoSao","NoiDung","TrangThai")
      SELECT kh."MaKH",p."MaSP",4,'Đánh giá tham khảo về hình dáng và chất lượng cây cảnh; chưa xác minh là phản hồi khách hàng thật.',0
      FROM (SELECT "MaKH" FROM public."KhachHang" ORDER BY "MaKH" LIMIT 5) kh
      CROSS JOIN LATERAL (SELECT "MaSP" FROM public."SanPham" ORDER BY "MaSP" LIMIT 1) p
      LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."CongViecGiaoNhan") THEN
    INSERT INTO public."CongViecGiaoNhan"("MaDH","LoaiCongViec","MaNV","NgayHen","DiaChi","KinhDo","ViDo","TrangThai","GhiChu")
      SELECT dh."MaDH",'Giao hàng mua',v_worker,LOCALTIMESTAMP + (row_number() OVER(ORDER BY dh."MaDH")) * interval '1 day',
      coalesce(dc."DiaChiChiTiet",'Địa điểm nhận cây theo đơn hàng'),dc."KinhDo",dc."ViDo",'Đã hủy',
      'Bản ghi minh họa, không phải nhiệm vụ giao nhận thực tế'
      FROM public."DonHang" dh LEFT JOIN public."DiaChi" dc ON dc."MaDiaChi"=dh."MaDiaChiGiao"
      ORDER BY dh."MaDH" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."LichChamSoc") THEN
    INSERT INTO public."LichChamSoc"("MaCay","MaNV","NgayHen","NoiDung","TrangThai")
      SELECT cay."MaCay",v_worker,LOCALTIMESTAMP + row_number() OVER(ORDER BY cay."MaCay") * interval '1 day',
      'Lịch minh họa: kiểm tra độ ẩm đất và tình trạng lá (chưa phân công thực tế)','Đã hủy'
      FROM public."CayTrongKho" cay ORDER BY cay."MaCay" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."GiaHanDonThue") THEN
    INSERT INTO public."GiaHanDonThue"("MaDT","NgayKetThucCu","NgayKetThucMoi","TienBoSung","TrangThai","LyDo")
      SELECT dt."MaDT",dt."NgayKetThuc",dt."NgayKetThuc"+7,0,'Đã hủy',
      'Bản ghi mô phỏng chức năng gia hạn; chưa phát sinh đề nghị thực tế'
      FROM public."DonThue" dt ORDER BY dt."MaDT" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."LichSuTrangThai") THEN
    INSERT INTO public."LichSuTrangThai"("MaYC","TrangThaiMoi","MaNguoiThayDoi","LyDo")
      SELECT yc."MaYC",yc."TrangThai",v_admin,'Ghi nhận trạng thái hiện có khi bổ sung dữ liệu tham khảo; không phải lịch sử thực tế'
      FROM public."YeuCauHauMai" yc ORDER BY yc."MaYC" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."LichSuTuongTac") THEN
    INSERT INTO public."LichSuTuongTac"("MaYC","MaNguoiDung","MaKenh","LoaiTuongTac","NoiDung")
      SELECT yc."MaYC",v_admin,v_kenh,'Ghi chú',
      'Ghi chú dữ liệu tham khảo về quy trình tiếp nhận và chăm sóc cây; không phải tương tác thật'
      FROM public."YeuCauHauMai" yc WHERE v_kenh IS NOT NULL ORDER BY yc."MaYC" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."LichHenChamSoc") THEN
    INSERT INTO public."LichHenChamSoc"("MaYC","MaNV","LoaiCongViec","NgayHen","DiaDiem","TrangThai")
      SELECT yc."MaYC",v_worker,'Kiểm tra',LOCALTIMESTAMP + row_number() OVER(ORDER BY yc."MaYC")*interval '1 day',
      'Địa điểm chăm sóc tham khảo','Đã hủy'
      FROM public."YeuCauHauMai" yc WHERE yc."NhomYeuCau" IN ('Hậu mãi','Bảo hành') ORDER BY yc."MaYC" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."AnhNghiepVu") AND v_cay IS NOT NULL THEN
    INSERT INTO public."AnhNghiepVu"("MaCay","MaNguoiDung","Mime","NoiDungAnh","ChuThich")
      SELECT cay."MaCay",v_user,'image/png',decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP48OMDAAW0AtnfDtgFAAAAAElFTkSuQmCC','base64'),
      'Ảnh kiểm thử kích thước 1x1 pixel, không phải ảnh chụp cây thật'
      FROM public."CayTrongKho" cay ORDER BY cay."MaCay" LIMIT 5;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."NhatKyQuanTri") THEN
    INSERT INTO public."NhatKyQuanTri"("MaNguoiDung","DoiTuong","MaDoiTuong","ThaoTac","DuLieu")
      VALUES(v_admin,'BoDuLieuBoSung',0,'Khởi tạo dữ liệu tham khảo',jsonb_build_object('taiKhoan','tu1','mucDich','Kiểm tra dữ liệu mẫu, không phải hoạt động quản trị thực tế'));
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public."SuDungKhuyenMai") THEN
    INSERT INTO public."SuDungKhuyenMai"("MaKM","MaCTKM","MaDH","SoLuong","DaHuy")
      SELECT c."MaKM",c."MaCTKM",v_donhang,1,1
      FROM public."ChiTietKhuyenMai" c WHERE v_donhang IS NOT NULL ORDER BY c."MaCTKM" LIMIT 1;
  END IF;
END;
$data$;
COMMIT;

BEGIN;

DO $body$
DECLARE
    v_role integer;
    v_user integer;
    v_row record;
BEGIN
    SELECT "MaVaiTro" INTO v_role
    FROM public."VaiTro"
    WHERE "TenVaiTro" = 'Nhân viên giao nhận';

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Chưa có vai trò Nhân viên giao nhận. Kiểm tra migration của database.';
    END IF;

    FOR v_row IN
        SELECT * FROM (VALUES
            ('gn1', 'Nguyễn Văn Minh', 'gn1@quanlycaycanh.test', '0900000201', 'Nhân viên giao cây'),
            ('gn2', 'Trần Quốc Bảo', 'gn2@quanlycaycanh.test', '0900000202', 'Nhân viên thu hồi cây'),
            ('gn3', 'Lê Hoàng Phúc', 'gn3@quanlycaycanh.test', '0900000203', 'Nhân viên giao nhận cây cảnh')
        ) AS t(username, fullname, email, phone, jobtitle)
    LOOP
        SELECT "MaNguoiDung" INTO v_user
        FROM public."NguoiDung"
        WHERE lower("TenDangNhap") = lower(v_row.username);

        IF v_user IS NULL THEN
            IF EXISTS (
                SELECT 1 FROM public."NguoiDung"
                WHERE lower("Email") = lower(v_row.email)
            ) THEN
                RAISE EXCEPTION 'Email % đã được sử dụng cho tài khoản khác.', v_row.email;
            END IF;

            INSERT INTO public."NguoiDung"
                ("MaVaiTro", "HoTen", "Email", "MatKhau", "SDT", "TenDangNhap", "TrangThai")
            VALUES
                (v_role, v_row.fullname, v_row.email,
                 '$2b$12$qMLmNRnmIgWCnxCMP8Rz6eWqIgolwPseOnK/1cIoSa.1iGSbX4zKa',
                 v_row.phone, v_row.username, 1)
            RETURNING "MaNguoiDung" INTO v_user;
        ELSIF NOT EXISTS (
            SELECT 1 FROM public."NguoiDung"
            WHERE "MaNguoiDung" = v_user AND "MaVaiTro" = v_role
        ) THEN
            RAISE EXCEPTION 'Tên đăng nhập % đã thuộc vai trò khác; không sửa tài khoản cũ.', v_row.username;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public."NhanVien" WHERE "MaNguoiDung" = v_user
        ) THEN
            INSERT INTO public."NhanVien"
                ("MaNguoiDung", "ChucVu", "NgayVaoLam", "TrangThai")
            VALUES
                (v_user, v_row.jobtitle, DATE '2026-11-20', 1);
        END IF;
    END LOOP;
END
$body$;

COMMIT;

SELECT nd."TenDangNhap", nd."HoTen", vt."TenVaiTro", nv."MaNV", nv."TrangThai"
FROM public."NguoiDung" nd
JOIN public."VaiTro" vt ON vt."MaVaiTro" = nd."MaVaiTro"
JOIN public."NhanVien" nv ON nv."MaNguoiDung" = nd."MaNguoiDung"
WHERE vt."TenVaiTro" = 'Nhân viên giao nhận'
ORDER BY nd."TenDangNhap";
