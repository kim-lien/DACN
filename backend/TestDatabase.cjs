const { Client } = require('pg');
const config = require('./scripts/pg-config.cjs');
(async () => {
  const client = new Client(config());
  try {
    await client.connect();
    const result = await client.query(
      `SELECT current_database() AS "DatabaseName", (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') AS "TableCount"`,
    );
    console.log('Kết nối PostgreSQL thành công:', result.rows[0]);
  } catch (error) {
    console.error('Kết nối thất bại:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
