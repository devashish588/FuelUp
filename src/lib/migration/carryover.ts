// =============================================
// FuelUp - Device data → signed-in user
// Signing in moves everything logged on this phone to the account and queues it
// for upload. Rows move (ids are primary keys), so running again only picks up
// what was logged while signed out since.
// =============================================
import type { Table } from 'dexie';
import { omitOwner, whereOwner, whereOwnerKeys } from '@/lib/repositories/base';
import type { FuelUpLocalDb } from '@/lib/db/local-db';
import { getLocalDb } from '@/lib/db/local-db';
import type { LocalHabit, LocalHabitLog } from '@/lib/db/local-entities';
import { collectOwnerRows, enqueueRows } from '@/lib/sync/enqueue-rows';
import { logger } from '@/lib/logger/logger';

export async function carryOverDeviceDataToUser(
  fromOwner: string,
  toOwner: string,
  db: FuelUpLocalDb = getLocalDb()
): Promise<{ copied: number; skipped: boolean }> {
  if (fromOwner === toOwner) return { copied: 0, skipped: true };
  try {
    const moved = new Set<string>();
    let profileMoved = false;
    let planMoved = false;
    await db.transaction('rw', db.tables, async () => {
      const move = async <T extends { ownerId: string; id: string }>(table: Table<T, string>, keep: (row: T) => boolean = () => true) => {
        const rows = (await whereOwner(table, fromOwner)).filter(keep);
        await table.bulkPut(rows.map((row) => ({ ...row, ownerId: toOwner, ...('user_id' in row ? { user_id: toOwner } : {}) })));
        for (const row of rows) moved.add(row.id);
      };
      const used = new Set((await whereOwner(db.habitLogs, fromOwner)).map((log) => log.habit_id));
      const mine = await whereOwner(db.habits, toOwner);
      // Starter habits nobody has used are not data: the account has its own.
      await move(db.habits, (habit) => !habit.is_default || used.has(habit.id) || mine.length === 0);
      await move(db.bodyMetrics);
      await move(db.foodItems);
      await move(db.foodLogs);
      await move(db.exercises);
      await move(db.workouts);
      await move(db.workoutExercises);
      await move(db.exerciseSets);
      await move(db.habitLogs);
      await move(db.favoriteFoods);
      await move(db.recipes);
      await move(db.recipeIngredients);
      await move(db.targetHistory);
      const profile = await db.profiles.get(fromOwner);
      if (profile && !(await db.profiles.get(toOwner))) {
        await db.profiles.put({ ...profile, ownerId: toOwner });
        profileMoved = true;
      }
      const plan = await db.weeklyPlans.get(fromOwner);
      if (plan && !(await db.weeklyPlans.get(toOwner))) {
        await db.weeklyPlans.put({ ...plan, ownerId: toOwner }); // uploaded by seedPlanSync, after merging with the account's
        planMoved = true;
      }
      const queue = moved.size > 0 ? await collectOwnerRows(toOwner, db, moved) : [];
      if (profile && profileMoved) queue.unshift({ entity: 'profile', id: profile.id, payload: { ...omitOwner(profile), if_unset: true } });
      await enqueueRows(toOwner, queue, db);
      // Left over from versions that queued uploads while signed out.
      await db.outbox.bulkDelete(await whereOwnerKeys(db.outbox, fromOwner));
    });
    return { copied: moved.size + Number(profileMoved) + Number(planMoved), skipped: false };
  } catch (error) {
    logger.error('Carryover device → user failed', {});
    void error;
    return { copied: 0, skipped: true };
  }
}

/**
 * Two devices each start with Water, Steps and so on. Once they share an account,
 * fold same-named starter habits into the oldest and keep the better log for each day.
 */
export async function mergeDuplicateHabits(ownerId: string, db: FuelUpLocalDb = getLocalDb()): Promise<number> {
  const habits = (await whereOwner(db.habits, ownerId)).filter((h) => h.is_default).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const first = new Map<string, LocalHabit>();
  let merged = 0;
  for (const habit of habits) {
    const key = `${habit.name.trim().toLowerCase()}|${habit.unit.toLowerCase()}`;
    const keeper = first.get(key);
    if (!keeper) { first.set(key, habit); continue; }
    await db.transaction('rw', db.habits, db.habitLogs, db.outbox, async () => {
      const all = await whereOwner(db.habitLogs, ownerId);
      const kept = new Map(all.filter((l) => l.habit_id === keeper.id).map((l) => [l.date, l]));
      const logs: LocalHabitLog[] = [];
      for (const log of all.filter((l) => l.habit_id === habit.id)) {
        const same = kept.get(log.date);
        if (same && same.value >= log.value) continue;
        logs.push({ ...log, id: same?.id ?? log.id, habit_id: keeper.id });
      }
      const moved = new Set(logs.map((l) => l.id));
      await db.habitLogs.bulkDelete(all.filter((l) => l.habit_id === habit.id && !moved.has(l.id)).map((l) => l.id));
      await db.habitLogs.bulkPut(logs);
      await db.habits.delete(habit.id);
      // Logs first: deleting the habit on the server deletes whatever still points at it.
      await enqueueRows(ownerId, [
        ...logs.map((log) => ({ entity: 'habitLog' as const, id: log.id, payload: { ...omitOwner(log) } })),
        { entity: 'habit', id: habit.id, operation: 'delete', payload: { id: habit.id } },
      ], db);
    });
    merged++;
  }
  return merged;
}
