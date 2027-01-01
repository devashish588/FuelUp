// Numbers people see every day, each once wrong.
import { describe, expect, it } from 'vitest';
import { parseDecimal } from '@/components/ui/number-field';
import { COMMON_FOODS } from '@/lib/constants/common-foods';
import { FOOD_DATABASE } from '@/lib/constants/food-database';
import { getProgressionGuidance, weightStep } from '@/lib/exercise/progression';
import { measureOf, platesPerSide, setText } from '@/lib/exercise/records';
import { searchFoods } from '@/lib/nutrition/food-search';
import { foodFromProduct, searchOnline } from '@/lib/nutrition/open-food-facts';
import type { BodyMetric, FoodItem, FoodLog, Profile } from '@/lib/types';
import { deriveEnergyState } from './analytics';
import { calculateMacroTargets, calculateNutritionForQuantity, generateRecommendation } from './nutrition';
import { availableUnitsFor, convertQuantity } from './quantity';
import { targetsFor } from './targets';

const FOODS = [...FOOD_DATABASE, ...COMMON_FOODS].map((f, i) => ({ ...f, id: `food-${i}`, created_at: '', created_by: null })) as FoodItem[];
const kcal = (food: FoodItem, n: number, unit: Parameters<typeof convertQuantity>[2]) => { const r = calculateNutritionForQuantity(food, n, unit); return r.ok ? r.nutrition.calories : NaN; };
const person = { weight_kg: 70, height_cm: 170, age: 30, gender: 'female' as const, activity_level: 'moderately_active' as const, body_fat_percentage: null };
const profile = (over: Partial<Profile> = {}): Profile => ({ id: 'p', full_name: '', email: '', date_of_birth: '1996-01-01', gender: 'female', activity_level: 'moderately_active', goal: 'maintain', unit_system: 'metric', height_cm: 170, daily_calorie_target: 2000, protein_target_g: 100, carbs_target_g: 200, fat_target_g: 60, target_rate_kg_per_week: null, target_source: 'initial', created_at: '', updated_at: '', ...over });

describe('changing unit', () => {
  it('never changes how much food there is, for any built-in food', () => {
    for (const food of FOODS) {
      const [first, ...others] = availableUnitsFor(food);
      for (const unit of others) {
        const same = convertQuantity(food, 100, first, unit)!;
        expect(kcal(food, same, unit), `${food.name} ${first} to ${unit}`).toBeCloseTo(kcal(food, 100, first), 0);
      }
    }
  });
  it('offers no "serving" that means 100 g', () => {
    for (const food of FOODS.filter((f) => f.serving_unit === 'g' || f.serving_unit === 'ml')) expect(availableUnitsFor(food)).not.toContain('serving');
  });
});

it('reads a comma as a decimal point', () => {
  expect(['72,5', '72.5', ' 72 ', '', '7,2,5', 'abc'].map(parseDecimal)).toEqual([72.5, 72.5, 72, null, null, null]);
});

describe('targets', () => {
  it('keep protein realistic at any weight', () => {
    for (let kg = 40; kg <= 400; kg += 10) for (const goal of ['cut', 'bulk', 'recomp', 'maintain'] as const) {
      const t = calculateMacroTargets(2000, kg, goal, 165);
      expect(t.protein_g).toBeLessThanOrEqual(200);
      expect(Math.abs(t.protein_g * 4 + t.carbs_g * 4 + t.fat_g * 9 - 2000)).toBeLessThan(10);
    }
    expect(calculateMacroTargets(1900, 130, 'cut', 165).protein_g).toBeLessThan(200);
  });
  it('set no deficit or surplus under 18', () => {
    for (const weight_kg of [40, 70]) {
      const rec = generateRecommendation({ ...person, age: 13, height_cm: 155, weight_kg }, 'cut');
      expect(rec.daily_calories).toBe(Math.max(rec.tdee, 1200));
    }
  });
  it('never cut someone already underweight, and leave a healthy BMI alone', () => {
    expect(generateRecommendation({ ...person, weight_kg: 50 }, 'cut').daily_calories).toBe(generateRecommendation({ ...person, weight_kg: 50 }).tdee);
    expect(generateRecommendation({ ...person, weight_kg: 56.4 }).goal).toBe('recomp'); // BMI 19.5
  });
  it('move when the goal or activity does', () => {
    const metrics = [{ date: '2026-12-30', weight_kg: 70, height_cm: 170 }] as BodyMetric[];
    const kcalFor = (over: Partial<Profile>) => targetsFor(profile(over), metrics, null)!.daily_calorie_target;
    expect(kcalFor({ goal: 'bulk' })).toBeGreaterThan(kcalFor({ goal: 'maintain' }));
    expect(kcalFor({ goal: 'cut' })).toBeLessThan(kcalFor({ goal: 'maintain' }));
    expect(kcalFor({ activity_level: 'very_active' })).toBeGreaterThan(kcalFor({ activity_level: 'sedentary' }));
  });
});

describe('weekly target check', () => {
  const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
  const logs = Array.from({ length: 27 }, (_, i) => ({ id: `${i}`, date: day(i + 1), calories: 2000, protein_g: 0, carbs_g: 0, fat_g: 0, meal_type: 'lunch' })) as FoodLog[];
  const metrics = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, date: day(i * 3 + 1), weight_kg: 70, height_cm: 170 })) as BodyMetric[];
  const check = (extra: FoodLog[], history = [] as never[]) => deriveEnergyState({ profile: profile({ daily_calorie_target: 2300 }), foodLogs: [...logs, ...extra], metrics, history, today: day(28) });
  it('ignores a day that isn’t over', () => {
    const breakfast = { ...logs[0], id: 'now', date: day(28), calories: 300 };
    expect(check([breakfast]).maintenance?.estimate).toBe(check([]).maintenance?.estimate);
    expect(check([breakfast]).maintenance?.estimate).toBe(2000);
  });
  it('is still due after changing only the weekly pace', () => {
    expect(check([]).updateDue).toBe(true);
    expect(check([], [{ date: day(28), previous_target: 2300, new_target: 2300, new_rate_kg_per_week: 0.3, maintenance_estimate: null } as never]).updateDue).toBe(true);
  });
});

describe('food search', () => {
  const top = (q: string) => searchFoods(FOODS, q).slice(0, 5).map((r) => r.food.name.toLowerCase());
  it.each([['grilled chicken', 'chicken'], ['boiled eggs', 'egg'], ['bananna', 'banana'], ['chiken', 'chicken'], ['rice cooked', 'rice']])('%s finds %s', (query, wanted) => {
    expect(top(query).some((name) => name.includes(wanted))).toBe(true);
  });
  it('reads online results and survives a bad connection', async () => {
    const product = { code: '5449000000996', product_name: 'Cola', brands: 'Coke', quantity: '330 ml', nutriments: { 'energy-kcal_100g': 42, carbohydrates_100g: 10.6 } };
    const ok = (async () => new Response(JSON.stringify({ products: [product, product, { code: '1', product_name: 'No data' }] }))) as typeof fetch;
    const found = await searchOnline('cola', ok);
    expect(found).toMatchObject({ status: 'ok', foods: [{ name: 'Cola', serving_unit: 'ml', calories_per_serving: 42 }] });
    expect(found.status === 'ok' && found.foods).toHaveLength(1);
    expect(foodFromProduct('1', product).status).toBe('found');
    let calls = 0;
    expect(await searchOnline('cola', (async (...args: Parameters<typeof fetch>) => (++calls === 1 ? new Response('busy', { status: 503 }) : ok(...args))) as typeof fetch)).toMatchObject({ status: 'ok' });
    expect(await searchOnline('cola', (async () => { throw new Error('offline'); }) as typeof fetch)).toEqual({ status: 'offline' });
  });
});

describe('training', () => {
  const session = (date: string, weight_kg: number, reps: number) => ({ date, workoutId: date, loadedTop: { weight_kg, reps, rpe: 7 }, bodyweightTop: null });
  it('only suggests a bar that can be loaded', () => {
    for (let kg = 20; kg <= 200; kg += 2.5) {
      const { suggestion } = getProgressionGuidance([session('2026-12-20', kg, 8), session('2026-12-15', kg, 7)], '2026-12-22', { step: weightStep(['barbell']) });
      expect(platesPerSide(suggestion!.weight_kg!).missing, `${kg} kg`).toBe(0);
      expect(suggestion!.weight_kg! > kg || suggestion!.reps > 8).toBe(true);
    }
  });
  it('measures planks in time and cardio in time and distance', () => {
    expect([{ name: 'Plank', muscle_group: 'core' }, { name: 'Hanging Leg Raise', muscle_group: 'core' }, { name: 'Rowing Machine', muscle_group: 'cardio' }].map((e) => measureOf(e as never))).toEqual(['time', 'load', 'cardio']);
    expect(setText({ duration_seconds: 1500, distance_km: 5.2 } as never)).toBe('25 min, 5.2 km');
  });
});
