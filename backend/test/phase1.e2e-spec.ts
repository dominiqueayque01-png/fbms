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
  BusinessUnitCode,
  REALTIME_EVENTS,
  RoleCode,
} from '../src/common/constants/domain.constants';
import { DATABASE_MIGRATIONS, buildDataSourceOptions } from '../src/database/data-source';
import { seedSystemFoundation } from '../src/database/seeds/system-seed.service';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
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
      const text = chunk.toString();
      if (text.includes('[dev-postgres] READY')) {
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
      if (child.exitCode === null) {
        child.kill();
      }
      resolve();
    }, 8000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.stdin?.write('STOP\n');
  });
}

describe('Phase 0 & Phase 1 Integration (PostgreSQL + Auth + RBAC + Business Units + Realtime)', () => {
  jest.setTimeout(90000);

  let pgProcess: ChildProcess;
  let pgDir: string;
  let app: INestApplication;
  let dataSource: DataSource;
  let baseUrl: string;
  const testPort = 55432;
  const testDb = 'fbms_test';
  const testUser = 'fbms_test_user';
  const testPass = 'fbms_test_pass';

  beforeAll(async () => {
    pgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbms-pg-test-'));
    pgProcess = await startTestPostgres({
      dataDir: pgDir,
      port: testPort,
      user: testUser,
      password: testPass,
      dbName: testDb,
    });

    // Point NestJS & TypeORM DataSource to the clean test PostgreSQL instance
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

    // 1. Verify clean migration UP -> DOWN -> UP against empty PostgreSQL
    const migrationDs = new DataSource({
      ...buildDataSourceOptions(process.env),
      migrations: DATABASE_MIGRATIONS,
    });
    await migrationDs.initialize();
    const ranUp = await migrationDs.runMigrations();
    expect(ranUp.length).toBeGreaterThan(0);

    await migrationDs.undoLastMigration();
    const ranUpAgain = await migrationDs.runMigrations();
    expect(ranUpAgain.length).toBeGreaterThan(0);

    // 2. Seed idempotently twice to verify idempotency
    await seedSystemFoundation(migrationDs);
    await seedSystemFoundation(migrationDs);

    // 3. Create initial admin user (without hardcoded app defaults)
    const adminRole = await migrationDs.getRepository(RoleEntity).findOneByOrFail({
      code: RoleCode.ADMIN,
    });
    const units = await migrationDs.getRepository(BusinessUnitEntity).find();
    const adminUser = migrationDs.getRepository(UserEntity).create({
      username: 'e2e_admin',
      fullName: 'E2E Administrator',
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
    });
    await migrationDs.getRepository(UserEntity).save(adminUser);
    await migrationDs.destroy();

    // 4. Boot NestJS application
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.listen(0);
    const address = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${address.port}`;
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await stopTestPostgres(pgProcess);
    if (pgDir && fs.existsSync(pgDir)) {
      fs.rmSync(pgDir, { recursive: true, force: true });
    }
  });

  it('health/live and health/ready report PostgreSQL connectivity', async () => {
    const liveRes = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(liveRes.body.status).toBe('ok');
    expect(liveRes.body.timezone).toBe('Asia/Manila');

    const readyRes = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(readyRes.body.database).toBe('connected');
  });

  it('authenticates users, never leaks password hashes, and enforces RBAC (Plan #23)', async () => {
    // Reject bad password
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'e2e_admin', password: 'WrongPassword!' })
      .expect(401);

    // Login as Admin
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'e2e_admin', password: 'AdminPass123!' })
      .expect(200);

    const adminToken = adminLogin.body.accessToken as string;
    expect(adminToken).toBeTruthy();
    expect(adminLogin.body.user.passwordHash).toBeUndefined();
    expect(adminLogin.body.user.roles).toContain(RoleCode.ADMIN);

    // Admin creates a Sari-Sari-only Staff user
    const createStaff = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: 'e2e_sari_staff',
        fullName: 'Sister Staff',
        password: 'StaffPassword123!',
        roles: [RoleCode.STAFF],
        businessUnitAccess: [
          {
            businessUnitCode: BusinessUnitCode.SARI_SARI_STORE,
            canRead: true,
            canWrite: true,
          },
        ],
      })
      .expect(201);

    expect(createStaff.body.passwordHash).toBeUndefined();
    expect(createStaff.body.username).toBe('e2e_sari_staff');

    // Login as Staff
    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'e2e_sari_staff', password: 'StaffPassword123!' })
      .expect(200);
    const staffToken = staffLogin.body.accessToken as string;

    // Unauthorized staff cannot access admin functions (Test #23)
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    // Admin can view both business units & Karinderya operating periods
    const adminUnits = await request(app.getHttpServer())
      .get('/api/v1/business-units')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(adminUnits.body).toHaveLength(2);
    const karinderya = adminUnits.body.find(
      (u: { code: string }) => u.code === BusinessUnitCode.KARINDERYA,
    );
    const sariSari = adminUnits.body.find(
      (u: { code: string }) => u.code === BusinessUnitCode.SARI_SARI_STORE,
    );
    expect(karinderya.operatingPeriods).toHaveLength(2);
    expect(sariSari.operatingPeriods).toHaveLength(0); // Sari-sari hours not yet configured

    // Staff scoped to Sari-Sari only sees Sari-Sari business unit
    const staffUnits = await request(app.getHttpServer())
      .get('/api/v1/business-units')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(staffUnits.body).toHaveLength(1);
    expect(staffUnits.body[0].code).toBe(BusinessUnitCode.SARI_SARI_STORE);

    // Shared cash pool exists as single pool
    const cashPool = await request(app.getHttpServer())
      .get('/api/v1/business-units/shared-cash-account')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(cashPool.body.code).toBe('SHARED_CASH_POOL');
    expect(cashPool.body.isSharedPool).toBe(true);

    // Non-login family member can be assigned operational responsibility
    const motherAssignment = await request(app.getHttpServer())
      .post('/api/v1/users/staff-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        displayName: 'Mother',
        businessUnitCode: BusinessUnitCode.KARINDERYA,
        responsibility: 'Cooks breakfast and lunch; handles Tanghalian sales',
      })
      .expect(201);
    expect(motherAssignment.body.userId).toBeNull();
    expect(motherAssignment.body.displayName).toBe('Mother');

    // Audit logs recorded the login and user/staff mutations
    const auditLogs = await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const actions = auditLogs.body.map((a: { action: string }) => a.action);
    expect(actions).toContain('LOGIN_SUCCESS');
    expect(actions).toContain('USER_CREATED');
    expect(actions).toContain('STAFF_ASSIGNMENT_CREATED');
  });

  it('rejects unauthenticated WebSockets and prevents unauthorized event subscriptions (Plan #28)', async () => {
    // 1. Unauthenticated connection must fail
    await new Promise<void>((resolve, reject) => {
      const unauthSocket = io(`${baseUrl}/realtime`, {
        transports: ['websocket'],
        reconnection: false,
      });
      unauthSocket.on('connect', () => {
        unauthSocket.disconnect();
        reject(new Error('Unauthenticated socket should not have connected'));
      });
      unauthSocket.on('connect_error', (err) => {
        expect(err.message).toMatch(/Unauthorized/i);
        unauthSocket.disconnect();
        resolve();
      });
    });

    // 2. Connect Sari-Sari-only Staff and Admin sockets
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'e2e_admin', password: 'AdminPass123!' })
      .expect(200);
    const staffLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'e2e_sari_staff', password: 'StaffPassword123!' })
      .expect(200);

    const connectSocket = (
      token: string,
    ): Promise<{ socket: Socket; ready: { rooms: string[] } }> =>
      new Promise((resolve, reject) => {
        const socket = io(`${baseUrl}/realtime`, {
          transports: ['websocket'],
          reconnection: false,
          auth: { token },
        });
        socket.on('connect_error', (err) => {
          socket.disconnect();
          reject(err);
        });
        socket.on(REALTIME_EVENTS.CONNECTION_READY, (ready: { rooms: string[] }) => {
          resolve({ socket, ready });
        });
      });

    const { socket: adminSocket, ready: adminReady } = await connectSocket(
      adminLogin.body.accessToken,
    );
    const { socket: staffSocket, ready: staffReady } = await connectSocket(
      staffLogin.body.accessToken,
    );

    try {
      expect(adminReady.rooms).toContain('bu:KARINDERYA');
      expect(adminReady.rooms).toContain('bu:SARI_SARI_STORE');
      expect(adminReady.rooms).toContain('role:ADMIN');

      expect(staffReady.rooms).toContain('bu:SARI_SARI_STORE');
      expect(staffReady.rooms).not.toContain('bu:KARINDERYA');
      expect(staffReady.rooms).not.toContain('role:ADMIN');

      // Staff attempting to subscribe to Karinderya channel is explicitly denied
      const subscribeRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        staffSocket.emit('room.subscribe', { room: 'bu:KARINDERYA' }, resolve);
      });
      expect(subscribeRes.ok).toBe(false);
      expect(subscribeRes.error).toMatch(/Forbidden/i);

      // Broadcast a Karinderya event: Admin receives it, Sari-Sari-only Staff does NOT
      const gateway = app.get(RealtimeGateway);
      let staffReceivedKarinderyaEvent = false;
      staffSocket.on(REALTIME_EVENTS.SALE_CREATED, () => {
        staffReceivedKarinderyaEvent = true;
      });

      const adminReceived = new Promise<Record<string, unknown>>((resolve) => {
        adminSocket.once(REALTIME_EVENTS.SALE_CREATED, resolve);
      });

      gateway.emitBusinessUnitEvent(BusinessUnitCode.KARINDERYA, REALTIME_EVENTS.SALE_CREATED, {
        entityType: 'SALE',
        entityId: 'test-sale-id',
      });

      const eventPayload = await adminReceived;
      expect(eventPayload.businessUnitCode).toBe(BusinessUnitCode.KARINDERYA);
      expect(eventPayload.entityId).toBe('test-sale-id');

      // Give brief window to verify staff socket did NOT receive the protected event
      await new Promise((r) => setTimeout(r, 150));
      expect(staffReceivedKarinderyaEvent).toBe(false);
    } finally {
      adminSocket.disconnect();
      staffSocket.disconnect();
      expect(dataSource.isInitialized).toBe(true);
    }
  });
});
