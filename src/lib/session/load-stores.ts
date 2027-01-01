'use client';
import { heightOf } from '@/lib/calculations/targets';
import { logger } from '@/lib/logger/logger';
import { useCalorieStore } from '@/stores/calorie-store';
import { useEnergyStore } from '@/stores/energy-store';
import { useExerciseStore } from '@/stores/exercise-store';
import { useHabitStore } from '@/stores/habit-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { useProfileStore } from '@/stores/profile-store';
import { useRecipeStore } from '@/stores/recipe-store';
import { useWorkoutPlannerStore } from '@/stores/workout-planner-store';

/** Every store that mirrors IndexedDB. Use this, not a hand-written list: one left out shows, then saves, stale data. */
export async function loadAllStores(ownerId: string): Promise<void> {
  const results = await Promise.allSettled(
    [useProfileStore, useMetricsStore, useHabitStore, useExerciseStore, useWorkoutPlannerStore, useCalorieStore, useRecipeStore].map((store) => store.getState().load(ownerId))
  );
  // Height used to live only on weigh-ins, so deleting them lost it.
  const { profile, setProfile } = useProfileStore.getState();
  const height = profile && !profile.height_cm ? heightOf(profile, useMetricsStore.getState().metrics) : null;
  if (height) setProfile({ height_cm: height });
  await useEnergyStore.getState().load(ownerId); // derived from the others
  for (const r of results) if (r.status === 'rejected') logger.error('Domain store load failed', {});
}
