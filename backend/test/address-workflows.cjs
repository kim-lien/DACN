const assert = require('node:assert/strict');
module.exports = async function addresses(t, { request, login, C, base }) {
  const valid = {
    tenNguoiNhan: 'Address audit',
    soDienThoai: '0901234567',
    tinhThanh: 'TP.HCM',
    diaChiChiTiet: 'Địa chỉ kiểm thử',
    macDinh: false,
    kinhDo: 106.7,
    viDo: 10.77,
  };
  await t.test(
    'malformed address inputs fail validation without creating records',
    async () => {
      const before = (await request('/addresses', C)).data.length;
      for (const body of [
        null,
        [],
        { ...valid, tenNguoiNhan: 42 },
        { ...valid, tenNguoiNhan: 'x'.repeat(101) },
        { ...valid, diaChiChiTiet: 'x'.repeat(256) },
        { ...valid, quanHuyen: 42 },
        { ...valid, macDinh: 'false' },
      ])
        await request('/addresses', C, 'POST', body, 400);
      assert.equal((await request('/addresses', C)).data.length, before);
    },
  );
  await t.test(
    'deleting default addresses promotes another address and concurrent saves preserve one default',
    async () => {
      await request(
        '/auth/register',
        null,
        'POST',
        {
          tenDangNhap: 'address_audit',
          hoTen: 'Address audit',
          email: 'address-audit@example.test',
          matKhau: 'Demo@123456',
        },
        201,
      );
      const owner = await login('address_audit'),
        token = owner.accessToken;
      const first = await request('/addresses', token, 'POST', valid, 201),
        second = await request('/addresses', token, 'POST', valid, 201),
        third = await request(
          '/addresses',
          token,
          'POST',
          { ...valid, macDinh: true },
          201,
        );
      await request(
        '/addresses/' + third.maDiaChi,
        C,
        'DELETE',
        undefined,
        400,
      );
      await request('/addresses/' + third.maDiaChi, token, 'DELETE');
      let list = (await request('/addresses', token)).data;
      assert.equal(list.filter((a) => a.MacDinh).length, 1);
      assert.equal(list.find((a) => a.MacDinh).MaDiaChi, second.maDiaChi);
      await request('/addresses/' + second.maDiaChi, token, 'DELETE');
      list = (await request('/addresses', token)).data;
      assert.equal(list.find((a) => a.MacDinh).MaDiaChi, first.maDiaChi);
      await request('/addresses/' + first.maDiaChi, token, 'DELETE');
      assert.equal((await request('/addresses', token)).data.length, 0);
      await request('/addresses', token, 'POST', valid, 201);
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(base + '/addresses', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
            },
            body: JSON.stringify({ ...valid, macDinh: true }),
          }),
        ),
      );
      assert.ok(responses.some((r) => r.status === 201));
      assert.ok(
        responses.every((r) => [201, 409].includes(r.status)),
        responses.map((r) => r.status).join(','),
      );
      list = (await request('/addresses', token)).data;
      assert.equal(list.filter((a) => a.MacDinh).length, 1);
    },
  );
};
