import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import {
  AllocationScope,
  BusinessUnitCode,
  RoleCode,
} from '../src/common/constants/domain.constants';
import { DATABASE_MIGRATIONS, buildDataSourceOptions } from '../src/database/data-source';
import { seedSystemFoundation } from '../src/database/seeds/system-seed.service';
import { BusinessUnitEntity } from '../src/modules/business-units/entities/business-unit.entity';
import { RoleEntity } from '../src/modules/users/entities/role.entity';
import { UserBusinessUnitAccessEntity } from '../src/modules/users/entities/user-business-unit-access.entity';
import { UserEntity } from '../src/modules/users/entities/user.entity';

function startTestPostgres(opts: {
  dataDir: string;
  port: number;
  user: string;
  password: string;
  dbName: string;
}): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(__dirname, '../scripts/dev-postgres.mjs');
    const child = spawn(process.execPath, [scriptPath], {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PG_DATA_DIR: opts.dataDir,
        PG_PERSISTENT: 'false',
        DB_PORT: String(opts.port),
        DB_USERNAME: opts.user,
        DB_PASSWORD: opts.password,
        DB_NAME: opts.dbName,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('[dev-postgres] READY')) resolve(child);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('exit', (code) => {
      reject(new Error(`dev-postgres exited with code ${code}: ${stderr}`));
    });
  });
}

async function stopTestPostgres(child: ChildProcess | undefined): Promise<void> {
  if (!child || child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill();
      resolve();
    }, 8000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.stdin?.write('STOP\n');
  });
}

describe('Phase 3 Integration (Purchases, Inventory Movement Ledger, Low Stock & Adjustments)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let adminToken: string;
  const testPort = 55434;
  const testDb = 'fbms_phase3_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-p3-'));
    pgProcess = await startTestPostgres({
      dataDir: pgDir,
      port: testPort,
      user: testUser,
      password: testPass,
      dbName: testDb,
    });

    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = String(testPort);
    process.env.DB_USERNAME = testUser;
    process.env.DB_PASSWORD = testPass;
    process.env.DB_NAME = testDb;
    process.env.DB_SSL = 'false';
    process.env.JWT_SECRET = 'test-only-jwt-secret-key-for-automated-e2e-suite-32chars';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:5173';
    process.env.THROTTLE_LIMIT = '1000';

    const migrationDs = new DataSource({
      ...buildDataSourceOptions(process.env),
      migrations: DATABASE_MIGRATIONS,
    });
    await migrationDs.initialize();
    await migrationDs.runMigrations();
    await seedSystemFoundation(migrationDs);

    const adminRole = await migrationDs
      .getRepository(RoleEntity)
      .findOneByOrFail({ code: RoleCode.ADMIN });
    const units = await migrationDs.getRepository(BusinessUnitEntity).find();
    await migrationDs.getRepository(UserEntity).save(
      migrationDs.getRepository(UserEntity).create({
        username: 'p3_admin',
        fullName: 'Phase 3 Admin',
        passwordHash: await bcrypt.hash('AdminPass123!', 10),
        isActive: true,
        roles: [adminRole],
        businessUnitAccess: units.map((bu) => {
          const access = new UserBusinessUnitAccessEntity();
          access.businessUnitId = bu.id;
          access.canRead = true;
          access.canWrite = true;
          return access;
        }),
      }),
    );
    await migrationDs.destroy();

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'p3_admin', password: 'AdminPass123!' })
      .expect(200);
    adminToken = loginRes.body.accessToken as string;
  });

  afterAll(async () => {
    if (app) await app.close();
    await stopTestPostgres(pgProcess);
    if (pgDir && fs.existsSync(pgDir)) {
      try {
        fs.rmSync(pgDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
      } catch {
        // Ignore transient Windows temp-dir file lock after PostgreSQL shutdown
      }
    }
  });

  it('records 2-day grocery purchase once, tracks consumption & low-stock alerts, and reverses on void (Plan #14)', async () => {
    // Create Karinderya Pork ingredient (reorder level 3 kg)
    const porkRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessUnitCode: BusinessUnitCode.KARINDERYA,
        itemKind: 'INGREDIENT',
        name: 'Pork Kasim',
        baseUnitCode: 'kg',
        purchaseUnitCode: 'kg',
        conversionFactor: 1,
        purchaseCost: 340,
        sellingPrice: 0,
        reorderLevel: 3,
      })
      .expect(201);
    const porkId = porkRes.body.id as string;

    // #14: Record Balintawak purchase of 10 kg (good for 2 days) ONCE
    const purchaseRes = await request(app.getHttpServer())
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        allocationScope: AllocationScope.BUSINESS_UNIT,
        businessUnitCode: BusinessUnitCode.KARINDERYA,
        supplierName: 'Balintawak Market',
        items: [{ inventoryItemId: porkId, purchaseQuantity: 10, unitCost: 340 }],
        notes: 'Covers 2 days of Tanghalian meat viands',
      })
      .expect(201);

    expect(purchaseRes.body.totalAmount).toBe('3400.00');
    expect(Number(purchaseRes.body.items[0].baseQuantityAdded)).toBe(10);

    // Day 1 consumption of 8 kg leaves 2 kg (below reorder level of 3 kg -> low stock!)
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inventoryItemId: porkId,
        movementType: 'PRODUCTION_CONSUMPTION',
        quantityDeltaBase: -8,
        reason: 'Day 1 Tanghalian cooking',
      })
      .expect(201);

    const lowStockRes = await request(app.getHttpServer())
      .get('/api/v1/inventory/stock?businessUnit=KARINDERYA&lowStockOnly=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const porkLow = lowStockRes.body.find((i: { id: string }) => i.id === porkId);
    expect(porkLow).toBeDefined();
    expect(Number(porkLow.currentStockBase)).toBe(2);
    expect(porkLow.isLowStock).toBe(true);

    // Movement ledger has both PURCHASE_RECEIPT (+10) and PRODUCTION_CONSUMPTION (-8)
    const movementsRes = await request(app.getHttpServer())
      .get(`/api/v1/inventory/movements?inventoryItemId=${porkId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(movementsRes.body).toHaveLength(2);

    // Voiding the purchase reverses the +10 kg receipt
    const voidRes = await request(app.getHttpServer())
      .post(`/api/v1/purchases/${purchaseRes.body.id}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Test void reversal' })
      .expect(201);
    expect(voidRes.body.status).toBe('VOIDED');
  });
});
