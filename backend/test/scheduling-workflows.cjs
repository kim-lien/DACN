const assert = require('node:assert/strict');
module.exports = async function scheduling(
  t,
  {
    request,
    A,
    S,
    C,
    staff,
    otherStaff,
    delivery,
    sqlClient,
    base,
    when,
    productId,
    database,
  },
) {
  const assets = (await request('/operations/assets', A)).filter(
    (a) => a.TrangThai === 'Trong kho' && !a.MaCTDT,
  );
  const asset = assets.find((a) => a.MaSP === productId) || assets[0];
  const ticket = (
    await sqlClient.query(
      `SELECT "MaYC" FROM public."YeuCauHauMai" WHERE "NhomYeuCau" IN('Bảo hành','Hậu mãi') AND "TrangThai" NOT IN('Đã đóng','Đã hủy','Từ chối') ORDER BY "MaYC" DESC LIMIT 1`,
    )
  ).rows[0];
  const createCare = (maCay, maNV, minutes) => ({
    maCay,
    maNV,
    ngayHen: when(minutes),
    noiDung: 'Kiểm tra lịch chăm sóc không trùng',
    phiDuKien: 0,
  });
  await t.test(
    'calendar timestamps validate real dates and consistently use Vietnam time',
    () => {
      const { timestampValue } = require('../dist/services/WorkflowCommon');
      const { pgTimestamp } = require('../dist/config/Postgres');
      assert.equal(
        pgTimestamp(new Date('2026-11-20T03:00:00.123Z')),
        '2026-11-20 10:00:00.123',
      );
      for (const invalid of [
        '2026-02-30T10:00',
        '2025-02-29T10:00',
        '2026-11-20T24:00',
        '2026-11-20T10:61',
        '2026-11-20',
        '2026-11-20T10:00 garbage',
      ])
        assert.throws(() => timestampValue(invalid));
      assert.equal(
        timestampValue('2026-11-20T10:00').toISOString(),
        '2026-11-20T03:00:00.000Z',
      );
      assert.equal(
        timestampValue('2024-02-29T10:00:00.123+07:00').toISOString(),
        '2024-02-29T03:00:00.123Z',
      );
      assert.equal(
        timestampValue('2026-11-20T03:00:00Z').toISOString(),
        '2026-11-20T03:00:00.000Z',
      );
    },
  );
  await t.test(
    'support assignment lists and APIs reject delivery employees',
    async () => {
      const support = await request('/support/employees', A),
        rentals = await request('/rentals/employees', A);
      assert.ok(!support.some((n) => n.MaNV === delivery.user.MaNV));
      assert.ok(!rentals.data.some((n) => n.MaNV === delivery.user.MaNV));
      await request(
        `/support/tickets/${ticket.MaYC}/assign`,
        A,
        'PATCH',
        { maNV: delivery.user.MaNV },
        400,
      );
    },
  );
  await t.test('database errors return safe, actionable HTTP responses', () => {
    const {
      DatabaseErrorFilter,
    } = require('../dist/filters/DatabaseErrorFilter');
    const filter = new DatabaseErrorFilter();
    for (const [code, status] of [
      ['23505', 409],
      ['23503', 400],
      ['23514', 400],
      ['23502', 400],
      ['22P02', 400],
      ['22007', 400],
      ['22008', 400],
      ['22003', 400],
      ['40001', 409],
      ['40P01', 409],
    ]) {
      let actual, payload;
      const response = {
        status(value) {
          actual = value;
          return this;
        },
        json(value) {
          payload = value;
        },
      };
      filter.catch(
        {
          code,
          message: 'PRIVATE_DATABASE_DETAIL',
          detail: 'PRIVATE_DATABASE_DETAIL',
        },
        { switchToHttp: () => ({ getResponse: () => response }) },
      );
      assert.equal(actual, status);
      assert.ok(payload.message);
      assert.ok(!JSON.stringify(payload).includes('PRIVATE_DATABASE_DETAIL'));
    }
  });
  await t.test(
    'support and plant calendars share conflicts and enforce staff roles',
    async () => {
      await request(
        `/support/tickets/${ticket.MaYC}/appointments`,
        A,
        'POST',
        {
          maNV: delivery.user.MaNV,
          loaiCongViec: 'Kiểm tra',
          ngayHen: when(180),
          diaDiem: 'Test',
        },
        400,
      );
      const appointment = await request(
        `/support/tickets/${ticket.MaYC}/appointments`,
        A,
        'POST',
        {
          maNV: staff.user.MaNV,
          loaiCongViec: 'Kiểm tra',
          ngayHen: when(180),
          diaDiem: 'Test',
        },
        201,
      );
      await request(
        '/operations/care',
        A,
        'POST',
        createCare(asset.MaCay, staff.user.MaNV, 180),
        400,
      );
      const care = await request(
        '/operations/care',
        A,
        'POST',
        createCare(asset.MaCay, otherStaff.user.MaNV, 180),
        201,
      );
      await request(
        `/support/tickets/${ticket.MaYC}/appointments`,
        A,
        'POST',
        {
          maNV: otherStaff.user.MaNV,
          loaiCongViec: 'Kiểm tra',
          ngayHen: when(180),
          diaDiem: 'Test',
        },
        400,
      );
      const later = await request(
        '/operations/care',
        A,
        'POST',
        createCare(asset.MaCay, staff.user.MaNV, 300),
        201,
      );
      await request(
        `/operations/care/${later.MaLichCS}`,
        A,
        'PATCH',
        { ngayHen: when(180) },
        400,
      );
      await request(`/operations/care/${care.MaLichCS}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử lịch',
      });
      await request(`/operations/care/${later.MaLichCS}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử lịch',
      });
      await request(`/support/appointments/${appointment.maLich}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử lịch',
      });
    },
  );
  await t.test(
    'concurrent bookings cannot assign two plants to one employee at the same time',
    async () => {
      const responses = await Promise.all(
        assets.slice(0, 2).map((a) =>
          fetch(base + '/operations/care', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + A,
            },
            body: JSON.stringify(createCare(a.MaCay, staff.user.MaNV, 720)),
          }),
        ),
      );
      const statuses = responses.map((r) => r.status);
      assert.equal(statuses.filter((s) => s === 201).length, 1);
      assert.ok(
        statuses.every((s) => [201, 400, 409].includes(s)),
        statuses.join(','),
      );
      for (const response of responses) {
        if (response.status === 201) {
          const care = await response.json();
          await request(`/operations/care/${care.MaLichCS}`, A, 'PATCH', {
            trangThai: 'Đã hủy',
            ketQua: 'Kết thúc kiểm thử đồng thời',
          });
        }
      }
    },
  );
  await t.test(
    'inventory care blocks availability until a separate health inspection releases it',
    async () => {
      const before = (await request('/stock/products/' + asset.MaSP)).data
        .SoLuongKhaDung;
      const care = await request(
        '/operations/care',
        A,
        'POST',
        createCare(asset.MaCay, staff.user.MaNV, 120),
        201,
      );
      await request(`/operations/care/${care.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Đã xác nhận',
      });
      await sqlClient.query(
        `UPDATE public."LichChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLichCS"=$1`,
        [care.MaLichCS],
      );
      await request(`/operations/care/${care.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Đang thực hiện',
      });
      assert.equal(
        (await request('/operations/assets/' + asset.MaCay, A)).asset.TrangThai,
        'Bảo dưỡng',
      );
      await request(
        `/operations/assets/${asset.MaCay}/health`,
        S,
        'PATCH',
        {
          tinhTrang: 'Không được kết thúc bảo dưỡng khi còn chăm sóc',
          trangThai: 'Trong kho',
        },
        400,
      );
      assert.equal(
        (await request('/stock/products/' + asset.MaSP)).data.SoLuongKhaDung,
        before - 1,
      );
      await request(`/operations/care/${care.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Hoàn tất',
        ketQua: 'Đã thay đất và kiểm tra tình trạng cây',
      });
      assert.equal(
        (await request('/stock/products/' + asset.MaSP)).data.SoLuongKhaDung,
        before - 1,
      );
      await request(`/operations/assets/${asset.MaCay}/health`, S, 'PATCH', {
        tinhTrang: 'Đủ điều kiện sử dụng sau chăm sóc',
        trangThai: 'Trong kho',
      });
      assert.equal(
        (await request('/stock/products/' + asset.MaSP)).data.SoLuongKhaDung,
        before,
      );
    },
  );
  await t.test(
    'an old inventory care assignment grants no write access to a new rental',
    async () => {
      const free = (await request('/operations/assets', A))
        .filter((a) => a.MaSP === productId && a.TrangThai === 'Trong kho')
        .sort((a, b) => a.MaCay - b.MaCay)[0];
      const pending = await request(
        '/operations/care',
        A,
        'POST',
        createCare(free.MaCay, otherStaff.user.MaNV, 180),
        201,
      );
      const address = (await request('/addresses', C)).data[0],
        day = new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date()),
        end = new Date(Date.parse(day) + 2 * 86400000)
          .toISOString()
          .slice(0, 10);
      const order = (
        await request(
          '/checkout/place-order',
          C,
          'POST',
          {
            maDiaChi: address.MaDiaChi,
            delivery: {
              tenNguoiNhan: address.TenNguoiNhan,
              soDienThoai: address.SDT,
              tinhThanh: address.TinhThanh,
              diaChiChiTiet: address.DiaChiChiTiet,
            },
            paymentMethod: 'Chuyển khoản',
            items: [
              {
                maSP: productId,
                loaiGiaoDich: 'Thuê',
                soLuong: 1,
                ngayBatDauThue: day,
                ngayKetThucThue: end,
                goiThue: 'Cơ bản',
              },
            ],
          },
          201,
        )
      ).data;
      const rentalId = order.maDTs[0];
      await request(`/rentals/${rentalId}/assign`, A, 'PATCH', {
        maNV: staff.user.MaNV,
      });
      assert.equal(
        (await request('/operations/rentals/' + rentalId, C)).items[0].MaCay,
        free.MaCay,
      );
      await request(
        `/operations/assets/${free.MaCay}/health`,
        otherStaff.accessToken,
        'PATCH',
        { tinhTrang: 'Quyền chăm sóc kho cũ không áp dụng cho hợp đồng mới' },
        403,
      );
      await request(
        `/operations/care/${pending.MaLichCS}`,
        otherStaff.accessToken,
        'PATCH',
        { trangThai: 'Đã xác nhận' },
        400,
      );
      await request(
        `/operations/care/${pending.MaLichCS}`,
        otherStaff.accessToken,
        'PATCH',
        { trangThai: 'Đã hủy', ketQua: 'Cây đã được phân bổ cho hợp đồng mới' },
      );
      await request(`/rentals/${rentalId}/status`, A, 'PATCH', {
        trangThai: 'Đã hủy',
      });
    },
  );
  await t.test(
    'overrunning work prevents a second employee or plant job from starting',
    async () => {
      const other = assets.find((a) => a.MaCay !== asset.MaCay),
        first = await request(
          '/operations/care',
          A,
          'POST',
          createCare(asset.MaCay, staff.user.MaNV, 120),
          201,
        ),
        samePlant = await request(
          '/operations/care',
          A,
          'POST',
          createCare(asset.MaCay, otherStaff.user.MaNV, 300),
          201,
        ),
        sameWorker = await request(
          '/operations/care',
          A,
          'POST',
          createCare(other.MaCay, staff.user.MaNV, 480),
          201,
        );
      for (const [care, token] of [
        [first, S],
        [samePlant, otherStaff.accessToken],
        [sameWorker, S],
      ])
        await request(`/operations/care/${care.MaLichCS}`, token, 'PATCH', {
          trangThai: 'Đã xác nhận',
        });
      await sqlClient.query(
        `UPDATE public."LichChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLichCS"=ANY($1::integer[])`,
        [[first.MaLichCS, samePlant.MaLichCS, sameWorker.MaLichCS]],
      );
      await request(`/operations/care/${first.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Đang thực hiện',
      });
      await request(
        `/operations/care/${samePlant.MaLichCS}`,
        otherStaff.accessToken,
        'PATCH',
        { trangThai: 'Đang thực hiện' },
        400,
      );
      await request(
        `/operations/care/${sameWorker.MaLichCS}`,
        S,
        'PATCH',
        { trangThai: 'Đang thực hiện' },
        400,
      );
      const appointment = await request(
        `/support/tickets/${ticket.MaYC}/appointments`,
        A,
        'POST',
        {
          maNV: staff.user.MaNV,
          loaiCongViec: 'Kiểm tra',
          ngayHen: when(120),
          diaDiem: 'Delayed job fixture',
        },
        201,
      );
      await request(`/support/appointments/${appointment.maLich}`, S, 'PATCH', {
        trangThai: 'Đã xác nhận',
      });
      await sqlClient.query(
        `UPDATE public."LichHenChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLich"=$1`,
        [appointment.maLich],
      );
      await request(
        `/support/appointments/${appointment.maLich}`,
        S,
        'PATCH',
        { trangThai: 'Đang thực hiện' },
        400,
      );
      await request(`/operations/care/${first.MaLichCS}`, S, 'PATCH', {
        trangThai: 'Hoàn tất',
        ketQua: 'Đã hoàn tất công việc kéo dài',
      });
      for (const care of [samePlant, sameWorker])
        await request(`/operations/care/${care.MaLichCS}`, A, 'PATCH', {
          trangThai: 'Đã hủy',
          ketQua: 'Sắp xếp lại sau công việc bị kéo dài',
        });
      await request(`/operations/assets/${asset.MaCay}/health`, S, 'PATCH', {
        tinhTrang: 'Kiểm tra sau công việc kéo dài',
        trangThai: 'Trong kho',
      });
      await request(`/support/appointments/${appointment.maLich}`, S, 'PATCH', {
        trangThai: 'Đang thực hiện',
      });
      await request(`/support/appointments/${appointment.maLich}`, S, 'PATCH', {
        trangThai: 'Hoàn tất',
        ketQua: 'Đã thực hiện sau khi kết thúc công việc trước',
      });
    },
  );
  await t.test(
    'dashboard totals and upcoming work remain correct beyond 500 historical records',
    async () => {
      const beforeDelivery = await request(
          '/operations/dashboard',
          delivery.accessToken,
        ),
        beforeStaff = await request('/operations/dashboard', S);
      const source = (
        await sqlClient.query(
          `SELECT "MaDH" FROM public."CongViecGiaoNhan" WHERE "MaNV"=$1 AND "MaDH" IS NOT NULL LIMIT 1`,
          [delivery.user.MaNV],
        )
      ).rows[0];
      let deliveryIds = [],
        careIds = [],
        future;
      try {
        deliveryIds = (
          await sqlClient.query(
            `INSERT INTO public."CongViecGiaoNhan"("MaDH","LoaiCongViec","MaNV","NgayHen","DiaChi","TrangThai","NgayHoanTat") SELECT $1,'Giao hàng mua',$2,LOCALTIMESTAMP(0)-n*INTERVAL '1 day','Historical dashboard fixture','Hoàn tất',LOCALTIMESTAMP(0)-n*INTERVAL '1 day' FROM generate_series(1,505) n RETURNING "MaCongViec"`,
            [source.MaDH, delivery.user.MaNV],
          )
        ).rows.map((r) => r.MaCongViec);
        careIds = (
          await sqlClient.query(
            `INSERT INTO public."LichChamSoc"("MaCay","MaNV","NgayHen","NoiDung","TrangThai","NgayHoanTat") SELECT $1,$2,LOCALTIMESTAMP(0)-n*INTERVAL '1 day','Historical dashboard fixture','Hoàn tất',LOCALTIMESTAMP(0)-n*INTERVAL '1 day' FROM generate_series(1,505) n RETURNING "MaLichCS"`,
            [asset.MaCay, staff.user.MaNV],
          )
        ).rows.map((r) => r.MaLichCS);
        future = await request(
          '/operations/care',
          A,
          'POST',
          createCare(asset.MaCay, staff.user.MaNV, 180),
          201,
        );
        const courier = await request(
            '/operations/dashboard',
            delivery.accessToken,
          ),
          worker = await request('/operations/dashboard', S);
        assert.equal(
          courier.personal.assignedTasks,
          beforeDelivery.personal.assignedTasks + 505,
        );
        assert.equal(
          courier.personal.delivered,
          beforeDelivery.personal.delivered + 505,
        );
        assert.equal(
          worker.personal.careCompleted,
          beforeStaff.personal.careCompleted + 505,
        );
        assert.ok(worker.care.some((c) => c.MaLichCS === future.MaLichCS));
        assert.ok(
          worker.care.every(
            (c) => !['Hoàn tất', 'Đã hủy'].includes(c.TrangThai),
          ),
        );
      } finally {
        if (future)
          await request(`/operations/care/${future.MaLichCS}`, A, 'PATCH', {
            trangThai: 'Đã hủy',
            ketQua: 'Kết thúc kiểm thử dashboard',
          });
        if (deliveryIds.length)
          await sqlClient.query(
            `DELETE FROM public."CongViecGiaoNhan" WHERE "MaCongViec"=ANY($1::integer[])`,
            [deliveryIds],
          );
        if (careIds.length)
          await sqlClient.query(
            `DELETE FROM public."LichChamSoc" WHERE "MaLichCS"=ANY($1::integer[])`,
            [careIds],
          );
      }
    },
  );
  await t.test(
    'support appointments send deduplicated staff, customer and overdue reminders',
    async () => {
      const appointment = await request(
        `/support/tickets/${ticket.MaYC}/appointments`,
        A,
        'POST',
        {
          maNV: staff.user.MaNV,
          loaiCongViec: 'Kiểm tra',
          ngayHen: when(30),
          diaDiem: 'Reminder fixture',
        },
        201,
      );
      await sqlClient.query(
        `UPDATE public."LichHenChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLich"=$1`,
        [appointment.maLich],
      );
      const {
        NotificationService,
      } = require('../dist/services/NotificationService');
      const db = { getConnection: () => database };
      await new NotificationService(db).reminders();
      await new NotificationService(db).reminders();
      const reminders = (
        await sqlClient.query(
          `SELECT "MaNguoiDung","Khoa","LienKet" FROM public."ThongBao" WHERE "Khoa" LIKE $1 OR "Khoa" LIKE $2`,
          [
            'appointment-reminder-' + appointment.maLich + '-%',
            'overdue-appointment-reminder-' + appointment.maLich + '-%',
          ],
        )
      ).rows;
      assert.equal(reminders.length, 3);
      assert.equal(new Set(reminders.map((n) => n.MaNguoiDung)).size, 3);
      assert.ok(
        reminders.some(
          (n) =>
            n.LienKet === '/staff/appointments-detail?id=' + appointment.maLich,
        ),
      );
      assert.ok(reminders.some((n) => n.LienKet === '/customer/appointments'));
      await request(`/support/appointments/${appointment.maLich}`, A, 'PATCH', {
        trangThai: 'Đã hủy',
        ketQua: 'Kết thúc kiểm thử nhắc lịch',
      });
    },
  );
};
