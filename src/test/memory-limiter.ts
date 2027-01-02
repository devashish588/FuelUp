// Types only: tests swap this in for the real module, so importing it would wait on itself.
import type { UsageLimiter } from '@/lib/ai/rate-limit';

/** Same rules as the database limiter, without a database. */
export function createMemoryLimiter(clock: () => number = Date.now): UsageLimiter {
  const counts = new Map<string, number>();
  const id = (bucket: string, windowMs: number) => `${bucket}:${windowMs}:${Math.floor(clock() / windowMs)}`;
  return {
    async take(bucket, max, windowMs) {
      const key = id(bucket, windowMs), count = counts.get(key) ?? 0;
      if (count < max) counts.set(key, count + 1);
      return { allowed: count < max, resetMs: windowMs - (clock() % windowMs) };
    },
    used: async (bucket, windowMs) => counts.get(id(bucket, windowMs)) ?? 0,
  };
}
