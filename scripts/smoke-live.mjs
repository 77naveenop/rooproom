import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function waitForPort(port, host = '127.0.0.1', timeoutMs = 45000) {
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
  const proc = spawn('node', ['scripts/dev-all.mjs'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });

  try {
    await waitForPort(4000);
    await waitForPort(5173);

    const healthRes = await fetch('http://127.0.0.1:4000/api/v1/health');
    const healthJson = await healthRes.json();
    console.log('Backend /health:', healthRes.status, JSON.stringify(healthJson));

    const proxyHomeRes = await fetch('http://127.0.0.1:5173/api/v1/catalogue/home');
    const proxyHomeJson = await proxyHomeRes.json();
    console.log(
      'Frontend Vite Proxy /api/v1/catalogue/home:',
      proxyHomeRes.status,
      `categories=${proxyHomeJson.categories?.length}`,
      `newArrivals=${proxyHomeJson.newArrivals?.length}`,
      `bestSellers=${proxyHomeJson.bestSellers?.length}`
    );

    const htmlRes = await fetch('http://127.0.0.1:5173/');
    const html = await htmlRes.text();
    console.log('Frontend /:', htmlRes.status, html.includes('ROOPROOM') ? 'HTML contains ROOPROOM' : 'Unexpected HTML');
  } finally {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { shell: true });
  }
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
