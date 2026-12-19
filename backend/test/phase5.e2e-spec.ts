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

describe('Phase 5 Integration (Shared Cash Pool, Expenses, Bills, Earmarks & Working Capital Carry-Forward)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let adminToken: string;
  const testPort = 55436;
  const testDb = 'fbms_phase5_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-p5-'));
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
        username: 'p5_admin',
        fullName: 'Phase 5 Admin',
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
      .send({ username: 'p5_admin', password: 'AdminPass123!' })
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

  it('maintains one shared cash pool, separates earmarks from physical outflows, and carries forward working capital (Plan #19–#22)', async () => {
    // Opening balance ₱5,000
    await request(app.getHttpServer())
      .post('/api/v1/finance/cash/opening-balance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 5000 })
      .expect(201);

    // #19: Karinderya sale (+₱100) flows into the single shared cash pool -> ₱5,100
    const menuRes = await request(app.getHttpServer())
      .get('/api/v1/menu/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const gulay = menuRes.body.find((i: { name: string }) => i.name === 'Gulay');
    const gulayRegId = gulay.servings.find((s: { servingName: string }) =>
      s.servingName.includes('Regular'),
    ).id;

    await request(app.getHttpServer())
      .post('/api/v1/sales/karinderya')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessDate: '2026-12-18',
        items: [{ menuItemServingId: gulayRegId, quantity: 2 }],
        amountReceived: 100,
      })
      .expect(201);

    // #21: Paid expense (-₱600) and paid shared bill (-₱500) reduce physical cash -> ₱4,000
    await request(app.getHttpServer())
      .post('/api/v1/finance/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        allocationScope: AllocationScope.BUSINESS_UNIT,
        businessUnitCode: BusinessUnitCode.KARINDERYA,
        category: 'Gas / LPG',
        description: 'LPG refill',
        amount: 600,
        paymentStatus: 'PAID',
      })
      .expect(201);

    const billRes = await request(app.getHttpServer())
      .post('/api/v1/finance/bills')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        allocationScope: AllocationScope.SHARED,
        billName: 'Water Bill',
        amount: 500,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/finance/bills/${billRes.body.id}/pay`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    const cashBeforeClose = await request(app.getHttpServer())
      .get('/api/v1/finance/cash/summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(cashBeforeClose.body.physicalCashBalance).toBe('4000.00');

    // #20: Day 1 closing earmarks ₱1,000 savings + ₱1,200 grocery + ₱300 bills = ₱2,500 earmarked
    // Remaining working capital = ₱1,500; physical cash remains ₱4,000!
    const day1Close = await request(app.getHttpServer())
      .post('/api/v1/finance/closings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        closingDate: '2026-12-18',
        countedCashBalance: 4000,
        savingsAllocated: 1000,
        groceryAllocated: 1200,
        billsAllocated: 300,
      })
      .expect(201);

    expect(day1Close.body.expectedCashBalance).toBe('4000.00');
    expect(day1Close.body.discrepancyAmount).toBe('0.00');
    expect(day1Close.body.closingWorkingCapital).toBe('1500.00');

    const cashAfterClose = await request(app.getHttpServer())
      .get('/api/v1/finance/cash/summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(cashAfterClose.body.physicalCashBalance).toBe('4000.00');
    expect(cashAfterClose.body.earmarkedInPool.total).toBe('2500.00');
    expect(cashAfterClose.body.unallocatedWorkingCash).toBe('1500.00');

    // #22: Day 2 closing automatically carries forward ₱1,500.00 as openingWorkingCapital
    const day2Close = await request(app.getHttpServer())
      .post('/api/v1/finance/closings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        closingDate: '2026-12-19',
        countedCashBalance: 4000,
        savingsAllocated: 500,
        groceryAllocated: 0,
        billsAllocated: 0,
      })
      .expect(201);
    expect(day2Close.body.openingWorkingCapital).toBe('1500.00');
  });
});
