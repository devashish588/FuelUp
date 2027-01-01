// =============================================
// FuelUp - Queue rows that already exist on this device
// Single edits queue themselves in the repositories. Rows that arrive in bulk
// (signing in with data on the phone, restoring a backup) come through here.
// =============================================
import type { FuelUpLocalDb } from '@/lib/db/local-db';
import { omitOwner, whereOwner, withoutKeys } from '@/lib/repositories/base';
import { generateId } from '@/lib/utils';
import { notifyOutboxChanged } from './notify';
import type { SyncEntity, SyncOperation } from './sync-contracts';
import type { LocalOutboxEvent } from './sync-outbox-event';

/** Parents before children: a log is refused until its habit or recipe exists. */
const TABLES = [
  ['foodItem', 'foodItems'], ['exercise', 'exercises'], ['habit', 'habits'], ['recipe', 'recipes'], ['recipeIngredient', 'recipeIngredients'],
  ['favorite', 'favoriteFoods'], ['bodyMetric', 'bodyMetrics'], ['foodLog', 'foodLogs'], ['habitLog', 'habitLogs'], ['targetHistory', 'targetHistory'],
] as const satisfies readonly (readonly [SyncEntity, keyof FuelUpLocalDb])[];

interface QueuedRow { entity: SyncEntity; id: string; payload: Record<string, unknown>; operation?: SyncOperation }

export async function enqueueRows(ownerId: string, rows: QueuedRow[], db: FuelUpLocalDb): Promise<void> {
  if (rows.length === 0) return;
  const base = Date.now();
  // One millisecond apart, so the outbox (sorted by time) keeps this order.
  const events = rows.map((row, i): LocalOutboxEvent => {
    const at = new Date(base + i).toISOString();
    return { id: generateId(), ownerId, entity: row.entity, entityId: row.id, operation: row.operation ?? 'upsert', payload: row.payload, createdAt: at, updatedAt: at, retryCount: 0, nextAttemptAt: 0, status: 'pending' };
  });
  await db.outbox.bulkPut(events);
  notifyOutboxChanged();
}

/** Every syncable row this owner has here, as push events. `only` limits it to some ids. */
export async function collectOwnerRows(ownerId: string, db: FuelUpLocalDb, only?: Set<string>): Promise<QueuedRow[]> {
  const wanted = (id: string) => !only || only.has(id);
  const out: QueuedRow[] = [];
  for (const [entity, table] of TABLES) {
    const rows = (await whereOwner(db[table] as never, ownerId)) as { id: string; ownerId: string }[];
    for (const row of rows) if (wanted(row.id)) out.push({ entity, id: row.id, payload: withoutKeys(omitOwner(row) as { food_item?: unknown }, 'food_item') as Record<string, unknown> });
  }
  const exercises = await whereOwner(db.workoutExercises, ownerId);
  const sets = await whereOwner(db.exerciseSets, ownerId);
  for (const workout of await whereOwner(db.workouts, ownerId)) {
    if (!wanted(workout.id)) continue;
    const graph = exercises.filter((we) => we.workout_id === workout.id).map((we) => ({
      ...withoutKeys(omitOwner(we), 'sets', 'exercise'),
      sets: sets.filter((s) => s.workout_exercise_id === we.id).sort((a, b) => a.set_number - b.set_number).map((s) => omitOwner(s)),
    }));
    out.push({ entity: 'workout', id: workout.id, payload: { ...withoutKeys(omitOwner(workout), 'exercises'), exercises: graph } });
  }
  return out;
}
