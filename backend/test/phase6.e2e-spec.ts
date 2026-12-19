import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { io, Socket } from 'socket.io-client';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import {
  AllocationScope,
  BusinessUnitCode,
  REALTIME_EVENTS,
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

describe('Phase 6 Integration (Multi-Device Live Sync, Idempotency & Core Reports)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let baseUrl: string;
  let adminToken: string;
  const testPort = 55437;
  const testDb = 'fbms_phase6_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-p6-'));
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
        username: 'p6_admin',
        fullName: 'Phase 6 Admin',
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
    await app.listen(0);
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'p6_admin', password: 'AdminPass123!' })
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

  it('broadcasts committed sale to another connected device and deduplicates retried Idempotency-Key (Plan #25 & #27)', async () => {
    const bizDate = '2026-12-19';
    const menuRes = await request(app.getHttpServer())
      .get('/api/v1/menu/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const sopas = menuRes.body.find((i: { name: string }) => i.name === 'Sopas');
    const regServingId = sopas.servings.find((s: { servingName: string }) =>
      s.servingName.includes('Regular'),
    ).id;

    // Device B connects to authenticated WebSocket gateway
    const deviceBSocket: Socket = await new Promise((resolve, reject) => {
      const socket = io(`${baseUrl}/realtime`, {
        transports: ['websocket'],
        reconnection: false,
        auth: { token: adminToken },
      });
      socket.on('connect_error', (err) => {
        socket.disconnect();
        reject(err);
      });
      socket.on(REALTIME_EVENTS.CONNECTION_READY, () => resolve(socket));
    });

    try {
      const liveEventPromise = new Promise<Record<string, unknown>>((resolve) => {
        deviceBSocket.once(REALTIME_EVENTS.SALE_CREATED, resolve);
      });

      const idempotencyKey = 'idem-karinderya-sale-001';
      const saleBody = {
        businessDate: bizDate,
        items: [{ menuItemServingId: regServingId, quantity: 2 }],
        amountReceived: 50,
      };

      // Device A submits sale with Idempotency-Key
      const firstResp = await request(app.getHttpServer())
        .post('/api/v1/sales/karinderya')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send(saleBody)
        .expect(201);

      // Plan #25: Device B receives live post-commit event without manual refresh
      const liveEvent = await liveEventPromise;
      expect(liveEvent.businessUnitCode).toBe(BusinessUnitCode.KARINDERYA);
      expect(liveEvent.entityId).toBe(firstResp.body.id);

      // Plan #27: Retrying the exact same request with the same Idempotency-Key returns same sale ID without duplicating!
      const replayResp = await request(app.getHttpServer())
        .post('/api/v1/sales/karinderya')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send(saleBody)
        .expect(201);

      expect(replayResp.headers['x-idempotent-replay']).toBe('true');
      expect(replayResp.body.id).toBe(firstResp.body.id);

      // Reusing the same key with a DIFFERENT payload returns 409 Conflict
      await request(app.getHttpServer())
        .post('/api/v1/sales/karinderya')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({ ...saleBody, amountReceived: 25 })
        .expect(409);

      // Verify only ONE sale exists in DB (revenue ₱50, not ₱100)
      const salesList = await request(app.getHttpServer())
        .get(`/api/v1/sales?businessUnit=KARINDERYA&businessDate=${bizDate}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(salesList.body).toHaveLength(1);
    } finally {
      deviceBSocket.disconnect();
    }
  });

  it('produces accurate consolidated, business-specific, item-level, and disclaimer-aware reports', async () => {
    const bizDate = '2026-12-19';

    // Record a Sari-Sari daily summary (triggers product-level profitability disclaimer)
    await request(app.getHttpServer())
      .post('/api/v1/sales/sari-sari/daily-summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: bizDate,
        reconciliationMode: 'SUMMARY_ONLY_DAY',
        totalSalesAmount: 300,
        totalCollectionsAmount: 300,
      })
      .expect(201);

    // Record a SHARED expense (must stay under sharedUnallocated, never arbitrarily split)
    await request(app.getHttpServer())
      .post('/api/v1/finance/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        allocationScope: AllocationScope.SHARED,
        expenseDate: bizDate,
        category: 'Utilities',
        description: 'Shared internet',
        amount: 100,
        paymentStatus: 'PAID',
      })
      .expect(201);

    // Dashboard report
    const dash = await request(app.getHttpServer())
      .get(`/api/v1/reports/dashboard?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(dash.body.sales.consolidated.totalSalesRevenue).toBe('350.00');
    expect(dash.body.sales.consolidated.totalCollections).toBe('350.00');
    expect(dash.body.sariSariProductDetailAvailable).toBe(false);
    expect(dash.body.sariSariDataNote).toMatch(/unavailable/i);
    expect(dash.body.expensesByScope.SHARED).toBe('100.00');
    // Shared cash pool: ₱50 (Karinderya) + ₱300 (Sari-Sari summary) - ₱100 (shared expense) = ₱250.00
    expect(dash.body.sharedCash.physicalCashBalance).toBe('250.00');

    // Financial performance report keeps businesses separate & includes accounting basis notice
    const fin = await request(app.getHttpServer())
      .get(`/api/v1/reports/financial-performance?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(fin.body.reportBasisDisclaimer).toMatch(/NOT labeled as profit/i);
    expect(fin.body.sharedUnallocated.sharedExpenses).toBe('100.00');
    expect(fin.body.consolidated.sharedCashPoolBalance).toBe('250.00');

    // Sales by item report flags excluded summary-only Sari-Sari sales
    const byItem = await request(app.getHttpServer())
      .get(`/api/v1/reports/sales-by-item?startDate=${bizDate}&endDate=${bizDate}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(byItem.body.includesSariSariSummaries).toBe(true);
    expect(byItem.body.items.some((i: { itemName: string }) => i.itemName === 'Sopas')).toBe(true);
  });
});
