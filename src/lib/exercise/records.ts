// Records and muscle load, derived from finished workouts. Nothing here is stored.
import { calculate1RM } from '@/lib/calculations/workout';
import type { Exercise, ExerciseSet, Workout } from '@/lib/types';
import { regionsForExercise, type MuscleRegionId } from './muscles';

/** Something was done: reps, time or distance. */
export const isFilled = (s: Pick<ExerciseSet, 'reps' | 'duration_seconds' | 'distance_km'>) => (s.reps ?? 0) > 0 || (s.duration_seconds ?? 0) > 0 || (s.distance_km ?? 0) > 0;
export const isWorkingSet = (s: ExerciseSet) => !s.is_warmup && isFilled(s);

/** What a set of this exercise is measured in. */
export type Measure = 'load' | 'time' | 'cardio';
export function measureOf(exercise: Pick<Exercise, 'name' | 'muscle_group'> | undefined): Measure {
  if (!exercise) return 'load';
  if (exercise.muscle_group === 'cardio') return 'cardio';
  return /\b(plank|hold|dead hang|wall sit|l-sit)\b/i.test(exercise.name) ? 'time' : 'load';
}

export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60), s = Math.round(seconds % 60);
  return m === 0 ? `${s} sec` : s === 0 ? `${m} min` : `${m}:${String(s).padStart(2, '0')}`;
}

/** One set in words: "60 × 8", "12", "45 sec", "25 min, 5.2 km". */
export function setText(s: ExerciseSet): string {
  const timed = [s.duration_seconds ? clock(s.duration_seconds) : null, s.distance_km ? `${s.distance_km} km` : null].filter(Boolean).join(', ');
  if (timed) return timed;
  return s.weight_kg ? `${s.weight_kg} × ${s.reps ?? 0}` : String(s.reps ?? 0);
}

export interface Best {
  exerciseId: string;
  /** Heaviest set, then most reps at that weight. 0 kg means bodyweight. */
  weight: number;
  reps: number;
  date: string;
  /** Best estimated one-rep max across all sets. */
  oneRepMax: number;
}

function better(a: { weight: number; reps: number }, b: Best): boolean {
  return a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);
}

export function bestsFrom(workouts: Workout[]): Map<string, Best> {
  const bests = new Map<string, Best>();
  for (const w of [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    for (const we of w.exercises) {
      for (const s of we.sets) {
        if (!isWorkingSet(s) || !s.reps) continue;
        const set = { weight: s.weight_kg ?? 0, reps: s.reps! };
        const best = bests.get(we.exercise_id);
        const oneRepMax = Math.max(best?.oneRepMax ?? 0, calculate1RM(set.weight, set.reps));
        if (!best || better(set, best)) bests.set(we.exercise_id, { ...set, exerciseId: we.exercise_id, date: w.date, oneRepMax });
        else best.oneRepMax = oneRepMax;
      }
    }
  }
  return bests;
}

export interface NewRecord { exerciseId: string; best: Best; previous: Best }

/** Exercises where this workout beat everything before it. A first time is not a record. */
export function newRecords(workout: Workout, before: Workout[]): NewRecord[] {
  const earlier = bestsFrom(before.filter((w) => w.id !== workout.id));
  return [...bestsFrom([workout]).values()].flatMap((best) => {
    const previous = earlier.get(best.exerciseId);
    return previous && better(best, previous) ? [{ exerciseId: best.exerciseId, best, previous }] : [];
  });
}

export interface RegionLoad { sets: number; lastDate: string | null }

/** Working sets per muscle. A supporting muscle counts for half a set. */
export function muscleLoad(workouts: Workout[], exercises: Exercise[], since: string): Partial<Record<MuscleRegionId, RegionLoad>> {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const load: Partial<Record<MuscleRegionId, RegionLoad>> = {};
  for (const w of workouts) {
    for (const we of w.exercises) {
      const exercise = byId.get(we.exercise_id) ?? we.exercise;
      const sets = we.sets.filter(isWorkingSet).length;
      if (!exercise || sets === 0) continue;
      const { primary, secondary } = regionsForExercise(exercise);
      for (const [ids, share] of [[primary, 1], [secondary, 0.5]] as const) {
        for (const id of ids) {
          const entry = (load[id] ??= { sets: 0, lastDate: null });
          if (w.date >= since) entry.sets += sets * share;
          if (!entry.lastDate || w.date > entry.lastDate) entry.lastDate = w.date;
        }
      }
    }
  }
  return load;
}

/** 0 to 1 for colouring: ten or more weekly sets is a full week for a muscle. */
export const FULL_WEEK_SETS = 10;

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Plates for one side of the bar, heaviest first, and any weight that can't be made. */
export function platesPerSide(total: number, bar = 20): { plates: number[]; missing: number } {
  let side = Math.round(((total - bar) / 2) * 1000) / 1000;
  if (!(side > 0)) return { plates: [], missing: 0 };
  const plates: number[] = [];
  for (const plate of PLATES) {
    while (side >= plate - 1e-6) {
      plates.push(plate);
      side -= plate;
    }
  }
  return { plates, missing: Math.round(side * 2 * 100) / 100 };
}

/** The working sets from the last time this exercise was done. */
export function lastSets(workouts: Workout[], exerciseId: string): ExerciseSet[] {
  let latest: { start: string; sets: ExerciseSet[] } | null = null;
  for (const w of workouts) {
    for (const we of w.exercises) {
      const sets = we.exercise_id === exerciseId ? we.sets.filter(isWorkingSet) : [];
      if (sets.length > 0 && (!latest || w.start_time > latest.start)) latest = { start: w.start_time, sets };
    }
  }
  return latest?.sets ?? [];
}
