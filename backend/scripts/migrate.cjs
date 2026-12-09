const fs = require('node:fs');
const path = require('node:path');
const sql = require('../dist/config/Postgres');
const { reconcileExistingStock } = require('../dist/services/Inventory');
const { synchronizeAllAssets } = require('../dist/services/AssetInventory');
async function main() {
  const pool = new sql.ConnectionPool(require('./pg-config.cjs')());
  const tx = new sql.Transaction(pool);
  try {
    await pool.connect();
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    for (const file of fs
      .readdirSync(path.join(__dirname, '../migrations'))
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      if (
        file.startsWith('001-') &&
        (
          await tx.client.query(
            `SELECT to_regclass('public."PhanBoTonKho"') IS NOT NULL AND EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='TonKho' AND column_name='SoLuongGiuCho') AS ready`,
          )
        ).rows[0].ready
      )
        continue;
      const ddl = fs
        .readFileSync(path.join(__dirname, '../migrations', file), 'utf8')
        .replace(/^BEGIN;/, '')
        .replace(/COMMIT;\s*$/, '');
      await tx.client.query(ddl);
    }
    const result = await reconcileExistingStock(tx);
    await synchronizeAllAssets(tx.client);
    await tx.commit();
    console.log('Business migration applied.', result);
  } catch (error) {
    await tx.rollback();
    throw error;
  } finally {
    await pool.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
