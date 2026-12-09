const fs = require('node:fs'),
  path = require('node:path'),
  { randomBytes } = require('node:crypto');
const env = path.join(__dirname, '../.env');
if (fs.existsSync(env)) {
  console.log('.env đã có, giữ nguyên cấu hình.');
} else {
  const content = fs
    .readFileSync(path.join(__dirname, '../.env.example'), 'utf8')
    .replace('GENERATE_WITH_NPM_RUN_SETUP', randomBytes(32).toString('hex'));
  fs.writeFileSync(env, content, { flag: 'wx', mode: 0o600 });
  console.log(
    'Đã tạo .env và JWT_SECRET. Điền DB_PASSWORD của PostgreSQL trước khi chạy backend.',
  );
}
