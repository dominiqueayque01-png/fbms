import * as fs from 'fs';
import * as path from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { DATABASE_ENTITIES } from './entities';
import { Phase1Foundation1734480000000 } from './migrations/1734480000000-Phase1Foundation';
import { Phase2MenuProductsSales1734483600000 } from './migrations/1734483600000-Phase2MenuProductsSales';
import { Phase3PurchasesInventory1734487200000 } from './migrations/1734487200000-Phase3PurchasesInventory';
import { Phase4ProductionInternal1734490800000 } from './migrations/1734490800000-Phase4ProductionInternal';
import { Phase5FinanceSharedCash1734494400000 } from './migrations/1734494400000-Phase5FinanceSharedCash';
import { MenuDailyAvailability1734498000000 } from './migrations/1734498000000-MenuDailyAvailability';
import { MenuEverydayFlag1734501600000 } from './migrations/1734501600000-MenuEverydayFlag';
import { GroceryListItems1734505200000 } from './migrations/1734505200000-GroceryListItems';
import { GroceryAlwaysFlag1734508800000 } from './migrations/1734508800000-GroceryAlwaysFlag';
import { GroceryListHistory1734512400000 } from './migrations/1734512400000-GroceryListHistory';
import { MenuItemImage1734516000000 } from './migrations/1734516000000-MenuItemImage';

function loadLocalEnvIfPresent(): void {
  const envPath = path.resolve(__dirname, '../../.env');
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadLocalEnvIfPresent();

export const DATABASE_MIGRATIONS = [
  Phase1Foundation1734480000000,
  Phase2MenuProductsSales1734483600000,
  Phase3PurchasesInventory1734487200000,
  Phase4ProductionInternal1734490800000,
  Phase5FinanceSharedCash1734494400000,
  MenuDailyAvailability1734498000000,
  MenuEverydayFlag1734501600000,
  GroceryListItems1734505200000,
  GroceryAlwaysFlag1734508800000,
  GroceryListHistory1734512400000,
  MenuItemImage1734516000000,
];

export function buildDataSourceOptions(env: NodeJS.ProcessEnv = process.env): DataSourceOptions {
  const useSsl = String(env.DB_SSL || 'false').toLowerCase() === 'true';
  const rejectUnauthorized =
    String(env.DB_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';

  const base: DataSourceOptions = {
    type: 'postgres',
    synchronize: false,
    migrationsRun: false,
    entities: DATABASE_ENTITIES,
    migrations: DATABASE_MIGRATIONS,
    ssl: useSsl ? { rejectUnauthorized } : false,
  };

  if (env.DATABASE_URL) {
    return {
      ...base,
      url: env.DATABASE_URL,
    };
  }

  return {
    ...base,
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 5432),
    username: env.DB_USERNAME || 'fbms_dev',
    password: env.DB_PASSWORD || 'fbms_dev_local_only',
    database: env.DB_NAME || 'fbms_dev',
  };
}

export const AppDataSource = new DataSource(buildDataSourceOptions());
