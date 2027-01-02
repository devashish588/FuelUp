// =============================================
// FuelUp - AI usage limits (server)
// Counted in the database: Cloudflare runs many short-lived copies of the app, so a
// count kept in memory would start again with each one. If the database can't be
// reached this throws, and the AI is not called.
// =============================================
import { db as realDb } from '@/lib/db';
import type { PrismaClient } from '@prisma/client';

export interface UsageResult {
  allowed: boolean;
  /** Until the count starts again. */
  resetMs: number;
}

export interface UsageLimiter {
  /** Count one use, unless the limit is already reached. */
  take(bucket: string, max: number, windowMs: number): Promise<UsageResult>;
  used(bucket: string, windowMs: number): Promise<number>;
}

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

function windowOf(bucket: string, windowMs: number, now: number): { id: string; endsAt: number } {
  const index = Math.floor(now / windowMs);
  return { id: `${bucket}:${windowMs}:${index}`, endsAt: (index + 1) * windowMs };
}

export function createDbLimiter(db: PrismaClient = realDb as PrismaClient, clock: () => number = Date.now): UsageLimiter {
  return {
    async take(bucket, max, windowMs) {
      const now = clock();
      const { id, endsAt } = windowOf(bucket, windowMs, now);
      const resetMs = endsAt - now;
      if (max <= 0) return { allowed: false, resetMs };
      // One statement, so requests arriving together can't all see the last free place.
      const rows = await db.$queryRaw<{ count: number }[]>`
        INSERT INTO "ai_usage" ("id", "count", "expires_at") VALUES (${id}, 1, ${new Date(endsAt)})
        ON CONFLICT ("id") DO UPDATE SET "count" = "ai_usage"."count" + 1 WHERE "ai_usage"."count" < ${max}
        RETURNING "count"`;
      // The first use in a new window clears out the finished ones.
      if (rows[0]?.count === 1) await db.aiUsage.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
      return { allowed: rows.length > 0, resetMs };
    },
    async used(bucket, windowMs) {
      const row = await db.aiUsage.findUnique({ where: { id: windowOf(bucket, windowMs, clock()).id } });
      return row?.count ?? 0;
    },
  };
}

export type AiKind = 'text' | 'image';
export const userBucket = (userId: string, kind: AiKind) => `${kind}:${userId}`;

/** One AI request: the person's own hourly allowance first, then everyone's shared daily one. */
export async function takeAiRequest(limiter: UsageLimiter, userId: string, kind: AiKind, perHour: number, perDayForAll: number): Promise<UsageResult & { reason?: 'AI_RATE_LIMITED' | 'AI_QUOTA' }> {
  const own = await limiter.take(userBucket(userId, kind), perHour, HOUR_MS);
  if (!own.allowed) return { ...own, reason: 'AI_RATE_LIMITED' };
  const all = await limiter.take('everyone', perDayForAll, DAY_MS);
  return all.allowed ? all : { ...all, reason: 'AI_QUOTA' };
}
