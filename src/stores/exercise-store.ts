'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Exercise, Workout, WorkoutExercise, ExerciseSet } from '@/lib/types';
import { EXERCISE_DATABASE } from '@/lib/constants/exercise-database';
import { bestsFrom, isFilled, lastSets, measureOf } from '@/lib/exercise/records';
import { summarizeExerciseSessions, type SessionSummary } from '@/lib/exercise/progression';
import { generateId, toDateString } from '@/lib/utils';
import { calculateWorkoutDurationMinutes } from '@/lib/calculations/workout';
import { LOCAL_OWNER_ID, PERSIST_VERSION, STORAGE_KEYS } from '@/config/app';
import {
  listCustomExercises,
  listWorkouts,
  removeWorkout,
  saveCustomExercise,
  saveFinishedWorkout,
} from '@/lib/repositories/workout-repository';
import { writeThrough } from './write-through';

export interface PlannedExercise {
  exercise_id: string;
  sets: number;
  /** As written in the plan, e.g. "8-12". */
  reps: string;
}

interface ExerciseState {
  exercises: Exercise[];
  workouts: Workout[];
  activeWorkout: Workout | null;
  ownerId: string | null;
  ready: boolean;
  lastError: string | null;
  load: (ownerId: string) => Promise<void>;
  startWorkout: (name: string, plan?: PlannedExercise[]) => void;
  /** Open a finished workout to correct it, or a blank one for a day gone by. Saved with finishWorkout. */
  editWorkout: (workout?: Workout) => void;
  updateWorkout: (updates: Partial<Pick<Workout, 'name' | 'date' | 'duration_minutes' | 'notes'>>) => void;
  /** Saves ticked sets (or, if nothing was ticked, filled-in sets). Null when there is nothing to save. */
  finishWorkout: (minutes?: number) => Workout | null;
  /** Put a deleted workout back. */
  restoreWorkout: (workout: Workout) => void;
  removeWorkout: (id: string) => void;
  cancelWorkout: () => void;
  addExerciseToWorkout: (exerciseId: string) => void;
  addSetToExercise: (workoutExerciseId: string, set: Omit<ExerciseSet, 'id' | 'workout_exercise_id' | 'created_at'>) => void;
  updateSet: (workoutExerciseId: string, setId: string, updates: Partial<ExerciseSet>) => void;
  removeSet: (workoutExerciseId: string, setId: string) => void;
  removeExerciseFromWorkout: (workoutExerciseId: string) => void;
  getWorkoutsForDate: (date: string) => Workout[];
  getExerciseById: (id: string) => Exercise | undefined;
  /** Newest-first usable session summaries for one exercise (read-only). */
  getExerciseSessions: (exerciseId: string) => SessionSummary[];
  /** True when the active workout already contains this exercise (dup guard). */
  hasExerciseInWorkout: (exerciseId: string) => boolean;
  addCustomExercise: (exercise: Omit<Exercise, 'id' | 'created_at' | 'created_by'>) => Exercise;
}

/** The same time of day on another date. */
function onDate(iso: string, date: string): string {
  const time = new Date(iso), [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, time.getHours(), time.getMinutes()).toISOString();
}

const initExercises = (): Exercise[] =>
  EXERCISE_DATABASE.map((e, i) => ({ ...e, id: `ex-${i}`, created_at: new Date().toISOString(), created_by: null }));

export const useExerciseStore = create<ExerciseState>()(
  persist(
    (set, get) => ({
      exercises: initExercises(),
      workouts: [],
      activeWorkout: null,
      ownerId: null,
      ready: false,
      lastError: null,

      load: async (ownerId) => {
        set({ ownerId });
        try {
          const [customs, workouts] = await Promise.all([
            listCustomExercises(ownerId),
            listWorkouts(ownerId),
          ]);
          set({ exercises: [...initExercises(), ...customs], workouts, ready: true, lastError: null });
        } catch (error) {
          set({ ready: true, lastError: error instanceof Error ? error.message : 'Unable to load your workouts.' });
        }
      },

      startWorkout: (name, plan = []) => {
        const now = new Date().toISOString();
        const id = generateId();
        const { workouts, exercises } = get();
        const planned = plan.flatMap((p, order): WorkoutExercise[] => {
          const exercise = exercises.find((e) => e.id === p.exercise_id);
          if (!exercise) return [];
          const weId = generateId();
          // Start from what was lifted last time; the plan supplies the rest.
          const last = lastSets(workouts, p.exercise_id);
          const load = measureOf(exercise) === 'load';
          const sets = Array.from({ length: Math.max(1, p.sets) }, (_, i): ExerciseSet => {
            const previous = last[i] ?? last[last.length - 1];
            return {
              id: generateId(), workout_exercise_id: weId, set_number: i + 1,
              weight_kg: previous?.weight_kg ?? null, reps: previous?.reps ?? (load ? parseInt(p.reps) || null : null),
              duration_seconds: previous?.duration_seconds ?? null, distance_km: previous?.distance_km ?? null, is_warmup: false, is_pr: false, rpe: null, created_at: now,
            };
          });
          return [{ id: weId, workout_id: id, exercise_id: exercise.id, exercise, sort_order: order, notes: '', sets, created_at: now }];
        });
        set({
          activeWorkout: {
            id,
            user_id: LOCAL_OWNER_ID,
            name,
            date: toDateString(),
            start_time: now,
            end_time: null,
            duration_minutes: null,
            calories_burned: null,
            notes: '',
            exercises: planned,
            created_at: now,
          },
        });
      },

      editWorkout: (workout) => {
        const now = new Date();
        const base: Workout = workout ?? {
          id: generateId(), user_id: LOCAL_OWNER_ID, name: 'Workout', date: toDateString(new Date(now.getTime() - 86_400_000)), start_time: now.toISOString(),
          end_time: null, duration_minutes: 45, calories_burned: null, notes: '', exercises: [], created_at: now.toISOString(),
        };
        set({ activeWorkout: { ...base, editing: true, exercises: base.exercises.map((we) => ({ ...we, sets: we.sets.map((st) => ({ ...st, done: true })) })) } });
      },

      updateWorkout: (updates) => set((s) => (s.activeWorkout ? { activeWorkout: { ...s.activeWorkout, ...updates } } : s)),

      finishWorkout: (minutes) => {
        const active = get().activeWorkout;
        if (!active) return null;
        const now = new Date().toISOString();
        // A corrected workout keeps its time of day, on whichever date it was moved to.
        const start = active.editing ? onDate(active.start_time, active.date) : active.start_time;
        const duration = active.editing ? active.duration_minutes : minutes ?? calculateWorkoutDurationMinutes(start, now);
        const ticked = active.exercises.some((we) => we.sets.some((st) => st.done));
        const before = bestsFrom(get().workouts.filter((w) => w.id !== active.id && (!active.editing || w.start_time < start)));
        const exercises = active.exercises.flatMap((we, sort_order) => {
          const best = before.get(we.exercise_id);
          const sets = we.sets
            .filter((st) => (ticked ? st.done : true) && isFilled(st))
            .map((st, i): ExerciseSet => {
              const saved = { ...st };
              delete saved.done;
              const weight = st.weight_kg ?? 0, reps = st.reps ?? 0;
              return { ...saved, set_number: i + 1, is_pr: !!best && !st.is_warmup && reps > 0 && (weight > best.weight || (weight === best.weight && reps > best.reps)) };
            });
          return sets.length > 0 ? [{ ...we, sets, sort_order }] : [];
        });
        if (exercises.length === 0) return null;
        const finished: Workout = {
          id: active.id, user_id: active.user_id, name: active.name.trim() || 'Workout', date: active.date, start_time: start, calories_burned: active.calories_burned,
          notes: active.notes, created_at: active.created_at, exercises, duration_minutes: duration,
          end_time: duration === null ? now : new Date(new Date(start).getTime() + duration * 60_000).toISOString(),
        };
        set({ activeWorkout: null });
        get().restoreWorkout(finished);
        return finished;
      },

      restoreWorkout: (workout) => {
        set((s) => ({ workouts: [...s.workouts.filter((w) => w.id !== workout.id), workout] }));
        const ownerId = get().ownerId;
        if (ownerId) {
          const setsByExercise = Object.fromEntries(workout.exercises.map((we) => [we.id, we.sets]));
          writeThrough(saveFinishedWorkout(ownerId, { workout, exercises: workout.exercises, setsByExercise }), 'workout', (message) => set({ lastError: message }));
        }
      },

      removeWorkout: (id) => {
        set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) }));
        const ownerId = get().ownerId;
        if (ownerId) writeThrough(removeWorkout(ownerId, id), 'workout', (message) => set({ lastError: message }));
      },

      cancelWorkout: () => set({ activeWorkout: null }),

      addExerciseToWorkout: (exerciseId) => {
        set((s) => {
          if (!s.activeWorkout) return s;
          // Wiki MVP: adding twice (double-tap, re-open) must not duplicate.
          if (s.activeWorkout.exercises.some((we) => we.exercise_id === exerciseId)) return s;
          const exercise = s.exercises.find((e) => e.id === exerciseId);
          const weId = generateId(), created_at = new Date().toISOString();
          // What was done last time, ready to change; one blank set the first time.
          const last = lastSets(s.workouts, exerciseId);
          const sets = (last.length > 0 ? last : [null]).map((previous, i): ExerciseSet => ({
            id: generateId(), workout_exercise_id: weId, set_number: i + 1, weight_kg: previous?.weight_kg ?? null, reps: previous?.reps ?? null,
            duration_seconds: previous?.duration_seconds ?? null, distance_km: previous?.distance_km ?? null, is_warmup: false, is_pr: false, rpe: null, created_at,
          }));
          const we: WorkoutExercise = {
            id: weId,
            workout_id: s.activeWorkout.id,
            exercise_id: exerciseId,
            exercise,
            sort_order: s.activeWorkout.exercises.length,
            notes: '',
            sets,
            created_at,
          };
          return { activeWorkout: { ...s.activeWorkout, exercises: [...s.activeWorkout.exercises, we] } };
        });
      },

      addSetToExercise: (workoutExerciseId, setData) => {
        set((s) => {
          if (!s.activeWorkout) return s;
          const exercises = s.activeWorkout.exercises.map((we) => {
            if (we.id !== workoutExerciseId) return we;
            const newSet: ExerciseSet = {
              ...setData,
              id: generateId(),
              workout_exercise_id: workoutExerciseId,
              created_at: new Date().toISOString(),
            };
            // Warm-ups come first.
            const at = newSet.is_warmup ? we.sets.filter((st) => st.is_warmup).length : we.sets.length;
            return { ...we, sets: [...we.sets.slice(0, at), newSet, ...we.sets.slice(at)].map((st, i) => ({ ...st, set_number: i + 1 })) };
          });
          return { activeWorkout: { ...s.activeWorkout, exercises } };
        });
      },

      updateSet: (workoutExerciseId, setId, updates) => {
        set((s) => {
          if (!s.activeWorkout) return s;
          const exercises = s.activeWorkout.exercises.map((we) => {
            if (we.id !== workoutExerciseId) return we;
            return { ...we, sets: we.sets.map((st) => (st.id === setId ? { ...st, ...updates } : st)) };
          });
          return { activeWorkout: { ...s.activeWorkout, exercises } };
        });
      },

      removeSet: (workoutExerciseId, setId) => {
        set((s) => {
          if (!s.activeWorkout) return s;
          const exercises = s.activeWorkout.exercises.map((we) => {
            if (we.id !== workoutExerciseId) return we;
            return { ...we, sets: we.sets.filter((st) => st.id !== setId) };
          });
          return { activeWorkout: { ...s.activeWorkout, exercises } };
        });
      },

      removeExerciseFromWorkout: (workoutExerciseId) => {
        set((s) => {
          if (!s.activeWorkout) return s;
          return {
            activeWorkout: {
              ...s.activeWorkout,
              exercises: s.activeWorkout.exercises.filter((we) => we.id !== workoutExerciseId),
            },
          };
        });
      },

      getWorkoutsForDate: (date) => get().workouts.filter((w) => w.date === date),

      getExerciseSessions: (exerciseId) => summarizeExerciseSessions(get().workouts, exerciseId),

      getExerciseById: (id) => get().exercises.find((e) => e.id === id),

      hasExerciseInWorkout: (exerciseId) =>
        get().activeWorkout?.exercises.some((we) => we.exercise_id === exerciseId) ?? false,

      addCustomExercise: (exercise) => {
        const newEx: Exercise = {
          ...exercise,
          id: generateId(),
          created_at: new Date().toISOString(),
          created_by: null,
        };
        set((s) => ({ exercises: [...s.exercises, newEx] }));
        const ownerId = get().ownerId;
        if (ownerId) {
          writeThrough(saveCustomExercise(ownerId, newEx), 'exercise', (message) =>
            set({ lastError: message })
          );
        }
        return newEx;
      },
    }),
    {
      name: STORAGE_KEYS.exercise,
      version: PERSIST_VERSION,
      // Finished workouts + custom exercises live in IndexedDB; only the
      // in-progress draft (pure UI state) stays in localStorage.
      partialize: (s) => ({ activeWorkout: s.activeWorkout }),
    }
  )
);
