import { describe, expect, it } from 'vitest';
import type { Exercise, ExerciseSet, Workout } from '@/lib/types';
import { bestsFrom, lastSets, muscleLoad, newRecords, platesPerSide } from './records';

let n = 0;
const set = (weight_kg: number | null, reps: number, extra: Partial<ExerciseSet> = {}): ExerciseSet => ({
  id: `s${n++}`, workout_exercise_id: 'we', set_number: 1, weight_kg, reps, duration_seconds: null, distance_km: null, is_warmup: false, is_pr: false, rpe: null, created_at: '', ...extra,
});
const workout = (date: string, exercise_id: string, sets: ExerciseSet[]): Workout => ({
  id: `w${n++}`, user_id: '', name: 'W', date, start_time: `${date}T10:00:00Z`, end_time: null, duration_minutes: 30, calories_burned: null, notes: '', created_at: '',
  exercises: [{ id: `we${n++}`, workout_id: '', exercise_id, sort_order: 0, notes: '', sets, created_at: '' }],
});

describe('records', () => {
  it('ranks by weight, then reps, and ignores warm-ups', () => {
    const best = bestsFrom([workout('2026-01-01', 'bench', [set(80, 5), set(80, 6), set(60, 12), set(200, 1, { is_warmup: true })])]).get('bench');
    expect(best).toMatchObject({ weight: 80, reps: 6, oneRepMax: 96 });
  });

  it('reports only real improvements on an exercise done before', () => {
    const before = [workout('2026-01-01', 'bench', [set(80, 5)])];
    expect(newRecords(workout('2026-01-08', 'bench', [set(80, 5)]), before)).toEqual([]);
    expect(newRecords(workout('2026-01-08', 'squat', [set(100, 5)]), before)).toEqual([]);
    expect(newRecords(workout('2026-01-08', 'bench', [set(82.5, 3)]), before)).toMatchObject([{ best: { weight: 82.5 }, previous: { weight: 80 } }]);
    const pullups = [workout('2026-01-01', 'pullup', [set(null, 8)])];
    expect(newRecords(workout('2026-01-08', 'pullup', [set(null, 9)]), pullups)).toMatchObject([{ best: { reps: 9 } }]);
  });

  it('finds the most recent session whatever order workouts load in', () => {
    const history = [workout('2026-01-08', 'bench', [set(85, 5)]), workout('2026-01-01', 'bench', [set(80, 5)])];
    expect(lastSets(history, 'bench')[0].weight_kg).toBe(85);
  });
});

describe('muscleLoad', () => {
  const bench = { id: 'bench', name: 'Bench Press', muscle_group: 'chest', primary_muscles: ['Chest'], secondary_muscles: ['Triceps'] } as Exercise;
  it('counts recent sets, half for supporting muscles, and remembers older sessions', () => {
    const load = muscleLoad([workout('2026-01-01', 'bench', [set(80, 5)]), workout('2026-01-08', 'bench', [set(80, 5), set(80, 5)])], [bench], '2026-01-05');
    expect(load.chest).toEqual({ sets: 2, lastDate: '2026-01-08' });
    expect(load.triceps).toEqual({ sets: 1, lastDate: '2026-01-08' });
    expect(muscleLoad([workout('2026-01-01', 'bench', [set(80, 5)])], [bench], '2026-01-05').chest).toEqual({ sets: 0, lastDate: '2026-01-01' });
  });
});

describe('platesPerSide', () => {
  it('loads heaviest first and admits what it cannot make', () => {
    expect(platesPerSide(20)).toEqual({ plates: [], missing: 0 });
    expect(platesPerSide(102.5)).toEqual({ plates: [25, 15, 1.25], missing: 0 });
    expect(platesPerSide(61)).toEqual({ plates: [20], missing: 1 });
  });
});
