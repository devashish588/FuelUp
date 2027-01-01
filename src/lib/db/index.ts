import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { hasDatabaseConfigured } from '@/config/env';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function createPrismaClient() {
  if (!hasDatabaseConfigured()) {
    // No database: the app still builds and runs on local data. Prisma 7 can't
    // be constructed without an adapter, so fail on first use, not on import.
    return new Proxy({} as PrismaClient, {
      get(_target, key) {
        if (typeof key === 'symbol' || key === 'then') return undefined;
        throw new Error('DATABASE_NOT_CONFIGURED');
      },
    });
  }

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
