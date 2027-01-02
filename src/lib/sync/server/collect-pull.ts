// =============================================
// FuelUp - Server pull collector (server-only)
// Returns rows with updatedAt > cursor (bounded pages) plus tombstones.
// The client applies them idempotently and only then advances its cursor.
// =============================================
import { db as realDb } from '@/lib/db';
import type { PrismaClient } from '@prisma/client';
import { SYNC_PULL_PAGE_LIMIT, type SyncChange, type SyncDeletionChange, type SyncEntity } from '@/lib/sync/sync-contracts';

const LIMIT = SYNC_PULL_PAGE_LIMIT;

function iso(value: Date): string {
  return value.toISOString();
}

export interface PullResult {
  cursor: string;
  hasMore: boolean;
  changes: Partial<Record<SyncEntity, SyncChange[]>>;
  deletions: SyncDeletionChange[];
}

export async function collectPullChanges(
  userId: string,
  cursorIso: string | null,
  db: PrismaClient = realDb as PrismaClient
): Promise<PullResult> {
  const since = cursorIso ? new Date(cursorIso) : new Date(0);
  if (Number.isNaN(since.getTime())) throw new Error('INVALID_CURSOR');

  let maxTs = since.getTime();
  let hasMore = false;
  const changes: Partial<Record<SyncEntity, SyncChange[]>> = {};
  const touch = (ts: Date) => {
    const t = ts.getTime();
    if (t > maxTs) maxTs = t;
  };

  const [foodItems, foodLogs, exercises, workouts, metrics, habits, habitLogs, favorites, recipes, recipeIngredients, targetHistory, weeklyPlans, user, deletions] = await Promise.all([
    db.foodItem.findMany({
      where: { userId, updatedAt: { gt: since } },
      orderBy: { updatedAt: 'asc' },
      take: LIMIT + 1,
    }),
    db.foodLog.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.exercise.findMany({
      where: { userId, updatedAt: { gt: since } },
      orderBy: { updatedAt: 'asc' },
      take: LIMIT + 1,
    }),
    db.workout.findMany({
      where: { userId, updatedAt: { gt: since } },
      orderBy: { updatedAt: 'asc' },
      take: LIMIT + 1,
      include: { exercises: { include: { sets: true } } },
    }),
    db.bodyMetric.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.habit.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.habitLog.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.favoriteFood.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.recipe.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.recipeIngredient.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.targetHistory.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.weeklyPlan.findMany({ where: { userId, updatedAt: { gt: since } }, orderBy: { updatedAt: 'asc' }, take: LIMIT + 1 }),
    db.user.findUnique({ where: { id: userId } }),
    db.syncDeletion.findMany({ where: { userId, deletedAt: { gt: since } }, orderBy: { deletedAt: 'asc' }, take: LIMIT + 1 }),
  ]);

  // One cursor covers every table. Where a table is cut short, nothing newer than its last
  // returned row may move the cursor, or the rest of that table would never be sent.
  let ceiling = Infinity;
  const page = <T>(rows: T[], at: (row: T) => Date): T[] => {
    if (rows.length <= LIMIT) return rows;
    hasMore = true;
    const overflow = at(rows[LIMIT]).getTime();
    const kept = rows.slice(0, LIMIT);
    // Rows sharing the overflow row's timestamp go together on the next page.
    const earlier = kept.filter((r) => at(r).getTime() < overflow);
    const sent = earlier.length > 0 ? earlier : kept;
    ceiling = Math.min(ceiling, at(sent[sent.length - 1]).getTime());
    return sent;
  };

  const put = (entity: SyncEntity, rows: { updatedAt: Date }[]) => {
    const kept = page(rows, (r) => r.updatedAt);
    if (kept.length > 0) {
      changes[entity] = kept.map((r) => ({ row: serialize(r), updatedAt: iso(r.updatedAt) }));
      for (const r of kept) touch(r.updatedAt);
    }
  };

  put('foodItem', foodItems);
  put('foodLog', foodLogs);
  put('exercise', exercises);
  put('workout', workouts);
  put('bodyMetric', metrics);
  put('habit', habits);
  put('habitLog', habitLogs);
  put('favorite', favorites);
  put('recipe', recipes);
  put('recipeIngredient', recipeIngredients);
  put('targetHistory', targetHistory);
  put('weeklyPlan', weeklyPlans);
  // Untouched sign-up defaults are not a profile: sending them would overwrite a real one.
  if (user && user.gender && user.updatedAt.getTime() > since.getTime()) {
    changes.profile = [{ row: serialize(user), updatedAt: iso(user.updatedAt) }];
    touch(user.updatedAt);
  }

  const kept = page(deletions, (d) => d.deletedAt);
  const deletionChanges: SyncDeletionChange[] = kept.map((d) => ({
    entity: d.entity as SyncEntity,
    entityId: d.entityId,
    deletedAt: iso(d.deletedAt),
  }));
  for (const d of kept) touch(d.deletedAt);

  return {
    cursor: new Date(Math.min(maxTs, ceiling)).toISOString(),
    hasMore,
    changes,
    deletions: deletionChanges,
  };
}

function serialize(value: unknown): Record<string, unknown> {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? Number(v) : v))
  ) as Record<string, unknown>;
}
