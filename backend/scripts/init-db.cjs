const fs = require('node:fs'),
  path = require('node:path'),
  { Client } = require('pg');
const config = require('./pg-config.cjs');
(async () => {
  const client = new Client(config());
  try {
    await client.connect();
    const file = process.argv.includes('--demo')
      ? 'QuanLyCayCanh.postgresql.demo.sql'
      : 'QuanLyCayCanh.postgresql.sql';
    await client.query(
      fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'),
    );
    console.log(`Đã chạy ${file}.`);
  } catch (error) {
    console.error('Không thể khởi tạo PostgreSQL:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
