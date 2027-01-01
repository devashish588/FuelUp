import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { testDb } from '@/test/idb-harness';
import { createFakeDb } from '@/test/fake-prisma';
import type { LocalWeeklyPlan } from '@/lib/db/local-entities';
import { applyPullResponse } from '@/lib/sync/pull-apply';
import { applyPushEvents } from '@/lib/sync/server/apply-push';
import { collectPullChanges } from '@/lib/sync/server/collect-pull';
import { listWorkouts, saveFinishedWorkout, saveWeeklyPlan, seedPlanSync, weeklyPlanSyncId } from './workout-repository';

const OWNER = 'user_1';
const bench = { id: 'e1', exercise_id: 'ex-1', exercise_name: 'Bench Press', sets: 3, reps: '8-12', notes: '' };
const pr = (id: string) => ({ id, exercise_id: 'ex-1', exercise_name: 'Bench Press', weight_kg: 80, reps: 5, date: '2026-01-01', notes: '' });
const plan = (days: LocalWeeklyPlan['days'], prs: LocalWeeklyPlan['prs'] = []): LocalWeeklyPlan => ({ ownerId: OWNER, days, prs, updatedAt: '2026-01-01T00:00:00.000Z' });
const pull = (days: unknown, prs: unknown = []) => ({
  cursor: '2026-02-01T00:00:00.000Z',
  hasMore: false,
  deletions: [],
  changes: { weeklyPlan: [{ row: { id: weeklyPlanSyncId(OWNER), days, prs }, updatedAt: '2026-02-01T00:00:00.000Z' }] },
});

describe('weekly plan sync', () => {
  it('queues an edited plan, but never the untouched starter plan', async () => {
    const db = await testDb();
    await saveWeeklyPlan(OWNER, plan([]), db, { sync: false });
    expect(await db.outbox.count()).toBe(0);
    await saveWeeklyPlan(OWNER, plan([{ day: 'monday', label: 'Push', exercises: [bench] }]), db);
    expect(await db.outbox.toArray()).toMatchObject([{ entity: 'weeklyPlan', entityId: `plan-${OWNER}` }]);
  });

  it('merges a pre-sync local plan instead of overwriting it, then pushes it once', async () => {
    const db = await testDb();
    await db.weeklyPlans.put(plan([{ day: 'monday', label: 'Push', exercises: [bench] }, { day: 'tuesday', label: 'Pull', exercises: [] }], [pr('local')]));
    await applyPullResponse(OWNER, pull([{ day: 'monday', label: 'Rest', exercises: [] }, { day: 'tuesday', label: 'Legs', exercises: [bench] }], [pr('cloud')]), db);
    const merged = await db.weeklyPlans.get(OWNER);
    expect(merged?.days.map((d) => [d.day, d.label, d.exercises.length])).toEqual([['monday', 'Push', 1], ['tuesday', 'Legs', 1]]);
    expect(merged?.prs.map((p) => p.id).sort()).toEqual(['cloud', 'local']);
    expect(await seedPlanSync(OWNER, db)).toBe(true);
    expect(await seedPlanSync(OWNER, db)).toBe(false);
  });

  it('takes the cloud plan as-is once synced, so a cleared day stays cleared', async () => {
    const db = await testDb();
    await saveWeeklyPlan(OWNER, plan([{ day: 'monday', label: 'Push', exercises: [bench] }]), db);
    await db.outbox.clear();
    await applyPullResponse(OWNER, pull([{ day: 'monday', label: 'Push', exercises: [] }]), db);
    expect((await db.weeklyPlans.get(OWNER))?.days[0].exercises).toEqual([]);
  });
});

describe('workout history order', () => {
  it('returns sets and exercises in the order they were done', async () => {
    const db = await testDb();
    const base = { created_at: '2026-01-01T00:00:00.000Z' };
    const set = (id: string, n: number) => ({ ...base, id, workout_exercise_id: 'we', set_number: n, weight_kg: n * 10, reps: 5, duration_seconds: null, distance_km: null, is_warmup: false, is_pr: false, rpe: null });
    const we = (id: string, order: number, sets = [] as ReturnType<typeof set>[]) => ({ ...base, id, workout_id: 'w', exercise_id: id, sort_order: order, notes: '', sets });
    // Ids sort the opposite way round to the real order.
    const exercises = [we('z', 0, [set('c', 1), set('b', 2), set('a', 3)]), we('y', 1)];
    const workout = { ...base, id: 'w', user_id: '', name: 'Push', date: '2026-01-01', start_time: base.created_at, end_time: null, duration_minutes: 1, calories_burned: null, notes: '', exercises };
    await saveFinishedWorkout(OWNER, { workout, exercises, setsByExercise: {} }, db);
    const [loaded] = await listWorkouts(OWNER, db);
    expect(loaded.exercises.map((e) => e.id)).toEqual(['z', 'y']);
    expect(loaded.exercises[0].sets.map((s) => s.set_number)).toEqual([1, 2, 3]);
  });
});

describe('weekly plan on the server', () => {
  it('stores the plan under the signed-in user, whatever id the client sends', async () => {
    const fake = createFakeDb();
    const prisma = fake as unknown as PrismaClient;
    for (const id of ['user_1', 'user_2']) fake.user.rows.set(id, { id, email: `${id}@x.test`, updatedAt: new Date() });
    const payload = { id: 'plan-user_2', days: [{ day: 'monday', label: 'Push', exercises: [bench] }], prs: [] };
    const [result] = await applyPushEvents('user_1', [{ mutationId: 'm1', entity: 'weeklyPlan', entityId: 'plan-user_2', operation: 'upsert', payload }], prisma);
    expect(result.status).toBe('ok');
    expect((await collectPullChanges('user_2', null, prisma)).changes.weeklyPlan).toBeUndefined();
    expect((await collectPullChanges('user_1', null, prisma)).changes.weeklyPlan?.[0].row).toMatchObject({ id: 'plan-user_1', days: payload.days });
  });
});
