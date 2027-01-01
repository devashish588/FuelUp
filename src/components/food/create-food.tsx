'use client';
import { useState } from 'react';
import { useCalorieStore } from '@/stores/calorie-store';
import type { FoodItem, QuantityUnit } from '@/lib/types';

const NUMBERS = [
  ['calories', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)'],
] as const;
const EXTRA = [['fiber', 'Fibre (g)'], ['sugar', 'Sugar (g)'], ['sodium', 'Sodium (mg)'], ['each', 'One piece weighs (g)']] as const;
type Key = (typeof NUMBERS)[number][0] | (typeof EXTRA)[number][0];

export function CreateFood({ name: initial, onFood }: { name: string; onFood: (food: FoodItem) => void }) {
  const addFoodItem = useCalorieStore((s) => s.addFoodItem);
  const [name, setName] = useState(initial);
  const [brand, setBrand] = useState('');
  const [basis, setBasis] = useState('100');
  const [unit, setUnit] = useState<QuantityUnit>('g');
  const [v, setV] = useState<Partial<Record<Key, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const num = (key: Key) => Math.max(0, parseFloat(v[key] ?? '') || 0);
  const optional = (key: Key) => (v[key]?.trim() ? num(key) : null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const size = parseFloat(basis) || 0;
    if (!name.trim()) return setError('Give the food a name.');
    if (size <= 0) return setError('Say what amount the values are for, such as 100 g.');
    if (num('calories') <= 0) return setError('Add the calories. They are on the nutrition label.');
    onFood(addFoodItem({
      name: name.trim(), brand: brand.trim(), serving_size: size, serving_unit: unit,
      calories_per_serving: num('calories'), protein_g: num('protein'), carbs_g: num('carbs'), fat_g: num('fat'), fiber_g: num('fiber'),
      sugar_g: optional('sugar'), sodium_mg: optional('sodium'), count_weight_g: optional('each') || null,
      category: 'other', source: 'user', source_id: null, aliases: [], food_state: '', preparation: '', serving_description: '',
      is_estimated: false, barcode: null, is_custom: true, created_by: null,
    }));
  };

  const input = ([key, label]: readonly [Key, string]) => (
    <label key={key} className="grid gap-1 text-[15px] font-medium">{label}
      <input type="number" inputMode="decimal" min={0} step="any" value={v[key] ?? ''} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} className="field" />
    </label>
  );
  return (
    <form onSubmit={save} className="grid gap-4">
      <label className="grid gap-1 text-[15px] font-medium">Name<input value={name} onChange={(e) => setName(e.target.value)} className="field" autoFocus={!initial} /></label>
      <label className="grid gap-1 text-[15px] font-medium">Brand, if it has one<input value={brand} onChange={(e) => setBrand(e.target.value)} className="field" /></label>
      <fieldset>
        <legend className="mb-1 text-[15px] font-medium">Values are for</legend>
        <div className="flex gap-2">
          <input type="number" inputMode="decimal" min={0} step="any" value={basis} onChange={(e) => setBasis(e.target.value)} aria-label="Amount" className="field" />
          <select value={unit} onChange={(e) => setUnit(e.target.value as QuantityUnit)} aria-label="Unit" className="field"><option value="g">grams</option><option value="ml">ml</option><option value="count">pieces</option><option value="serving">servings</option></select>
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">{NUMBERS.map(input)}</div>
      <details className="border-y border-line">
        <summary className="flex min-h-12 items-center font-semibold">More detail</summary>
        <div className="grid grid-cols-2 gap-3 pb-4">{EXTRA.map(input)}</div>
      </details>
      {error && <p role="alert" className="text-[15px] text-flare">{error}</p>}
      <button type="submit" className="btn">Save and choose amount</button>
    </form>
  );
}
