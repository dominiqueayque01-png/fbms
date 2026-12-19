import { AppDataSource } from '../data-source';
import { seedSystemFoundation } from './system-seed.service';

async function main(): Promise<void> {
  await AppDataSource.initialize();
  try {
    await seedSystemFoundation(AppDataSource);
    console.log('[seed:system] System foundation seeded successfully.');
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error('[seed:system] Failed:', err);
  process.exit(1);
});
