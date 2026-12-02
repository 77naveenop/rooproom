import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// Node 18.16 lacks global CustomEvent (added unflagged in Node 19)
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
const port = Number(process.env.PG_PORT || 5432);
const host = process.env.PG_HOST || '127.0.0.1';

async function main() {
  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port,
    host,
    maxConnections: 25,
  });

  await server.start();
  console.log(`[ROOPROOM PGlite] PostgreSQL wire server listening on ${host}:${port} (data: ${dataDir})`);

  const shutdown = async () => {
    console.log('\n[ROOPROOM PGlite] Shutting down...');
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[ROOPROOM PGlite] Failed to start:', err);
  process.exit(1);
});
