import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { releaseExpiredReservations } from './modules/orders/orders.service';

async function start() {
  await prisma.$connect();
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`[ROOPROOM API] Listening on http://localhost:${env.port}/api/v1`);
  });

  // Periodic background sweep for expired checkout inventory reservations
  const interval = setInterval(() => {
    releaseExpiredReservations().catch((err) => {
      console.error('[ReservationSweep] Error:', err);
    });
  }, 60_000);

  const shutdown = async () => {
    clearInterval(interval);
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[ROOPROOM API] Failed to start:', err);
  process.exit(1);
});
