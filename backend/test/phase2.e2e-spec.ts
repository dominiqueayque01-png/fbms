import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { BusinessUnitCode, RoleCode } from '../src/common/constants/domain.constants';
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
      if (chunk.toString().includes('[dev-postgres] READY')) {
        resolve(child);
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('exit', (code) => {
      reject(new Error(`dev-postgres exited prematurely with code ${code}: ${stderr}`));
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

describe('Phase 2 Integration (Menu, Products, Tingi-Tingi, Sales, Partial Payments & Summaries)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let adminToken: string;
  const testPort = 55433;
  const testDb = 'fbms_phase2_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-p2-'));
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
        username: 'p2_admin',
        fullName: 'Phase 2 Admin',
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
      .send({ username: 'p2_admin', password: 'AdminPass123!' })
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

  it('enforces confirmed Karinderya menu prices (Plan #1–#5)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/menu/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const items = res.body as Array<{
      name: string;
      servings: Array<{ id: string; servingName: string; currentPrice: string }>;
    }>;

    // #1 & #2: Breakfast regular ₱25, half ₱15 (not 50%)
    const pancit = items.find((i) => i.name === 'Pancit bihon')!;
    expect(pancit.servings.find((s) => s.servingName.includes('Regular'))?.currentPrice).toBe(
      '25.00',
    );
    expect(pancit.servings.find((s) => s.servingName.includes('Half'))?.currentPrice).toBe('15.00');

    // #3: Gulay regular ₱50, half ₱30
    const gulay = items.find((i) => i.name === 'Gulay')!;
    expect(gulay.servings.find((s) => s.servingName.includes('Regular'))?.currentPrice).toBe(
      '50.00',
    );
    expect(gulay.servings.find((s) => s.servingName.includes('Half'))?.currentPrice).toBe('30.00');

    // #4: Meat viands ₱70 and NO half serving
    for (const meatName of ['Pork viand', 'Chicken viand', 'Beef viand']) {
      const meat = items.find((i) => i.name === meatName)!;
      expect(meat.servings).toHaveLength(1);
      expect(meat.servings[0].currentPrice).toBe('70.00');
    }

    // #5: Palamig 8 oz ₱5, 16 oz ₱10
    const palamig = items.find((i) => i.name === 'Palamig')!;
    expect(palamig.servings.find((s) => s.servingName.includes('8 oz'))?.currentPrice).toBe('5.00');
    expect(palamig.servings.find((s) => s.servingName.includes('16 oz'))?.currentPrice).toBe(
      '10.00',
    );
  });

  it('handles tingi-tingi conversion, stock deduction, partial payments, summaries, and separate reports (Plan #8–#13, #17, #18, #24)', async () => {
    const bizDate = '2026-12-18';

    // #8: Create Shampoo Sachet (1 box = 24 sachets) and restock 1 box -> 24 sachets
    const createdProduct = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessUnitCode: BusinessUnitCode.SARI_SARI_STORE,
        name: 'Shampoo Sachet',
        purchaseUnitCode: 'box',
        baseUnitCode: 'sachet',
        conversionFactor: 24,
        purchaseCost: 120,
        sellingPrice: 7,
        reorderLevel: 10,
      })
      .expect(201);
    const shampooId = createdProduct.body.id as string;

    const restockRes = await request(app.getHttpServer())
      .post(`/api/v1/products/${shampooId}/restock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ purchaseQuantity: 1, notes: '1 box = 24 sachets' })
      .expect(201);
    expect(Number(restockRes.body.addedBaseUnits)).toBe(24);
    expect(Number(restockRes.body.item.currentStockBase)).toBe(24);

    // #9, #10, #13: Sell 8 sachets (8 * ₱7 = ₱56), pay ₱30 -> ₱26 outstanding, 16 sachets left
    const sariSale = await request(app.getHttpServer())
      .post('/api/v1/sales/sari-sari')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: bizDate,
        items: [{ inventoryItemId: shampooId, quantity: 8 }],
        amountReceived: 30,
        customerReference: 'Aling Nena',
      })
      .expect(201);

    expect(sariSale.body.totalAmount).toBe('56.00');
    expect(sariSale.body.totalPaid).toBe('30.00');
    expect(sariSale.body.outstandingBalance).toBe('26.00');
    expect(sariSale.body.paymentStatus).toBe('PARTIALLY_PAID');

    const productsAfterSale = await request(app.getHttpServer())
      .get('/api/v1/products?businessUnit=SARI_SARI_STORE')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const shampooAfterSale = productsAfterSale.body.find((p: { id: string }) => p.id === shampooId);
    expect(Number(shampooAfterSale.currentStockBase)).toBe(16);

    // #11: Additional payment of ₱26 settles balance to ₱0.00 (PAID)
    const afterSecondPay = await request(app.getHttpServer())
      .post(`/api/v1/sales/${sariSale.body.id}/payments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 26 })
      .expect(201);
    expect(afterSecondPay.body.totalPaid).toBe('56.00');
    expect(afterSecondPay.body.outstandingBalance).toBe('0.00');
    expect(afterSecondPay.body.paymentStatus).toBe('PAID');

    // #12: Daily sales summary blocks SUMMARY_ONLY_DAY when itemized sales exist;
    // ADDITIONAL_UNITEMIZED succeeds and does NOT deduct product-level stock
    await request(app.getHttpServer())
      .post('/api/v1/sales/sari-sari/daily-summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: bizDate,
        reconciliationMode: 'SUMMARY_ONLY_DAY',
        totalSalesAmount: 200,
        totalCollectionsAmount: 200,
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/sales/sari-sari/daily-summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: bizDate,
        reconciliationMode: 'ADDITIONAL_UNITEMIZED',
        totalSalesAmount: 200,
        totalCollectionsAmount: 180,
        notes: 'Afternoon unitemized sari-sari sales',
      })
      .expect(201);

    const productsAfterSummary = await request(app.getHttpServer())
      .get('/api/v1/products?businessUnit=SARI_SARI_STORE')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      Number(
        productsAfterSummary.body.find((p: { id: string }) => p.id === shampooId).currentStockBase,
      ),
    ).toBe(16);

    // Record a Karinderya sale (1 regular Pancit ₱25 + 1 half Pancit ₱15 = ₱40)
    const menuRes = await request(app.getHttpServer())
      .get('/api/v1/menu/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const pancit = menuRes.body.find((i: { name: string }) => i.name === 'Pancit bihon');
    const regularId = pancit.servings.find((s: { servingName: string }) =>
      s.servingName.includes('Regular'),
    ).id;
    const halfId = pancit.servings.find((s: { servingName: string }) =>
      s.servingName.includes('Half'),
    ).id;

    const karSale = await request(app.getHttpServer())
      .post('/api/v1/sales/karinderya')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: bizDate,
        items: [
          { menuItemServingId: regularId, quantity: 1 },
          { menuItemServingId: halfId, quantity: 1 },
        ],
        amountReceived: 40,
      })
      .expect(201);
    expect(karSale.body.totalAmount).toBe('40.00');

    // #17 & #18: Separate business sales reports + Consolidated totals
    const summaryRes = await request(app.getHttpServer())
      .get(`/api/v1/sales/summary?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const karReport = summaryRes.body.byBusinessUnit.find(
      (b: { businessUnitCode: string }) => b.businessUnitCode === BusinessUnitCode.KARINDERYA,
    );
    const sariReport = summaryRes.body.byBusinessUnit.find(
      (b: { businessUnitCode: string }) => b.businessUnitCode === BusinessUnitCode.SARI_SARI_STORE,
    );
    expect(karReport.totalSalesRevenue).toBe('40.00');
    expect(karReport.totalCollections).toBe('40.00');
    expect(sariReport.itemizedSalesRevenue).toBe('56.00');
    expect(sariReport.dailySummarySalesRevenue).toBe('200.00');
    expect(sariReport.totalSalesRevenue).toBe('256.00');
    expect(sariReport.totalCollections).toBe('236.00');
    expect(summaryRes.body.consolidated.totalSalesRevenue).toBe('296.00');
    expect(summaryRes.body.consolidated.totalCollections).toBe('276.00');

    // #24: Voiding the Sari-Sari sale restores stock back to 24 and stays auditable
    const voidRes = await request(app.getHttpServer())
      .post(`/api/v1/sales/${sariSale.body.id}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer cancelled order' })
      .expect(201);
    expect(voidRes.body.status).toBe('VOIDED');

    const productsAfterVoid = await request(app.getHttpServer())
      .get('/api/v1/products?businessUnit=SARI_SARI_STORE')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      Number(
        productsAfterVoid.body.find((p: { id: string }) => p.id === shampooId).currentStockBase,
      ),
    ).toBe(24);
  });
});
