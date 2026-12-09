const assert = require('node:assert/strict');
module.exports = async function relocation(
  t,
  {
    request,
    A,
    S,
    C,
    staff,
    delivery,
    sqlClient,
    when,
    rentalId,
    rentalAsset,
    addressId,
  },
) {
  await t.test(
    'rental relocation moves future work while preserving completed care locations',
    async () => {
      const active = await request(
        '/operations/care',
        A,
        'POST',
        {
          maCay: rentalAsset.MaCay,
          maNV: staff.user.MaNV,
          ngayHen: when(120),
          noiDung: 'Kiểm tra trước đổi địa điểm',
          phiDuKien: 0,
        },
        201,
      );
      await request(`/operations/care/${active.MaLichCS}/consent`, C, 'PATCH', {
        agree: true,
      });
      await sqlClient.query(
        `UPDATE public."LichChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLichCS"=$1`,
        [active.MaLichCS],
      );
      await request(`/operations/care/${active.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Đang thực hiện',
      });
      await request(
        `/operations/rentals/${rentalId}/location`,
        A,
        'PATCH',
        { maDiaChi: addressId },
        400,
      );
      await request(
        `/operations/locations/rental/${rentalId}`,
        A,
        'PATCH',
        { kinhDo: 106.81, viDo: 10.81 },
        400,
      );
      await request(`/operations/care/${active.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Hoàn tất',
        ketQua: 'Đã hoàn tất kiểm tra tại địa điểm cũ',
      });
      const historical = await request(
        `/operations/care/${active.MaLichCS}`,
        C,
      );
      const pending = await request(
        '/operations/care',
        A,
        'POST',
        {
          maCay: rentalAsset.MaCay,
          maNV: staff.user.MaNV,
          ngayHen: when(240),
          noiDung: 'Chuyển theo địa điểm mới',
          phiDuKien: 10000,
        },
        201,
      );
      await request(
        `/operations/care/${pending.MaLichCS}/consent`,
        C,
        'PATCH',
        { agree: true },
      );
      const pickup = await request(
        '/operations/tasks',
        A,
        'POST',
        {
          maDT: rentalId,
          maNV: delivery.user.MaNV,
          loaiCongViec: 'Thu hồi cây',
          ngayHen: when(1),
        },
        201,
      );
      await request(
        `/operations/rentals/${rentalId}/location`,
        C,
        'PATCH',
        { maDiaChi: addressId },
        403,
      );
      await request(`/operations/rentals/${rentalId}/location`, A, 'PATCH', {
        maDiaChi: addressId,
      });
      let moved = (await request(`/operations/care/${pending.MaLichCS}`, C))
        .care;
      assert.equal(moved.TrangThai, 'Chờ xác nhận');
      assert.equal(moved.KhachDongYPhi, 0);
      assert.equal(moved.KinhDo, 106.8);
      assert.equal(moved.ViDo, 10.8);
      assert.notEqual(moved.MaDiaChi, historical.care.MaDiaChi);
      const intermediate = moved.MaDiaChi;
      await request(`/operations/locations/rental/${rentalId}`, A, 'PATCH', {
        kinhDo: 106.81,
        viDo: 10.81,
      });
      moved = (await request(`/operations/care/${pending.MaLichCS}`, C)).care;
      assert.equal(moved.KinhDo, 106.81);
      assert.notEqual(moved.MaDiaChi, intermediate);
      const currentAddress = moved.MaDiaChi;
      await request(
        `/operations/care/${pending.MaLichCS}/consent`,
        C,
        'PATCH',
        { agree: true },
      );
      await request(`/operations/locations/rental/${rentalId}`, A, 'PATCH', {
        kinhDo: 106.81000001,
        viDo: 10.81000001,
      });
      const unchanged = (
        await request(`/operations/care/${pending.MaLichCS}`, C)
      ).care;
      assert.equal(unchanged.MaDiaChi, currentAddress);
      assert.equal(unchanged.KhachDongYPhi, 1);
      const old = (await request(`/operations/care/${active.MaLichCS}`, C))
        .care;
      assert.equal(old.MaDiaChi, historical.care.MaDiaChi);
      assert.equal(old.KinhDo, historical.care.KinhDo);
      assert.equal(
        Number(
          (
            await sqlClient.query(
              `SELECT "KinhDo" FROM public."DiaChi" WHERE "MaDiaChi"=$1`,
              [intermediate],
            )
          ).rows[0].KinhDo,
        ),
        106.8,
      );
      const task = (await request(`/operations/tasks/${pickup.MaCongViec}`, A))
        .task;
      assert.equal(task.KinhDo, 106.81);
      assert.equal(task.ViDo, 10.81);
      assert.ok(task.DiaChi.includes('Changed address book'));
      await request(
        `/operations/tasks/${pickup.MaCongViec}`,
        delivery.accessToken,
        'PATCH',
        { trangThai: 'Đã nhận' },
      );
      await request(
        `/operations/rentals/${rentalId}/location`,
        A,
        'PATCH',
        { maDiaChi: addressId },
        400,
      );
      await request(`/operations/tasks/${pickup.MaCongViec}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử đổi địa điểm',
      });
      await request(`/operations/care/${pending.MaLichCS}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử đổi địa điểm',
      });
    },
  );
};
