import { PrismaClient } from '@prisma/client';
import { env } from './env';

const globalForPrisma = globalThis as unknown as { __rooproomPrisma?: PrismaClient };

export const prisma =
  globalForPrisma.__rooproomPrisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: env.databaseUrl,
      },
    },
  });

globalForPrisma.__rooproomPrisma = prisma;
