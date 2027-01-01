import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { hasDatabaseConfigured } from '@/config/env';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function createPrismaClient(options: pg.PoolConfig = {}): PrismaClient {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ...options });
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

/** One client per process, for Node.js hosts. */
function sharedClient(): PrismaClient {
  return (globalForPrisma.prisma ??= createPrismaClient());
}

// Cloudflare Workers forbid one request from using a connection another opened:
// a shared pool works for single requests, then fails or hangs under concurrent
// ones. So each request gets its own client, dropped with the request.
// OpenNext publishes the current request's context under this symbol.
const CONTEXT = Symbol.for('__cloudflare-context__');
const perRequest = new WeakMap<object, PrismaClient>();

function requestClient(ctx: object): PrismaClient {
  let client = perRequest.get(ctx);
  if (!client) {
    client = createPrismaClient({ max: 5, maxUses: 1 });
    perRequest.set(ctx, client);
  }
  return client;
}

function currentClient(): PrismaClient {
  // Checked on first use, not on import, so the app builds and runs without a database.
  if (!hasDatabaseConfigured()) throw new Error('DATABASE_NOT_CONFIGURED');
  const ctx = (globalThis as unknown as Record<symbol, { ctx?: object } | undefined>)[CONTEXT]?.ctx;
  return ctx ? requestClient(ctx) : sharedClient();
}

export const db = new Proxy({} as PrismaClient, {
  get(_target, key) {
    // Not a promise, and safe to inspect.
    if (typeof key === 'symbol' || key === 'then') return undefined;
    const client = currentClient();
    const value = Reflect.get(client, key, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
