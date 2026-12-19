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

describe('Phase 4 Integration (Food Production, Family Consumption & Internal Transfers)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let adminToken: string;
  const testPort = 55435;
  const testDb = 'fbms_phase4_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-p4-'));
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
        username: 'p4_admin',
        fullName: 'Phase 4 Admin',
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
      .send({ username: 'p4_admin', password: 'AdminPass123!' })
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

  it('tracks Lumpiang Shanghai balance and never counts family consumption as a sale (Plan #6 & #7)', async () => {
    const bizDate = '2026-12-18';
    const batchRes = await request(app.getHttpServer())
      .post('/api/v1/production/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productLabel: 'Lumpiang shanghai',
        businessDate: bizDate,
        quantityProduced: 250,
        unitCode: 'pc',
      })
      .expect(201);

    const batchId = batchRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/production/batches/${batchId}/adjustments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adjustmentType: 'SOLD', quantity: 180 })
      .expect(201);

    const afterFamily = await request(app.getHttpServer())
      .post(`/api/v1/production/batches/${batchId}/adjustments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        adjustmentType: 'FAMILY_CONSUMPTION',
        quantity: 20,
        reason: 'Eaten by family after lunch',
      })
      .expect(201);

    // #6: 250 - 180 - 20 - 0 = 50 remaining
    expect(Number(afterFamily.body.remainingQuantity)).toBe(50);

    // Attempting to deduct more than remaining without ADMIN_CORRECTION is blocked
    await request(app.getHttpServer())
      .post(`/api/v1/production/batches/${batchId}/adjustments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adjustmentType: 'SPOILED', quantity: 60 })
      .expect(403);

    // #7: Family consumption must NOT create sales revenue
    const salesSummary = await request(app.getHttpServer())
      .get(`/api/v1/sales/summary?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(salesSummary.body.consolidated.totalSalesRevenue).toBe('0.00');
  });

  it('deducts stock on internal consumption without creating sales or inflating consolidated revenue (Plan #15 & #16)', async () => {
    const bizDate = '2026-12-18';

    // Create Sari-Sari Ginisa Mix (1 pack = 12 sachets, ₱60/pack -> ₱5/sachet)
    const ginisaRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessUnitCode: BusinessUnitCode.SARI_SARI_STORE,
        name: 'Ginisa Mix',
        purchaseUnitCode: 'pack',
        baseUnitCode: 'sachet',
        conversionFactor: 12,
        purchaseCost: 60,
        sellingPrice: 7,
      })
      .expect(201);
    const ginisaId = ginisaRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/products/${ginisaId}/restock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ purchaseQuantity: 1 })
      .expect(201);

    // Take 3 sachets for Karinderya cooking -> INGREDIENT_COST, cost basis 3 * ₱5 = ₱15
    const cookingIc = await request(app.getHttpServer())
      .post('/api/v1/internal-consumptions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inventoryItemId: ginisaId,
        destinationPurpose: 'KARINDERYA_COOKING',
        quantityBase: 3,
        consumptionDate: bizDate,
        notes: 'Used for Tanghalian gulay',
      })
      .expect(201);

    expect(cookingIc.body.accountingClassification).toBe('INGREDIENT_COST');
    expect(cookingIc.body.totalCost).toBe('15.00');

    // Take 2 sachets for household -> OWNER_WITHDRAWAL
    const householdIc = await request(app.getHttpServer())
      .post('/api/v1/internal-consumptions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        inventoryItemId: ginisaId,
        destinationPurpose: 'HOUSEHOLD_WITHDRAWAL',
        quantityBase: 2,
        consumptionDate: bizDate,
      })
      .expect(201);
    expect(householdIc.body.accountingClassification).toBe('OWNER_WITHDRAWAL');

    // Stock reduced from 12 -> 7
    const stockRes = await request(app.getHttpServer())
      .get('/api/v1/inventory/stock?businessUnit=SARI_SARI_STORE')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      Number(stockRes.body.find((i: { id: string }) => i.id === ginisaId).currentStockBase),
    ).toBe(7);

    // Consolidated sales revenue & collections remain ₱0.00 (no fictitious sale)
    const salesSummary = await request(app.getHttpServer())
      .get(`/api/v1/sales/summary?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(salesSummary.body.consolidated.totalSalesRevenue).toBe('0.00');
    expect(salesSummary.body.consolidated.totalCollections).toBe('0.00');
  });
});
