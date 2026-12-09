const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { randomBytes } = require('node:crypto');
const { Client } = require('pg');
const { startPostgres } = require('./pg-server.cjs');
const pg = require('../dist/config/Postgres');

void test('named parameters ignore SQL literals/comments and reuse positions', () => {
  const bindings = new Map([['id', { type: pg.Int, value: 7 }]]);
  const query = pg.compileQuery(
    `SELECT @id, '@other; @id', "@column" -- @missing\n, @id`,
    bindings,
  );
  assert.deepEqual(query.values, [7]);
  assert.equal((query.text.match(/\$1::integer/g) || []).length, 2);
  assert.equal(
    pg.splitStatements(`SELECT ';'; SELECT $$a;b$$; -- comment;\nSELECT 1;`)
      .length,
    3,
  );
});

void test('PostgreSQL schema, API, transactions and service workflows', async (t) => {
  const runtime = await startPostgres();
  const originalCwd = process.cwd();
  let app, sqlClient, pool;
  try {
    sqlClient = new Client(runtime.config);
    await sqlClient.connect();
    for (const name of [
      'QuanLyCayCanh.postgresql.sql',
      'QuanLyCayCanh.postgresql.demo.sql',
    ])
      await sqlClient.query(
        fs.readFileSync(path.join(__dirname, '../..', name), 'utf8'),
      );
    assert.equal(
      (
        await sqlClient.query(
          `SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`,
        )
      ).rows[0].n,
      36,
    );
    console.log(
      'PASS: 36 tables, 5 views, triggers and demo transactions imported.',
    );
    await t.test(
      'every static backend SQL statement parses on PostgreSQL',
      async () => {
        const count = await require('./validate-sql.cjs')(sqlClient);
        assert.ok(count >= 90);
        console.log(`PASS: ${count} SQL statements validated.`);
      },
    );
    process.chdir(runtime.folder);
    pool = new pg.ConnectionPool({
      ...runtime.config,
      options: '-c timezone=Asia/Ho_Chi_Minh',
    });
    await pool.connect();

    await t.test(
      'rollback, RETURNING, row counts and timestamp round trip',
      async () => {
        const tx = new pg.Transaction(pool);
        await tx.begin(pg.ISOLATION_LEVEL.SERIALIZABLE);
        const created = await new pg.Request(tx)
          .input('name', pg.NVarChar(50), 'Rollback test')
          .query(
            `INSERT INTO public."VaiTro"("TenVaiTro") VALUES(@name) RETURNING "MaVaiTro"`,
          );
        assert.ok(created.recordset[0].MaVaiTro);
        await tx.rollback();
        assert.equal(
          (
            await pool
              .request()
              .query(
                `SELECT COUNT(*)::int AS n FROM public."VaiTro" WHERE "TenVaiTro"='Rollback test'`,
              )
          ).recordset[0].n,
          0,
        );
        const when = new Date('2026-11-20T01:00:00Z');
        const returned = await pool
          .request()
          .input('when', pg.DateTime2, when)
          .query(`SELECT @when AS "When", CAST(@when AS text) AS "Local"`);
        assert.equal(
          returned.recordset[0].When.toISOString(),
          when.toISOString(),
        );
        assert.match(returned.recordset[0].Local, /08:00:00/);
        const large = await pool
          .request()
          .query(`SELECT 9007199254740993::bigint AS "Large"`);
        assert.equal(large.recordset[0].Large, '9007199254740993');
      },
    );

    await t.test(
      'upgrade reconciles existing rentals and reservations without double counting',
      async () => {
        const {
          reconcileExistingStock,
        } = require('../dist/services/Inventory');
        const tx = new pg.Transaction(pool);
        await tx.begin(pg.ISOLATION_LEVEL.SERIALIZABLE);
        try {
          await tx.client.query(
            `DELETE FROM public."PhanBoTonKho"; UPDATE public."TonKho" SET "SoLuongGiuCho"=0`,
          );
          await tx.client.query(
            `UPDATE public."ChiTietDonThue" SET "MaCayThucTe"='LEGACY-TEST' WHERE "MaDT"=1`,
          );
          await tx.client.query(
            `UPDATE public."DonThue" SET "TrangThai"='Đang thuê',"NgayGiaoThucTe"=LOCALTIMESTAMP(0) WHERE "MaDT"=1`,
          );
          await tx.client.query(
            `UPDATE public."TonKho" SET "SoLuongDangThue"="SoLuongDangThue"+1 WHERE "MaTonKho"=(SELECT tk."MaTonKho" FROM public."TonKho" tk JOIN public."ChiTietDonThue" ct ON ct."MaSP"=tk."MaSP" WHERE ct."MaDT"=1 ORDER BY tk."MaTonKho" LIMIT 1)`,
          );
          const initial = await reconcileExistingStock(tx);
          assert.equal(initial.active, 1);
          const before = (
            await tx.client.query(
              `SELECT SUM("SoLuongGiuCho") AS held,SUM("SoLuongDangThue") AS rented FROM public."TonKho"`,
            )
          ).rows[0];
          await reconcileExistingStock(tx);
          const after = (
            await tx.client.query(
              `SELECT SUM("SoLuongGiuCho") AS held,SUM("SoLuongDangThue") AS rented FROM public."TonKho"`,
            )
          ).rows[0];
          assert.deepEqual(after, before);
          assert.equal(
            Number(
              (
                await tx.client.query(
                  `SELECT COUNT(*) AS n FROM public."PhanBoTonKho" WHERE "TrangThai"='Đã xuất'`,
                )
              ).rows[0].n,
            ),
            1,
          );
        } finally {
          await tx.rollback();
        }
      },
    );
    Object.assign(process.env, {
      DB_HOST: runtime.config.host,
      DB_PORT: String(runtime.config.port),
      DB_NAME: runtime.config.database,
      DB_USER: runtime.config.user,
      DB_PASSWORD: runtime.config.password,
      DB_SSL: 'false',
      JWT_SECRET: randomBytes(32).toString('hex'),
    });
    const { NestFactory } = require('@nestjs/core');
    const { AppModule } = require('../dist/modules/AppModule');
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
    async function request(route, token, method = 'GET', body, expected = 200) {
      const options = {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
      };
      if (body !== undefined) options.body = JSON.stringify(body);
      const response = await fetch(base + route, options);
      const data = await response.json();
      assert.equal(
        response.status,
        expected,
        `${method} ${route}: ${JSON.stringify(data)}`,
      );
      return data;
    }
    const login = async (username) =>
      request(
        '/auth/login',
        null,
        'POST',
        { tenDangNhap: username, matKhau: 'Demo@123456' },
        201,
      );
    const admin = await login('NHAI1'),
      staff = await login('nhai3'),
      customer = await login('nhai4'),
      otherStaff = await login('nhai2');
    const A = admin.accessToken,
      S = staff.accessToken,
      C = customer.accessToken;

    await t.test('authentication, registration and role scoping', async () => {
      await request(
        '/auth/login',
        null,
        'POST',
        { tenDangNhap: 'nhai1', matKhau: 'wrong' },
        401,
      );
      const registered = await request(
        '/auth/register',
        null,
        'POST',
        {
          tenDangNhap: 'pg_test',
          hoTen: 'PostgreSQL Test',
          email: 'pg-test@example.test',
          matKhau: 'Test@123456',
          sdt: '0901234567',
        },
        201,
      );
      assert.ok(registered.data.MaNguoiDung);
      assert.ok(registered.data.MaKH);
      await request(
        '/auth/register',
        null,
        'POST',
        {
          tenDangNhap: 'PG_TEST',
          hoTen: 'Duplicate',
          email: 'other@example.test',
          matKhau: 'Test@123456',
        },
        409,
      );
      await request('/orders', C, 'GET', undefined, 403);
      await request('/payments', C, 'GET', undefined, 403);
      await request('/support/employees', S, 'GET', undefined, 403);
      await request('/orders', null, 'GET', undefined, 401);
      assert.equal(
        (await request('/support/tickets', otherStaff.accessToken)).length,
        0,
      );
    });

    await t.test('all management and customer read APIs', async () => {
      const products = await request('/plants');
      assert.ok(products.data.length >= 10);
      assert.equal(
        typeof products.data.find((p) => p.GiaBan !== null).GiaBan,
        'number',
      );
      await request('/categories');
      await request('/plants/1');
      await request('/stock/products/1', A);
      await request('/db-check');
      for (const token of [A, S])
        for (const route of [
          '/orders',
          '/rentals',
          '/rentals/1',
          '/support/tickets',
          '/support/tickets?group=' + encodeURIComponent('Bảo hành'),
          '/support/dashboard',
          '/support/sla',
          '/support/appointments',
        ])
          await request(route, token);
      await request('/payments', A);
      await request('/support/employees', A);
      await request('/support/channels', A);
      await request('/addresses', C);
      await request('/checkout/my-orders', C);
      await request('/support/orders', C);
      await request('/support/policies', C, 'GET', undefined, 400);
      const bought = (
        await sqlClient.query(
          `SELECT c."MaDH",c."MaCTDH" FROM public."ChiTietDonHang" c JOIN public."DonHang" d ON d."MaDH"=c."MaDH" WHERE d."MaKH"=$1 LIMIT 1`,
          [customer.user.MaKH],
        )
      ).rows[0];
      await request(
        `/support/policies?loaiDon=${encodeURIComponent('Mua')}&maDon=${bought.MaDH}&maChiTiet=${bought.MaCTDH}&nhomYeuCau=${encodeURIComponent('Bảo hành')}`,
        C,
      );
    });

    await t.test(
      'ticket writes, RETURNING and appointment workflows',
      async () => {
        const tickets = await request('/support/tickets', A);
        const care = tickets.find((x) => x.NhomYeuCau === 'Hậu mãi');
        const warranty = tickets.find((x) => x.NhomYeuCau === 'Bảo hành');
        const detail = await request(`/support/tickets/${care.MaYC}`, A);
        assert.equal(detail.ticket.MaYC, care.MaYC);
        await request(`/support/tickets/${care.MaYC}/assign`, A, 'PATCH', {
          maNV: staff.user.MaNV,
        });
        await request(`/support/tickets/${care.MaYC}/status`, S, 'PATCH', {
          trangThai: 'Đang xác minh',
          lyDo: 'Kiểm tra PostgreSQL',
        });
        const channels = await request('/support/channels', A);
        const web = channels.find((c) => c.TenKenh === 'Website');
        const message = await request(
          `/support/tickets/${care.MaYC}/messages`,
          S,
          'POST',
          { maKenh: web.MaKenh, noiDung: 'PostgreSQL message' },
          201,
        );
        assert.ok(message);
        const photo = await request(
          `/support/tickets/${care.MaYC}/images`,
          S,
          'POST',
          {
            dataUrl:
              'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=',
          },
          201,
        );
        assert.ok(photo.maTuongTac);
        assert.equal(
          (await request(`/support/tickets/${care.MaYC}/images`, S)).data
            .length,
          1,
        );
        const appointment = await request(
          `/support/tickets/${warranty.MaYC}/appointments`,
          A,
          'POST',
          {
            maNV: staff.user.MaNV,
            loaiCongViec: 'Kiểm tra',
            ngayHen: new Date(Date.now() + 3600000).toISOString(),
            diaDiem: 'Test PostgreSQL',
          },
          201,
        );
        assert.ok(appointment);
        const appointments = await request(
          `/support/tickets/${warranty.MaYC}/appointments`,
          A,
        );
        const id = appointments[0].MaLich;
        await request(
          `/support/appointments/${id}`,
          otherStaff.accessToken,
          'PATCH',
          { trangThai: 'Đã xác nhận' },
          403,
        );
        await request(
          `/support/appointments/${id}`,
          C,
          'PATCH',
          { trangThai: 'Đã xác nhận' },
          403,
        );
        await request(`/support/appointments/${id}`, S, 'PATCH', {
          trangThai: 'Đã xác nhận',
        });
        await request(`/support/appointments/${id}`, S, 'PATCH', {
          trangThai: 'Đang thực hiện',
        });
        await sqlClient.query(
          `UPDATE public."LichHenChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 hour' WHERE "MaLich"=$1`,
          [id],
        );
        await request(`/support/appointments/${id}`, S, 'PATCH', {
          trangThai: 'Hoàn tất',
          ketQua: 'Đã kiểm tra PostgreSQL',
        });
        await request(
          `/support/tickets/${warranty.MaYC}/warranty/inspect`,
          S,
          'PATCH',
          {
            nguyenNhan: 'Test',
            ketQuaKiemTra: 'Đã kiểm tra',
            huongXuLy: 'Chăm sóc',
          },
        );
        await request(
          `/support/tickets/${warranty.MaYC}/warranty`,
          S,
          'PATCH',
          { ketLuan: 'Đủ điều kiện', ketQua: 'Đủ điều kiện kiểm thử' },
        );
        await request(
          `/support/tickets/${warranty.MaYC}/warranty/process`,
          S,
          'PATCH',
          {
            nguyenNhan: 'Test',
            ketQuaKiemTra: 'Đã chăm sóc cây',
            huongXuLy: 'Chăm sóc',
            trangThai: 'Hoàn tất',
          },
        );
        const policy = (
          await sqlClient.query(
            `SELECT "MaChinhSach" FROM public."ChinhSachDichVu" WHERE "TenDichVu"='Tư vấn chăm sóc cây sau mua'`,
          )
        ).rows[0];
        const bought = (
          await sqlClient.query(
            `SELECT c."MaDH",c."MaCTDH" FROM public."ChiTietDonHang" c JOIN public."DonHang" d ON d."MaDH"=c."MaDH" WHERE d."MaKH"=$1 LIMIT 1`,
            [customer.user.MaKH],
          )
        ).rows[0];
        const newTicket = await request(
          '/support/tickets',
          C,
          'POST',
          {
            maDH: bought.MaDH,
            maCTDH: bought.MaCTDH,
            maKenh: web.MaKenh,
            maChinhSach: policy.MaChinhSach,
            nhomYeuCau: 'Hậu mãi',
            loaiYeuCau: 'Tư vấn',
            tieuDe: 'Native PostgreSQL',
            moTa: 'Test parameter binding',
          },
          201,
        );
        assert.ok(newTicket.maYC);
      },
    );

    await t.test(
      'malformed checkout and payment inputs return 400 without changing transactions',
      async () => {
        const product = (await request('/plants')).data.find(
          (p) => p.LoaiSanPham === 'Bán',
        );
        const address = (await request('/addresses', C)).data[0];
        const valid = {
          maDiaChi: address.MaDiaChi,
          delivery: {
            tenNguoiNhan: 'Validation',
            soDienThoai: '0901234567',
            tinhThanh: 'TP.HCM',
            diaChiChiTiet: 'Test',
          },
          paymentMethod: 'Chuyển khoản',
          items: [{ maSP: product.MaSP, loaiGiaoDich: 'Mua', soLuong: 1 }],
        };
        const before = (
          await sqlClient.query(
            `SELECT (SELECT COUNT(*) FROM public."DonHang") AS orders, (SELECT COUNT(*) FROM public."DonThue") AS rentals, (SELECT COUNT(*) FROM public."ThanhToan" WHERE "TrangThai"='Đã thanh toán') AS payments`,
          )
        ).rows[0];
        for (const items of [[null], [false], [[]]]) {
          await request('/checkout/quote', C, 'POST', { items }, 400);
          await request(
            '/checkout/place-order',
            C,
            'POST',
            { ...valid, items },
            400,
          );
        }
        for (const delivery of [
          [],
          { ...valid.delivery, tenNguoiNhan: 42 },
          { ...valid.delivery, ghiChu: {} },
          { ...valid.delivery, diaChiChiTiet: 'x'.repeat(256) },
        ])
          await request(
            '/checkout/place-order',
            C,
            'POST',
            { ...valid, delivery },
            400,
          );
        for (const body of [
          [],
          { maGiaoDich: 42 },
          { ghiChu: {} },
          { xacNhanHoanTien: 'true' },
        ])
          await request('/payments/1/confirm', A, 'PATCH', body, 400);
        const after = (
          await sqlClient.query(
            `SELECT (SELECT COUNT(*) FROM public."DonHang") AS orders, (SELECT COUNT(*) FROM public."DonThue") AS rentals, (SELECT COUNT(*) FROM public."ThanhToan" WHERE "TrangThai"='Đã thanh toán') AS payments`,
          )
        ).rows[0];
        assert.deepEqual(after, before);
      },
    );

    await t.test(
      'mixed checkout, payments, order and rental status updates',
      async () => {
        const products = (await request('/plants')).data;
        const purchase = products.find((p) => p.LoaiSanPham === 'Bán');
        const rental = products.find((p) => p.TenSP === 'Cây Kim Tiền');
        const addresses = (await request('/addresses', C)).data;
        const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          end = new Date(Date.now() + 86400000 * 8).toISOString().slice(0, 10);
        const checkout = await request(
          '/checkout/place-order',
          C,
          'POST',
          {
            maDiaChi: addresses[0].MaDiaChi,
            delivery: {
              tenNguoiNhan: 'Test PostgreSQL',
              soDienThoai: '0901234567',
              tinhThanh: 'TP.HCM',
              diaChiChiTiet: 'Địa chỉ test',
            },
            paymentMethod: 'Chuyển khoản',
            items: [
              { maSP: purchase.MaSP, loaiGiaoDich: 'Mua', soLuong: 1 },
              {
                maSP: rental.MaSP,
                loaiGiaoDich: 'Thuê',
                soLuong: 1,
                ngayBatDauThue: date,
                ngayKetThucThue: end,
                goiThue: 'Cơ bản',
              },
            ],
          },
          201,
        );
        assert.ok(checkout.data.maDH);
        assert.equal(checkout.data.maDTs.length, 1);
        const payments = (await request('/payments', A)).data;
        for (const p of payments.filter(
          (p) =>
            p.MaDH === checkout.data.maDH || p.MaDT === checkout.data.maDTs[0],
        ))
          await request(`/payments/${p.MaTT}/confirm`, A, 'PATCH', {
            maGiaoDich: 'PG-TEST-' + p.MaTT,
            ghiChu: 'Kiểm thử đối soát',
          });
        for (const state of [
          'Đã xác nhận',
          'Đang chuẩn bị',
          'Đang giao',
          'Đã giao',
        ])
          await request(`/orders/${checkout.data.maDH}/status`, A, 'PATCH', {
            trangThai: state,
          });
        await request(`/rentals/${checkout.data.maDTs[0]}/assign`, A, 'PATCH', {
          maNV: staff.user.MaNV,
        });
        await request(`/rentals/${checkout.data.maDTs[0]}/status`, A, 'PATCH', {
          trangThai: 'Đã xác nhận',
        });
        await request('/checkout/my-orders', C);
        await request(
          '/addresses',
          C,
          'POST',
          {
            tenNguoiNhan: 'PG Address',
            soDienThoai: '0901234567',
            tinhThanh: 'TP.HCM',
            diaChiChiTiet: 'Địa chỉ phụ',
          },
          201,
        );
      },
    );
    await t.test('admin management validation and access control', async () => {
      await request('/staff/directory/inventory', S);
      await request('/staff/directory/customers', S);
      assert.deepEqual(
        await request('/staff/directory/customers', otherStaff.accessToken),
        [],
      );
      await request('/staff/directory/customers', C, 'GET', undefined, 403);
      for (const section of [
        'products',
        'categories',
        'warehouses',
        'inventory',
        'promotions',
        'services',
        'customers',
        'staff',
      ]) {
        const data = await request('/admin/manage/' + section, A);
        assert.ok(data.fields.length);
        assert.ok(Array.isArray(data.rows));
        assert.ok(!JSON.stringify(data).includes('MatKhau"'));
        await request('/admin/manage/' + section, S, 'GET', undefined, 403);
        await request('/admin/manage/' + section, C, 'GET', undefined, 403);
      }
      const category = await request(
        '/admin/manage/categories',
        A,
        'POST',
        { TenDM: 'Integration category', TrangThai: 1 },
        201,
      );
      await request(`/admin/manage/categories/${category.id}`, A, 'PATCH', {
        TenDM: 'Updated category',
        TrangThai: 0,
      });
      await request(
        '/admin/manage/products',
        A,
        'POST',
        { TenSP: 'Bad', MaDM: category.id, GiaTriCay: -1 },
        400,
      );
      await request(
        '/admin/manage/categories/1',
        A,
        'PATCH',
        { MaVaiTro: 1 },
        400,
      );
      await request(
        '/admin/manage/categories?page=-1',
        A,
        'GET',
        undefined,
        400,
      );
      assert.equal(
        (
          await request(
            '/admin/manage/categories?q=' +
              encodeURIComponent("';DROP TABLE x;--"),
            A,
          )
        ).count,
        0,
      );
      const account = await request(
        '/admin/manage/staff',
        A,
        'POST',
        {
          HoTen: 'Temporary staff',
          Email: 'temporary@example.test',
          TenDangNhap: 'temp_staff',
          MatKhauMoi: 'Temporary@1234',
          TrangThai: 1,
        },
        201,
      );
      const signed = await request(
        '/auth/login',
        null,
        'POST',
        { tenDangNhap: 'temp_staff', matKhau: 'Temporary@1234' },
        201,
      );
      await request(`/admin/manage/staff/${account.id}`, A, 'PATCH', {
        TrangThai: 0,
      });
      await request('/rentals', signed.accessToken, 'GET', undefined, 401);
      await request('/admin/manage/reports', A);
    });
    await t.test(
      'reservation, premium pricing and cancellation release',
      async () => {
        const products = (await request('/plants')).data,
          product = products.find((p) => p.LoaiSanPham === 'Bán');
        const address = (await request('/addresses', C)).data[0];
        const stock = Number(
          (await request('/stock/products/' + product.MaSP)).data
            .SoLuongKhaDung,
        );
        const body = {
          maDiaChi: address.MaDiaChi,
          delivery: {
            tenNguoiNhan: 'Stock test',
            soDienThoai: '0901234567',
            tinhThanh: 'TP.HCM',
            diaChiChiTiet: 'Test',
          },
          paymentMethod: 'Chuyển khoản',
          items: [{ maSP: product.MaSP, loaiGiaoDich: 'Mua', soLuong: 1 }],
        };
        const quote = await request(
          '/checkout/quote',
          C,
          'POST',
          { items: body.items },
          201,
        );
        await request(
          '/checkout/place-order',
          C,
          'POST',
          { ...body, quoteHash: 'stale' },
          409,
        );
        const order = await request(
          '/checkout/place-order',
          C,
          'POST',
          { ...body, quoteHash: quote.hash },
          201,
        );
        assert.equal(
          Number(
            (await request('/stock/products/' + product.MaSP)).data
              .SoLuongKhaDung,
          ),
          stock - 1,
        );
        const row = (await request('/admin/manage/inventory', A)).rows.find(
          (r) => r.MaSP === product.MaSP && r.SoLuongGiuCho > 0,
        );
        await request(
          '/admin/manage/inventory/' + row.MaTonKho,
          A,
          'PATCH',
          { SoLuongTon: 0, reason: 'Test blocked reduction' },
          400,
        );
        await request(`/orders/${order.data.maDH}/status`, A, 'PATCH', {
          trangThai: 'Đã hủy',
        });
        assert.equal(
          Number(
            (await request('/stock/products/' + product.MaSP)).data
              .SoLuongKhaDung,
          ),
          stock,
        );
        const pending = (await request('/payments', A)).data.find(
          (p) => p.MaDH === order.data.maDH,
        );
        assert.equal(pending.TrangThai, 'Thất bại');
        const rental = products.find((p) => p.TenSP === 'Cây Kim Tiền'),
          date = new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          end = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
        const premiumItems = [
          {
            maSP: rental.MaSP,
            loaiGiaoDich: 'Thuê',
            soLuong: 2,
            ngayBatDauThue: date,
            ngayKetThucThue: end,
            goiThue: 'Cao cấp',
          },
        ];
        const premium = await request(
          '/checkout/quote',
          C,
          'POST',
          { items: premiumItems },
          201,
        );
        assert.equal(premium.packages, 300000);
        assert.equal(
          premium.total,
          premium.rental + premium.deposit + premium.packages,
        );
        const placed = await request(
          '/checkout/place-order',
          C,
          'POST',
          { ...body, items: premiumItems, quoteHash: premium.hash },
          201,
        );
        const all = (await request('/payments', A)).data.filter((p) =>
          placed.data.maDTs.includes(p.MaDT),
        );
        assert.equal(
          all.reduce((sum, p) => sum + Number(p.SoTien), 0),
          premium.total,
        );
        for (const id of placed.data.maDTs)
          await request(`/rentals/${id}/status`, A, 'PATCH', {
            trangThai: 'Đã hủy',
          });
      },
    );
    await t.test(
      'simultaneous checkouts cannot oversell the last unit',
      async () => {
        const category = (await request('/admin/manage/categories', A)).rows[0];
        const product = await request(
          '/admin/manage/products',
          A,
          'POST',
          {
            TenSP: 'Concurrency plant',
            MaDM: category.MaDM,
            LoaiSanPham: 'Bán',
            GiaBan: 100000,
            GiaTriCay: 100000,
            TrangThai: 1,
          },
          201,
        );
        const kho = (await request('/admin/manage/warehouses', A)).rows[0];
        await request(
          '/admin/manage/inventory',
          A,
          'POST',
          {
            MaSP: product.id,
            MaKho: kho.MaKho,
            SoLuongTon: 1,
            reason: 'Initial stock',
          },
          201,
        );
        const body = {
          maDiaChi: (await request('/addresses', C)).data[0].MaDiaChi,
          delivery: {
            tenNguoiNhan: 'Concurrent test',
            soDienThoai: '0901234567',
            tinhThanh: 'TP.HCM',
            diaChiChiTiet: 'Test',
          },
          paymentMethod: 'Chuyển khoản',
          items: [{ maSP: product.id, loaiGiaoDich: 'Mua', soLuong: 1 }],
        };
        const results = await Promise.all(
          [1, 2].map(async () => {
            const r = await fetch(base + '/checkout/place-order', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + C,
              },
              body: JSON.stringify(body),
            });
            return { status: r.status, body: await r.json() };
          }),
        );
        assert.equal(results.filter((r) => r.status === 201).length, 1);
        assert.ok(
          results.every((r) => [201, 400, 409].includes(r.status)),
          JSON.stringify(results),
        );
        assert.equal(
          (await request('/stock/products/' + product.id)).data.SoLuongKhaDung,
          0,
        );
        assert.equal(
          Number(
            (
              await sqlClient.query(
                `SELECT COUNT(*)::int AS n FROM public."ChiTietDonHang" WHERE "MaSP"=$1`,
                [product.id],
              )
            ).rows[0].n,
          ),
          1,
        );
        const winner = results.find((r) => r.status === 201);
        await request(`/orders/${winner.body.data.maDH}/status`, A, 'PATCH', {
          trangThai: 'Đã hủy',
        });
        assert.equal(
          (await request('/stock/products/' + product.id)).data.SoLuongKhaDung,
          1,
        );
      },
    );
    await t.test(
      'rental inspection, customer consent, stock return and refund settlement',
      async () => {
        const product = (await request('/plants')).data.find(
            (p) => p.TenSP === 'Cây Kim Tiền',
          ),
          date = new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          end = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
        const address = (await request('/addresses', C)).data[0];
        const placed = await request(
          '/checkout/place-order',
          C,
          'POST',
          {
            maDiaChi: address.MaDiaChi,
            delivery: {
              tenNguoiNhan: 'Return test',
              soDienThoai: '0901234567',
              tinhThanh: 'TP.HCM',
              diaChiChiTiet: 'Test',
            },
            paymentMethod: 'Chuyển khoản',
            items: [
              {
                maSP: product.MaSP,
                loaiGiaoDich: 'Thuê',
                soLuong: 1,
                ngayBatDauThue: date,
                ngayKetThucThue: end,
                goiThue: 'Cơ bản',
              },
            ],
          },
          201,
        );
        const id = placed.data.maDTs[0];
        await request(`/rentals/${id}/assign`, A, 'PATCH', {
          maNV: staff.user.MaNV,
        });
        for (const payment of (await request('/payments', A)).data.filter(
          (p) => p.MaDT === id,
        ))
          await request(`/payments/${payment.MaTT}/confirm`, A, 'PATCH', {
            maGiaoDich: 'RETURN-' + payment.MaTT,
          });
        await request(`/rentals/${id}/status`, S, 'PATCH', {
          trangThai: 'Đã xác nhận',
        });
        await sqlClient.query(
          `UPDATE public."DonThue" SET "NgayBatDau"=CURRENT_DATE-7,"NgayKetThuc"=CURRENT_DATE WHERE "MaDT"=$1`,
          [id],
        );
        const before = (await request('/stock/products/' + product.MaSP)).data;
        await request(`/rentals/${id}/status`, S, 'PATCH', {
          trangThai: 'Đang thuê',
        });
        const during = (await request('/stock/products/' + product.MaSP)).data;
        assert.equal(during.SoLuongDangThue, before.SoLuongDangThue + 1);
        await sqlClient.query(
          `UPDATE public."DonThue" SET "NgayGiaoThucTe"=LOCALTIMESTAMP(0)-INTERVAL '7 days' WHERE "MaDT"=$1`,
          [id],
        );
        await request(`/rentals/${id}/status`, S, 'PATCH', {
          trangThai: 'Chờ trả cây',
        });
        await request(
          `/rentals/${id}/status`,
          S,
          'PATCH',
          { trangThai: 'Đã trả' },
          400,
        );
        const details = await request(`/rentals/${id}/settlement`, C),
          itemId = details.items[0].MaCTDT;
        const otherCustomer = await login('nhai5');
        await request(
          `/rentals/${id}/settlement`,
          otherCustomer.accessToken,
          'GET',
          undefined,
          403,
        );
        const inspection = {
          maCTDT: itemId,
          tinhTrang: 'Một cành gãy',
          nguyenNhan: 'Va chạm',
          trachNhiem: 'Lỗi khách hàng',
          tienBoiThuong: 10000,
        };
        await request(`/rentals/${id}/inspection`, S, 'PATCH', inspection);
        await request(
          `/rentals/${id}/items/${itemId}/compensation`,
          S,
          'PATCH',
          { agree: true },
          403,
        );
        await request(
          `/rentals/${id}/items/${itemId}/compensation`,
          C,
          'PATCH',
          { agree: false },
        );
        await request(
          `/rentals/${id}/status`,
          S,
          'PATCH',
          { trangThai: 'Đã trả' },
          400,
        );
        await request(`/rentals/${id}/inspection`, S, 'PATCH', inspection);
        await request(
          `/rentals/${id}/items/${itemId}/compensation`,
          C,
          'PATCH',
          { agree: true },
        );
        await request(`/rentals/${id}/status`, S, 'PATCH', {
          trangThai: 'Đã trả',
        });
        const after = (await request('/stock/products/' + product.MaSP)).data;
        assert.equal(after.SoLuongDangThue, before.SoLuongDangThue);
        assert.equal(after.SoLuongKhaDung, before.SoLuongKhaDung);
        await request(`/rentals/${id}/settle`, S, 'PATCH', {}, 403);
        await request(`/rentals/${id}/settle`, A, 'PATCH', {});
        await request(`/rentals/${id}/settle`, A, 'PATCH', {});
        const payments = (
          await request(`/rentals/${id}/settlement`, A)
        ).payments.filter((p) => p.LoaiThanhToan === 'Hoàn cọc');
        assert.equal(payments.length, 1);
        await request(
          `/payments/${payments[0].MaTT}/confirm`,
          A,
          'PATCH',
          { maGiaoDich: 'REFUND-' + id },
          400,
        );
        await request(`/payments/${payments[0].MaTT}/confirm`, A, 'PATCH', {
          maGiaoDich: 'REFUND-' + id,
          xacNhanHoanTien: true,
        });
        const settled = await request(`/rentals/${id}/settlement`, C);
        assert.equal(settled.order.TrangThaiQuyetToan, 'Đã quyết toán');
        assert.equal(Number(settled.balance.SoDuQuyetToan), 0);
      },
    );
    await require('./full-workflows.cjs')(t, {
      request,
      login,
      A,
      S,
      C,
      staff,
      customer,
      otherStaff,
      sqlClient,
      base,
      database: pool,
    });
    await t.test(
      'settlement function and schema re-import protection',
      async () => {
        await assert.rejects(
          sqlClient.query(`SELECT * FROM public."spQuyetToanThue"(999999)`),
          /Không tồn tại/,
        );
        await sqlClient.query(
          `UPDATE public."ChiTietDonThue" SET "MaCayThucTe"='PG-RETURN-1',"NgayKiemTra"=LOCALTIMESTAMP(0),"TrachNhiem"='Không có lỗi' WHERE "MaDT"=1`,
        );
        await sqlClient.query(
          `UPDATE public."DonThue" SET "NgayBatDau"=CURRENT_DATE-7,"NgayKetThuc"=CURRENT_DATE,"NgayGiaoThucTe"=LOCALTIMESTAMP(0)-INTERVAL '7 days',"NgayTraThucTe"=LOCALTIMESTAMP(0),"TrangThai"='Đã trả' WHERE "MaDT"=1`,
        );
        await sqlClient.query(
          `INSERT INTO public."ThanhToan"("MaDT","LoaiThanhToan","SoTien","PhuongThuc","TrangThai") SELECT 1,'Đặt cọc',"TienCocDuKien",'Chuyển khoản','Đã thanh toán' FROM public."DonThue" WHERE "MaDT"=1`,
        );
        await sqlClient.query(
          `INSERT INTO public."ThanhToan"("MaDT","LoaiThanhToan","SoTien","PhuongThuc","TrangThai") SELECT 1,'Tiền thuê',"TienThueThucTe",'Chuyển khoản','Đã thanh toán' FROM public."vwQuyetToanThue" WHERE "MaDT"=1`,
        );
        const settled = await sqlClient.query(
          `SELECT * FROM public."spQuyetToanThue"(1)`,
        );
        assert.ok(Number(settled.rows[0].SoTienHoanKhach) > 0);
        assert.equal(settled.rows[0].TrangThaiQuyetToan, 'Chờ thanh toán');
        await assert.rejects(
          sqlClient.query(
            fs.readFileSync(
              path.join(__dirname, '../../QuanLyCayCanh.postgresql.sql'),
              'utf8',
            ),
          ),
          (error) => error.code === '42P07',
        );
        await sqlClient.query('ROLLBACK');
        assert.equal(
          (
            await sqlClient.query(
              `SELECT count(*)::int AS n FROM public."VaiTro"`,
            )
          ).rows[0].n,
          4,
        );
      },
    );
  } finally {
    if (app) await app.close();
    if (pool) await pool.close();
    if (sqlClient) await sqlClient.end();
    process.chdir(originalCwd);
    runtime.stop();
  }
});
