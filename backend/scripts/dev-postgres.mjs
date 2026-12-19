import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import EmbeddedPostgres from 'embedded-postgres';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Local development / test PostgreSQL launcher using real PostgreSQL binaries
 * from `embedded-postgres`. NEVER used in production.
 */
async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'dev-postgres.mjs is strictly for local development/testing and cannot run in production.',
    );
  }

  const dataDir = process.env.PG_DATA_DIR || path.resolve(__dirname, '../../.pgdata/fbms_dev');
  const port = Number(process.env.DB_PORT || 5432);
  const user = process.env.DB_USERNAME || 'fbms_dev';
  const password = process.env.DB_PASSWORD || 'fbms_dev_local_only';
  const dbName = process.env.DB_NAME || 'fbms_dev';
  const persistent = process.env.PG_PERSISTENT !== 'false';

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user,
    password,
    port,
    persistent,
    onLog: (msg) => {
      if (process.env.DEBUG_PG === 'true') {
        console.log(msg);
      }
    },
    onError: (err) => console.error('[dev-postgres]', err),
  });

  const pgVersionFile = path.join(dataDir, 'PG_VERSION');
  if (!fs.existsSync(pgVersionFile)) {
    await pg.initialise();
  }
  await pg.start();

  try {
    await pg.createDatabase(dbName);
    console.log(`[dev-postgres] Created database "${dbName}".`);
  } catch {
    console.log(`[dev-postgres] Database "${dbName}" already exists.`);
  }

  console.log(`[dev-postgres] READY 127.0.0.1:${port} db=${dbName} user=${user}`);

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try {
      await pg.stop();
    } catch {
      // ignore shutdown race
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
  process.stdin.on('data', (chunk) => {
    if (chunk.toString().trim() === 'STOP') {
      void shutdown();
    }
  });
}

main().catch((err) => {
  console.error('[dev-postgres] Failed to start:', err);
  process.exit(1);
});
