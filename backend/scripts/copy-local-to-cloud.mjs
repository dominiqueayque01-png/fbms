/**
 * Copies your local catalog (user accounts, Karinderya menus, Sari-Sari products,
 * and Balintawak grocery items) from your local PostgreSQL database into your
 * cloud Neon PostgreSQL database.
 *
 * Usage (from backend/):
 *   $env:CLOUD_DATABASE_URL="postgresql://..." ; node scripts/copy-local-to-cloud.mjs
 */
import pg from 'pg';

const { Client } = pg;

const cloudUrl = process.env.CLOUD_DATABASE_URL;
if (!cloudUrl) {
  console.error('Error: Please set CLOUD_DATABASE_URL to your Neon PostgreSQL connection string.');
  process.exit(1);
}

const localClient = new Client({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME || 'fbms_dev',
  password: process.env.DB_PASSWORD || 'fbms_dev_local_only',
  database: process.env.DB_NAME || 'fbms_dev',
});

const cloudClient = new Client({
  connectionString: cloudUrl,
  ssl: { rejectUnauthorized: true },
});

async function buildIdMapByCode(tableName) {
  const localRows = (await localClient.query(`SELECT id, code FROM "${tableName}"`)).rows;
  const cloudRows = (await cloudClient.query(`SELECT id, code FROM "${tableName}"`)).rows;
  const map = new Map();
  for (const lr of localRows) {
    const cr = cloudRows.find((x) => x.code === lr.code);
    if (cr) map.set(lr.id, cr.id);
  }
  return map;
}

/**
 * Dynamically copies all columns of a table, remapping any foreign-key UUID columns
 * listed in `fkMaps` (e.g., { business_unit_id: buIdMap }).
 */
async function copyTable(tableName, { fkMaps = {}, conflictAction = 'ON CONFLICT DO NOTHING' } = {}) {
  const { rows, fields } = await localClient.query(`SELECT * FROM "${tableName}"`);
  if (rows.length === 0) {
    console.log(`- ${tableName}: 0 rows (skipped)`);
    return;
  }

  const cols = fields.map((f) => f.name);
  const colList = cols.map((c) => `"${c}"`).join(', ');
  const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');

  for (const row of rows) {
    const values = cols.map((col) => {
      const val = row[col];
      const map = fkMaps[col];
      if (map && val != null && map.has(val)) {
        return map.get(val);
      }
      return val;
    });

    await cloudClient.query(
      `INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders}) ${conflictAction}`,
      values,
    );
  }

  console.log(`- ${tableName}: copied ${rows.length} row(s)`);
}

async function main() {
  await localClient.connect();
  await cloudClient.connect();
  console.log('Connected to local PostgreSQL and cloud Neon PostgreSQL.');

  try {
    await cloudClient.query('BEGIN');

    const buIdMap = await buildIdMapByCode('business_units');
    const roleIdMap = await buildIdMapByCode('roles');
    const unitIdMap = await buildIdMapByCode('units_of_measure');

    // 1. Copy users, roles, business unit access, and staff assignments
    await copyTable('users', { conflictAction: 'ON CONFLICT ("id") DO NOTHING' });
    await copyTable('user_roles', {
      fkMaps: { role_id: roleIdMap },
      conflictAction: 'ON CONFLICT DO NOTHING',
    });
    await copyTable('user_business_unit_access', {
      fkMaps: { business_unit_id: buIdMap },
      conflictAction: 'ON CONFLICT DO NOTHING',
    });
    await copyTable('staff_assignments', {
      fkMaps: { business_unit_id: buIdMap },
      conflictAction: 'ON CONFLICT ("id") DO NOTHING',
    });

    // 2. Replace default seeded menu/product catalog with your exact local catalog
    await cloudClient.query('DELETE FROM "menu_serving_price_history"');
    await cloudClient.query('DELETE FROM "menu_item_servings"');
    await cloudClient.query('DELETE FROM "menu_items"');
    await cloudClient.query('DELETE FROM "menu_categories"');
    await cloudClient.query('DELETE FROM "inventory_items"');
    await cloudClient.query('DELETE FROM "grocery_list_items"');

    await copyTable('menu_categories', {
      fkMaps: { business_unit_id: buIdMap },
      conflictAction: '',
    });
    await copyTable('menu_items', {
      fkMaps: { business_unit_id: buIdMap },
      conflictAction: '',
    });
    await copyTable('menu_item_servings', { conflictAction: '' });
    await copyTable('menu_serving_price_history', { conflictAction: '' });
    await copyTable('inventory_items', {
      fkMaps: {
        business_unit_id: buIdMap,
        base_unit_id: unitIdMap,
        purchase_unit_id: unitIdMap,
      },
      conflictAction: '',
    });
    await copyTable('grocery_list_items', { conflictAction: '' });

    await cloudClient.query('COMMIT');
    console.log(
      '\nSUCCESS: Your local accounts, Karinderya menus, Sari-Sari products, and Balintawak staples are now in Neon!',
    );
  } catch (err) {
    await cloudClient.query('ROLLBACK');
    console.error('Copy failed, rolled back cloud transaction:', err);
    process.exit(1);
  } finally {
    await localClient.end();
    await cloudClient.end();
  }
}

void main();
