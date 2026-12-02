import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function launch(name, cwd, command, args) {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      PRISMA_CLI_QUERY_ENGINE_TYPE: 'binary',
      PRISMA_CLIENT_ENGINE_TYPE: 'binary',
    },
  });
  child.on('exit', (code) => {
    console.log(`[${name}] exited with code ${code}`);
  });
  return child;
}

function waitForPort(port, host = '127.0.0.1', timeoutMs = 30000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.connect(port, host);
      sock.once('connect', () => {
        sock.end();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
        } else {
          setTimeout(attempt, 400);
        }
      });
    };
    attempt();
  });
}

async function main() {
  console.log('Starting ROOPROOM Local Stack (PGlite :5432 + Backend :4000 + Frontend :5173)...');
  const dbProc = launch('PGlite', path.join(root, 'database'), 'npx', ['tsx', 'src/pglite-server.ts']);

  await waitForPort(5432, '127.0.0.1');
  console.log('[dev-all] PostgreSQL wire server ready on 127.0.0.1:5432. Starting Backend & Frontend...');

  const apiProc = launch('Backend', path.join(root, 'backend'), 'npx', ['tsx', 'src/server.ts']);
  const webProc = launch('Frontend', path.join(root, 'frontend'), 'npm', ['run', 'dev']);

  const shutdown = () => {
    webProc.kill();
    apiProc.kill();
    dbProc.kill();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[dev-all] Startup failed:', err);
  process.exit(1);
});
