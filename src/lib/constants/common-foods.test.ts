import { expect, it } from 'vitest';
import { COMMON_FOODS } from './common-foods';
import { FOOD_DATABASE } from './food-database';

it('has no duplicate names', () => {
  const names = [...FOOD_DATABASE, ...COMMON_FOODS].map((f) => f.name.toLowerCase());
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});

it('gives every food a portion, and calories that agree with its macros', () => {
  for (const f of COMMON_FOODS) {
    expect(f.count_weight_g, f.name).toBeGreaterThan(0);
    const fromMacros = f.protein_g * 4 + f.carbs_g * 4 + f.fat_g * 9;
    expect(Math.abs(fromMacros - f.calories_per_serving) / Math.max(f.calories_per_serving, 60), `${f.name}: ${fromMacros}`).toBeLessThan(0.2);
  }
});
