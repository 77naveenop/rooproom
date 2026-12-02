import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://rooproom:rooproom_dev_pass@127.0.0.1:5432/rooproom?schema=public',
  jwtSecret: process.env.JWT_SECRET || 'rooproom_dev_jwt_secret_change_in_prod_2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'rooproom_dev_refresh_secret_change_in_prod_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30m',
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  paymentMode: (process.env.PAYMENT_MODE || 'sandbox') as 'sandbox' | 'live',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'rooproom_dev_webhook_secret',
  uploadDir: process.env.VERCEL
    ? '/tmp/rooproom-uploads'
    : path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
  redisUrl: process.env.REDIS_URL || '',
};
