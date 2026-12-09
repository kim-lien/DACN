const path = require('node:path');
require('dotenv').config({
  path: path.join(__dirname, '../.env'),
  quiet: true,
});
module.exports = function config() {
  const port = Number(process.env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('DB_PORT không hợp lệ');
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port,
    database: process.env.DB_NAME || 'quanlycaycanh',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    options: '-c timezone=Asia/Ho_Chi_Minh',
    connectionTimeoutMillis: 10000,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  };
};
