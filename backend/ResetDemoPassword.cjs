const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const config = require('./scripts/pg-config.cjs');
(async () => {
  const username = process.argv[2];
  if (!username) {
    console.error('Cách dùng: npm run db:reset-demo-password -- nhai1');
    process.exitCode = 1;
    return;
  }
  const client = new Client(config());
  try {
    await client.connect();
    const hash = await bcrypt.hash('Demo@123456', 12);
    const result = await client.query(
      `UPDATE public."NguoiDung" SET "MatKhau"=$1 WHERE lower("TenDangNhap")=lower($2) AND "Email" LIKE '%@quanlycaycanh.test' RETURNING "TenDangNhap"`,
      [hash, username],
    );
    if (result.rowCount !== 1)
      throw new Error(
        'Không tìm thấy tài khoản DEMO. Không thay đổi tài khoản thật.',
      );
    console.log('Đã đặt mật khẩu DEMO cho', result.rows[0].TenDangNhap);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
