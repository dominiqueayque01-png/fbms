/**
 * Copies your local catalog (Karinderya menus, Sari-Sari products, Balintawak grocery items,
 * and user accounts) from your local PostgreSQL database into your cloud Neon PostgreSQL database.
 *
 * Usage (from backend/):
 *   $env:CLOUD_DATABASE_URL="postgresql://..." ; node scripts/copy-local-to-cloud.mjs
 *
 * Prerequisites:
 *   1. Local PostgreSQL is running (npm run db:local:start)
 *   2. Cloud database already has migrations + system seed applied (happens automatically when Render starts)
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

async function copyTableDirect(tableName, conflictTarget) {
  const { rows, fields } = await localClient.query(`SELECT * FROM "${tableName}"`);
  if (rows.length === 0) {
    console.log(`- ${tableName}: 0 rows (skipped)`);
    return;
  }

  const cols = fields.map((f) => f.name);
  const colList = cols.map((c) => `"${c}"`).join(', ');
  const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
  const updateSet = cols
    .filter((c) => c !== 'id')
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
    .join(', ');

  const conflictClause = conflictTarget
    ? `ON CONFLICT (${conflictTarget}) DO ${updateSet ? `UPDATE SET ${updateSet}` : 'NOTHING'}`
    : 'ON CONFLICT DO NOTHING';

  for (const row of rows) {
    const values = cols.map((c) => row[c]);
    await cloudClient.query(
      `INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders}) ${conflictClause}`,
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

    // 1. Copy users
    await copyTableDirect('users', '"id"');

    // 2. Copy user_roles with remapped role_id
    const userRoles = (await localClient.query('SELECT * FROM "user_roles"')).rows;
    for (const r of userRoles) {
      const mappedRoleId = roleIdMap.get(r.role_id) ?? r.role_id;
      await cloudClient.query(
        `INSERT INTO "user_roles" ("user_id","role_id") VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [r.user_id, mappedRoleId],
      );
    }
    console.log(`- user_roles: copied ${userRoles.length} row(s)`);

    // 3. Copy user_business_unit_access with remapped business_unit_id
    const accesses = (await localClient.query('SELECT * FROM "user_business_unit_access"')).rows;
    for (const a of accesses) {
      const mappedBuId = buIdMap.get(a.business_unit_id) ?? a.business_unit_id;
      await cloudClient.query(
        `INSERT INTO "user_business_unit_access" ("id","user_id","business_unit_id","can_read","can_write","created_at")
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
        [a.id, a.user_id, mappedBuId, a.can_read, a.can_write, a.created_at],
      );
    }
    console.log(`- user_business_unit_access: copied ${accesses.length} row(s)`);

    // 4. Copy staff_assignments with remapped business_unit_id
    const staff = (await localClient.query('SELECT * FROM "staff_assignments"')).rows;
    for (const s of staff) {
      const mappedBuId = s.business_unit_id
        ? (buIdMap.get(s.business_unit_id) ?? s.business_unit_id)
        : null;
      await cloudClient.query(
        `INSERT INTO "staff_assignments" ("id","user_id","display_name","business_unit_id","assignment_role","is_active","created_at","updated_at")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT ("id") DO NOTHING`,
        [
          s.id,
          s.user_id,
          s.display_name,
          mappedBuId,
          s.assignment_role,
          s.is_active,
          s.created_at,
          s.updated_at,
        ],
      );
    }
    console.log(`- staff_assignments: copied ${staff.length} row(s)`);

    // 5. Replace default seeded menu/product catalog with your exact local catalog
    await cloudClient.query('DELETE FROM "menu_serving_price_history"');
    await cloudClient.query('DELETE FROM "menu_item_servings"');
    await cloudClient.query('DELETE FROM "menu_items"');
    await cloudClient.query('DELETE FROM "menu_categories"');
    await cloudClient.query('DELETE FROM "inventory_items"');
    await cloudClient.query('DELETE FROM "grocery_list_items"');

    const cats = (await localClient.query('SELECT * FROM "menu_categories"')).rows;
    for (const row of cats) {
      await cloudClient.query(
        `INSERT INTO "menu_categories" ("id","business_unit_id","name","sort_order","is_active","created_at","updated_at")
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          row.id,
          buIdMap.get(row.business_unit_id) ?? row.business_unit_id,
          row.name,
          row.sort_order,
          row.is_active,
          row.created_at,
          row.updated_at,
        ],
      );
    }
    console.log(`- menu_categories: copied ${cats.length} row(s)`);

    const menuItems = (await localClient.query('SELECT * FROM "menu_items"')).rows;
    for (const row of menuItems) {
      await cloudClient.query(
        `INSERT INTO "menu_items" ("id","business_unit_id","category_id","name","availability_period","is_active","available_for_date","is_everyday_item","created_at","updated_at")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          row.id,
          buIdMap.get(row.business_unit_id) ?? row.business_unit_id,
          row.category_id,
          row.name,
          row.availability_period,
          row.is_active,
          row.available_for_date,
          row.is_everyday_item,
          row.created_at,
          row.updated_at,
        ],
      );
    }
    console.log(`- menu_items: copied ${menuItems.length} row(s)`);

    await copyTableDirect('menu_item_servings', '"id"');
    await copyTableDirect('menu_serving_price_history', '"id"');

    const invItems = (await localClient.query('SELECT * FROM "inventory_items"')).rows;
    for (const row of invItems) {
      await cloudClient.query(
        `INSERT INTO "inventory_items" ("id","business_unit_id","name","item_type","category","base_unit_id","purchase_unit_id","conversion_factor","purchase_cost_per_purchase_unit","selling_price","reorder_level","is_active","created_at","updated_at")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          row.id,
          buIdMap.get(row.business_unit_id) ?? row.business_unit_id,
          row.name,
          row.item_type,
          row.category,
          unitIdMap.get(row.base_unit_id) ?? row.base_unit_id,
          unitIdMap.get(row.purchase_unit_id) ?? row.purchase_unit_id,
          row.conversion_factor,
          row.purchase_cost_per_purchase_unit,
          row.selling_price,
          row.reorder_level,
          row.is_active,
          row.created_at,
          row.updated_at,
        ],
      );
    }
    console.log(`- inventory_items: copied ${invItems.length} row(s)`);

    await copyTableDirect('grocery_list_items', '"id"');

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
