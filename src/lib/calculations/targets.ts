// New daily targets when someone changes their goal or activity.
import type { BodyMetric, Profile } from '@/lib/types';
import { calculateAge } from '@/lib/utils';
import type { EnergyState } from './analytics';
import { ADULT_AGE, calculateAdaptiveTarget } from './energy';
import { calculateMacroTargets, generateRecommendation } from './nutrition';

export type Targets = Pick<Profile, 'daily_calorie_target' | 'protein_target_g' | 'carbs_target_g' | 'fat_target_g' | 'target_source'>;

/** Height lives on the profile; older data only has it on weigh-ins. */
export function heightOf(profile: Pick<Profile, 'height_cm'> | null, metrics: BodyMetric[]): number | null {
  if (profile?.height_cm) return profile.height_cm;
  return [...metrics].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.height_cm > 0)?.height_cm ?? null;
}

/** Uses the measured burn when there is one, otherwise the starting formula. Null without a height and weight. */
export function targetsFor(profile: Profile, metrics: BodyMetric[], energy: EnergyState | null): Targets | null {
  const latest = [...metrics].sort((a, b) => b.date.localeCompare(a.date))[0];
  const height = heightOf(profile, metrics);
  if (!latest || !height) return null;
  const age = calculateAge(profile.date_of_birth);
  if (energy?.maintenance) {
    const { target } = calculateAdaptiveTarget(energy.maintenance.estimate, age < ADULT_AGE ? 'maintain' : profile.goal, profile.target_rate_kg_per_week);
    const macros = calculateMacroTargets(target, latest.weight_kg, profile.goal, height);
    return { daily_calorie_target: target, protein_target_g: macros.protein_g, carbs_target_g: macros.carbs_g, fat_target_g: macros.fat_g, target_source: 'adaptive' };
  }
  const rec = generateRecommendation({ weight_kg: latest.weight_kg, height_cm: height, age, gender: profile.gender, activity_level: profile.activity_level, body_fat_percentage: null }, profile.goal);
  return { daily_calorie_target: rec.daily_calories, protein_target_g: rec.protein_g, carbs_target_g: rec.carbs_g, fat_target_g: rec.fat_g, target_source: 'initial' };
}
