import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { errorHandler } from './common/middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { catalogueRouter } from './modules/catalogue/catalogue.routes';
import { cartRouter } from './modules/cart/cart.routes';
import { ordersRouter } from './modules/orders/orders.routes';
import { paymentsRouter } from './modules/payments/payments.routes';
import { accountRouter } from './modules/account/account.routes';
import { customisationsRouter } from './modules/customisations/customisations.routes';
import { affiliatesRouter } from './modules/affiliates/affiliates.routes';
import { adminRouter } from './modules/admin/admin.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          (process.env.VERCEL === '1' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin))
        ) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 500,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(env.uploadDir));

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', service: 'rooproom-backend', paymentMode: env.paymentMode, db: 'connected' });
    } catch (err: any) {
      res.status(500).json({
        status: 'degraded',
        service: 'rooproom-backend',
        paymentMode: env.paymentMode,
        db: 'error',
        errorName: err?.name || 'Error',
        errorCode: err?.code || null,
        errorMessage:
          err?.message
            ?.replace(/postgresql:\/\/[^@\s]+@/gi, 'postgresql://***@')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 240) || 'DB connection failed',
      });
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/catalogue', catalogueRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/account', accountRouter);
  app.use('/api/v1/customisations', customisationsRouter);
  app.use('/api/v1/affiliates', affiliatesRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(errorHandler);
  return app;
}
