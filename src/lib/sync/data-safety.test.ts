// What people lose when sync is wrong. Real client code, real server code, fake database.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeDb } from '@/test/fake-prisma';
import { metric, testDb } from '@/test/idb-harness';
import type { FuelUpLocalDb } from '@/lib/db/local-db';
import { carryOverDeviceDataToUser, mergeDuplicateHabits } from '@/lib/migration/carryover';
import { buildBackupSnapshot, parseBackupFile } from '@/lib/backup/backup';
import { createHabit, listAllHabitLogs, listHabits, upsertHabitLog } from '@/lib/repositories/habit-repository';
import { addFoodLog, listAllFoodLogs, listCustomFoods } from '@/lib/repositories/nutrition-repository';
import { getProfile, saveProfile } from '@/lib/repositories/profile-repository';
import { listWorkouts, saveFinishedWorkout } from '@/lib/repositories/workout-repository';
import { applyPullResponse } from './pull-apply';
import { applyPushEvents } from './server/apply-push';
import { collectPullChanges } from './server/collect-pull';
import type { SyncPushEvent } from './sync-contracts';

const DEVICE = 'local:phone';
const now = () => new Date().toISOString();
let local: FuelUpLocalDb;
let server: FakeDb;

const profile = (over = {}) => ({
  id: 'p', full_name: '', email: '', date_of_birth: '1998-01-01', gender: 'female' as const, activity_level: 'moderately_active' as const, goal: 'cut' as const, unit_system: 'metric' as const, height_cm: 168,
  daily_calorie_target: 1750, protein_target_g: 130, carbs_target_g: 180, fat_target_g: 50, target_rate_kg_per_week: null, target_source: 'initial' as const, created_at: now(), updated_at: now(), ...over,
});
const foodLog = (id: string, over = {}) => ({ id, user_id: '', food_item_id: 'food-0', food_name: 'Chicken', date: '2026-12-30', meal_type: 'lunch' as const, servings: 1, calories: 165, protein_g: 31, carbs_g: 0, fat_g: 4, notes: '', created_at: now(), ...over });
const habit = (id: string, created: string, over = {}) => ({ id, user_id: '', name: 'Water', icon: 'x', color: '#000', target_value: 8, unit: 'glasses', frequency: 'daily' as const, is_default: true, is_active: true, sort_order: 2, created_at: created, updated_at: created, ...over });
const habitLog = (id: string, habit_id: string, date: string, value: number) => ({ id, habit_id, user_id: '', date, value, completed: value >= 8, notes: '', created_at: now() });
const event = (entity: string, operation: string, payload: { id: string } & Record<string, unknown>) => ({ mutationId: `${entity}-${operation}-${payload.id}-${Math.random()}`, entity, entityId: payload.id, operation, payload }) as SyncPushEvent;
/** What /api/me creates on first sign-in: defaults nobody chose. */
const signUp = (id: string) => server.user.create({ data: { id, email: `${id}@x.test`, name: null, gender: null, goal: 'recomp', dailyCalorieTarget: 2000, proteinTargetG: 150, carbsTargetG: 200, fatTargetG: 65 } });

async function push(owner: string, db = local) {
  const events = await db.outbox.where('[ownerId+status]').equals([owner, 'pending']).sortBy('createdAt');
  const results = await applyPushEvents(owner, events.map((e) => ({ mutationId: e.id, entity: e.entity, entityId: e.entityId, operation: e.operation, payload: e.payload })), server as never);
  await db.outbox.bulkDelete(events.map((e) => e.id));
  return results;
}
async function pull(owner: string, db = local) {
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const response = await collectPullChanges(owner, cursor, server as never);
    await applyPullResponse(owner, JSON.parse(JSON.stringify(response)), db);
    cursor = response.cursor;
    if (!response.hasMore) return;
  }
  throw new Error('never caught up');
}

beforeEach(async () => {
  local = await testDb();
  server = createFakeDb();
});

describe('other people’s data', () => {
  it('cannot be claimed, deleted or written to through shared foods', async () => {
    await signUp('victim'); await signUp('attacker');
    await applyPushEvents('victim', [event('foodLog', 'upsert', foodLog('v1'))], server as never);
    await applyPushEvents('attacker', [
      event('foodItem', 'upsert', { id: 'food-0', name: 'Mine', serving_size: 1, serving_unit: 'g', calories_per_serving: 1, protein_g: 0, carbs_g: 0, fat_g: 0, is_custom: true }),
      event('foodItem', 'delete', { id: 'food-0' }),
      event('foodLog', 'upsert', { ...foodLog('a1', { food_item_id: 'spam' }), foodSnapshot: { name: 'visit evil.example' } }),
    ], server as never);
    await pull('victim');
    expect((await listAllFoodLogs('victim', local)).map((l) => l.id)).toEqual(['v1']);
    expect(await listCustomFoods('victim', local)).toEqual([]);
  });

  it('cannot be reached through a known workout exercise or set id', async () => {
    const workout = (id: string, we: string, set: string) => ({ id, name: 'Push', date: '2026-12-30', start_time: now(), exercises: [{ id: we, exercise_id: 'ex-0', sets: [{ id: set, set_number: 1, reps: 5, weight_kg: 50 }] }] });
    await applyPushEvents('victim', [event('workout', 'upsert', workout('w1', 'we1', 's1'))], server as never);
    const results = await applyPushEvents('attacker', [event('workout', 'upsert', workout('w2', 'we1', 's2')), event('workout', 'upsert', workout('w3', 'we3', 's1'))], server as never);
    expect(results.map((r) => r.status)).toEqual(['conflict', 'conflict']);
    expect(server.exerciseSet.rows.get('s1')).toMatchObject({ workoutExerciseId: 'we1', weightKg: 50 });
  });
});

describe('signing in with data on the phone', () => {
  it('uploads it, and keeps the targets you set up', async () => {
    await signUp('U');
    await saveProfile(DEVICE, profile(), local);
    await addFoodLog(DEVICE, foodLog('l1'), local);
    await carryOverDeviceDataToUser(DEVICE, 'U', local);
    expect((await push('U')).every((r) => r.status === 'ok')).toBe(true);
    await pull('U');
    expect(await getProfile('U', local)).toMatchObject({ daily_calorie_target: 1750, goal: 'cut', height_cm: 168 });
    expect(server.foodLog.rows.get('l1')).toMatchObject({ userId: 'U' });
    // Logged while signed out later: joins on the next sign-in too.
    await addFoodLog(DEVICE, foodLog('l2'), local);
    await carryOverDeviceDataToUser(DEVICE, 'U', local);
    await push('U');
    expect(server.foodLog.rows.has('l2')).toBe(true);
  });

  it('queues nothing while signed out, so saving stays fast', async () => {
    await addFoodLog(DEVICE, foodLog('l1'), local);
    expect(await local.outbox.count()).toBe(0);
  });

  it('never replaces a profile already set up on another device', async () => {
    await signUp('U');
    await saveProfile('U', profile({ daily_calorie_target: 2400 }), local);
    await push('U');
    local = await testDb();
    await saveProfile(DEVICE, profile({ daily_calorie_target: 1500 }), local);
    await carryOverDeviceDataToUser(DEVICE, 'U', local);
    await push('U'); await pull('U');
    expect((await getProfile('U', local))?.daily_calorie_target).toBe(2400);
  });

  it('does not apply sign-up defaults nobody chose', async () => {
    await signUp('U');
    await pull('U');
    expect(await getProfile('U', local)).toBeNull();
  });

  it('folds two devices’ starter habits into one, keeping the better day', async () => {
    await createHabit('U', habit('old', '2026-01-01T00:00:00Z'), local);
    await createHabit('U', habit('new', '2026-06-01T00:00:00Z'), local);
    await upsertHabitLog('U', habitLog('a', 'old', '2026-12-29', 3), local);
    await upsertHabitLog('U', habitLog('b', 'new', '2026-12-29', 8), local);
    await upsertHabitLog('U', habitLog('c', 'new', '2026-12-30', 5), local);
    expect(await mergeDuplicateHabits('U', local)).toBe(1);
    expect((await listHabits('U', local)).map((h) => h.id)).toEqual(['old']);
    expect((await listAllHabitLogs('U', local)).map((l) => [l.habit_id, l.date, l.value])).toEqual([['old', '2026-12-29', 8], ['old', '2026-12-30', 5]]);
    await push('U');
    expect([...server.habitLog.rows.values()].map((l) => l.value).sort()).toEqual([5, 8]);
  });
});

describe('a new device', () => {
  it('gets all of a long history, even when another table has newer rows', async () => {
    for (let i = 0; i < 450; i++) await server.foodLog.create({ data: { id: `l${i}`, userId: 'U', date: '2026-01-01', mealType: 'lunch', updatedAt: new Date(Date.UTC(2026, 0, 1, 0, Math.floor(i / 3))) } });
    await server.habit.create({ data: { id: 'h', userId: 'U', name: 'Read', updatedAt: new Date(Date.UTC(2026, 5, 1)) } });
    await pull('U');
    expect(await listAllFoodLogs('U', local)).toHaveLength(450);
  });

  it('keeps effort, records, distance and habit order', async () => {
    const workout = { id: 'w', user_id: 'U', name: 'Run', date: '2026-12-30', start_time: now(), end_time: now(), duration_minutes: 30, calories_burned: null, notes: '', exercises: [], created_at: now() };
    const set = { id: 's', workout_exercise_id: 'we', set_number: 1, weight_kg: 60, reps: 8, rpe: 9, is_pr: true, is_warmup: false, duration_seconds: 1500, distance_km: 5.2, created_at: now() };
    await saveFinishedWorkout('U', { workout, exercises: [{ id: 'we', workout_id: 'w', exercise_id: 'ex-0', sort_order: 0, notes: '', sets: [set], created_at: now() }], setsByExercise: {} }, local);
    await createHabit('U', habit('h', now()), local);
    await push('U');
    const sets = server.exerciseSet.rows.get('s')!;
    await applyPullResponse('U', JSON.parse(JSON.stringify({ cursor: now(), hasMore: false, deletions: [], changes: { workout: [{ row: { ...server.workout.rows.get('w'), exercises: [{ ...server.workoutExercise.rows.get('we'), sets: [sets] }] }, updatedAt: now() }], habit: [{ row: server.habit.rows.get('h'), updatedAt: now() }] } })), local);
    expect((await listWorkouts('U', local))[0].exercises[0].sets[0]).toMatchObject({ rpe: 9, is_pr: true, distance_km: 5.2 });
    expect((await listHabits('U', local))[0]).toMatchObject({ is_default: true, sort_order: 2 });
  });
});

describe('edits', () => {
  it('drop removed sets on the server as well', async () => {
    const graph = (sets: string[]) => ({ id: 'w', name: 'Push', date: '2026-12-30', start_time: now(), exercises: [{ id: 'we', exercise_id: 'ex-0', sets: sets.map((id, i) => ({ id, set_number: i + 1, reps: 5, weight_kg: 50 })) }] });
    await applyPushEvents('U', [event('workout', 'upsert', graph(['s1', 's2']))], server as never);
    await applyPushEvents('U', [event('workout', 'upsert', graph(['s2']))], server as never);
    expect([...server.exerciseSet.rows.keys()]).toEqual(['s2']);
  });

  it('from two devices on one day keep both sets of measurements', async () => {
    await applyPushEvents('U', [event('bodyMetric', 'upsert', metric({ id: 'm1', waist_cm: 80 }))], server as never);
    await applyPushEvents('U', [event('bodyMetric', 'upsert', metric({ id: 'm2', weight_kg: 71, arms_cm: 33 }))], server as never);
    expect([...server.bodyMetric.rows.values()]).toMatchObject([{ weightKg: 71, waistCm: 80, armsCm: 33 }]);
  });

  it('reach the server when the profile has no name or a low target', async () => {
    await signUp('U');
    await saveProfile('U', profile({ daily_calorie_target: 700 }), local);
    expect((await push('U')).map((r) => r.status)).toEqual(['ok']);
  });
});

describe('export', () => {
  it('always produces a file that can be restored', async () => {
    await saveProfile(DEVICE, profile({ daily_calorie_target: 700 }), local);
    await addFoodLog(DEVICE, foodLog('l', { food_name: 'x'.repeat(300) }), local);
    await local.bodyMetrics.put({ ...metric({ id: 'm', height_cm: 0 }), ownerId: DEVICE } as never);
    await local.workouts.put({ id: 'w', ownerId: DEVICE, user_id: '', name: 'Left open', date: '2026-12-30', start_time: now(), end_time: now(), duration_minutes: 1800, calories_burned: null, notes: '', exercises: [], created_at: now() } as never);
    const parsed = parseBackupFile(JSON.stringify(await buildBackupSnapshot(DEVICE, local)));
    expect(parsed).toMatchObject({ ok: true, dropped: 0 });
    if (parsed.ok) expect([parsed.envelope.data.foodLogs.length, parsed.envelope.data.workouts.length, parsed.envelope.data.bodyMetrics.length]).toEqual([1, 1, 1]);
  });
});
