import * as bcrypt from 'bcryptjs';
import { AppDataSource } from '../data-source';
import { UserEntity } from '../../modules/users/entities/user.entity';
import { RoleEntity } from '../../modules/users/entities/role.entity';
import { BusinessUnitEntity } from '../../modules/business-units/entities/business-unit.entity';
import { UserBusinessUnitAccessEntity } from '../../modules/users/entities/user-business-unit-access.entity';
import { RoleCode } from '../../common/constants/domain.constants';
import { seedSystemFoundation } from './system-seed.service';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

/**
 * Securely bootstraps an Administrator account via CLI flags or environment variables.
 * Never hardcodes default credentials in source code.
 *
 * Usage:
 *   npm run seed:admin -- --username admin --name "System Admin" --password "StrongPassword123!"
 */
async function main(): Promise<void> {
  const username = (getArg('--username') || process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const fullName = (getArg('--name') || process.env.ADMIN_FULL_NAME || '').trim();
  const password = getArg('--password') || process.env.ADMIN_PASSWORD || '';

  if (!username || !fullName || password.length < 8) {
    console.error(
      'Usage: npm run seed:admin -- --username <username> --name "<Full Name>" --password "<min 8 chars>"',
    );
    process.exit(1);
  }

  await AppDataSource.initialize();
  try {
    await seedSystemFoundation(AppDataSource);

    const userRepo = AppDataSource.getRepository(UserEntity);
    const existing = await userRepo.findOne({ where: { username } });
    if (existing) {
      console.error(`[seed:admin] User "${username}" already exists.`);
      process.exit(1);
    }

    const adminRole = await AppDataSource.getRepository(RoleEntity).findOneByOrFail({
      code: RoleCode.ADMIN,
    });
    const allUnits = await AppDataSource.getRepository(BusinessUnitEntity).find();
    const passwordHash = await bcrypt.hash(password, 12);

    const user = userRepo.create({
      username,
      fullName,
      passwordHash,
      isActive: true,
      roles: [adminRole],
      businessUnitAccess: allUnits.map((bu) => {
        const access = new UserBusinessUnitAccessEntity();
        access.businessUnitId = bu.id;
        access.canRead = true;
        access.canWrite = true;
        return access;
      }),
    });

    await userRepo.save(user);
    console.log(`[seed:admin] Created Administrator account "${username}" (${fullName}).`);
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error('[seed:admin] Failed:', err);
  process.exit(1);
});
