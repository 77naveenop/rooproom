import path from 'node:path';
import { spawn } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

if (typeof globalThis.CustomEvent === 'undefined') {
  (globalThis as Record<string, unknown>).CustomEvent = class CustomEvent<T = unknown> extends Event {
    detail: T | null;
    constructor(type: string, params?: CustomEventInit<T>) {
      super(type, params);
      this.detail = params?.detail ?? null;
    }
  };
}

const dataDir = path.resolve(__dirname, '../.pglite-data');
const dbRoot = path.resolve(__dirname, '..');

function runAsync(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: dbRoot,
      env,
      stdio: 'inherit',
      shell: true,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

async function main() {
  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port: 5432,
    host: '127.0.0.1',
    maxConnections: 25,
  });

  await server.start();
  console.log('[ROOPROOM Bootstrap] PGlite listening on 127.0.0.1:5432');

  const env = {
    ...process.env,
    DATABASE_URL: 'postgresql://rooproom:rooproom_dev_pass@127.0.0.1:5432/rooproom?schema=public&connection_limit=5',
    PRISMA_CLI_QUERY_ENGINE_TYPE: 'binary',
    PRISMA_CLIENT_ENGINE_TYPE: 'binary',
  };

  try {
    console.log('[ROOPROOM Bootstrap] Pushing Prisma schema...');
    await runAsync('npx', ['prisma', 'db', 'push', '--schema=prisma/schema.prisma', '--skip-generate'], env);

    console.log('[ROOPROOM Bootstrap] Seeding initial data...');
    await runAsync('npx', ['tsx', 'prisma/seed.ts'], env);
  } finally {
    await server.stop();
    await db.close();
  }
}

main().catch((err) => {
  console.error('[ROOPROOM Bootstrap] Error:', err);
  process.exit(1);
});
