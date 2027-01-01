'use client';
import { useEffect, useRef, useState } from 'react';
import { Fuel, Minus, Plus, Star } from 'lucide-react';
import { useCalorieStore } from '@/stores/calorie-store';
import { availableUnitsFor, calculateNutritionForQuantity, defaultUnitFor, estimatePrefix } from '@/features/nutrition';
import { MEAL_TYPES } from '@/lib/constants';
import { LOCAL_OWNER_ID } from '@/config/app';
import { buzz } from '@/components/motion/reduced';
import { FaceRow, Grades, PumpFace } from '@/components/today/pump-face';
import { cn } from '@/lib/utils';
import type { FoodItem, FoodLog, MealType, QuantityUnit } from '@/lib/types';

const UNIT_LABEL: Record<QuantityUnit, string> = { g: 'grams', kg: 'kg', ml: 'ml', L: 'litres', count: 'portions', serving: 'servings' };
const stepFor = (unit: QuantityUnit) => (unit === 'g' || unit === 'ml' ? 5 : unit === 'kg' || unit === 'L' ? 0.05 : 0.5);
const tidy = (n: number) => String(Math.round(n * 100) / 100);

/** What you last had, or one portion, or 100 g. */
function startingPortion(food: FoodItem, last?: FoodLog): { quantity: string; unit: QuantityUnit } {
  const units = availableUnitsFor(food);
  if (last?.quantity != null && last.quantity_unit && units.includes(last.quantity_unit)) return { quantity: tidy(last.quantity), unit: last.quantity_unit };
  if (units.includes('count') && food.count_weight_g) return { quantity: '1', unit: 'count' };
  return { quantity: tidy(food.serving_size), unit: defaultUnitFor(food) };
}

export function Portion({ food, meal, date, editing, onMeal, onDone }: {
  food: FoodItem; meal: MealType; date: string; editing?: FoodLog;
  onMeal: (meal: MealType) => void; onDone: (message: string) => void;
}) {
  const { addFoodLog, updateFoodLog, isFavorite, toggleFavorite } = useCalorieStore();
  useCalorieStore((s) => s.favorites);
  const [start] = useState(() => {
    const last = editing ?? [...useCalorieStore.getState().foodLogs].filter((l) => l.food_item_id === food.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return startingPortion(food, last);
  });
  const [quantity, setQuantity] = useState(start.quantity);
  const [unit, setUnit] = useState<QuantityUnit>(start.unit);
  const amount = parseFloat(quantity);
  const result = calculateNutritionForQuantity(food, Number.isFinite(amount) ? amount : 0, unit);
  const n = result.ok ? result.nutrition : null;
  const favourite = isFavorite(food.id);
  const mealLabel = MEAL_TYPES.find((m) => m.value === meal)!.label.toLowerCase();

  const add = (by: number) => setQuantity((q) => tidy(Math.max(0, (parseFloat(q) || 0) + by)));
  const changeUnit = (next: QuantityUnit) => {
    // Keep the same amount of food when switching between pieces and grams.
    const each = food.count_weight_g;
    if (each && amount > 0 && unit !== next) {
      if (unit === 'count' && next === 'g') setQuantity(tidy(amount * each));
      else if (unit === 'g' && next === 'count') setQuantity(tidy(Math.max(0.5, Math.round((amount / each) * 2) / 2)));
      else setQuantity(next === 'g' || next === 'ml' ? '100' : '1');
    }
    setUnit(next);
  };

  const save = () => {
    if (!n) return;
    const entry = {
      food_item_id: food.id, food_item: food, food_name: food.name, is_estimated: food.is_estimated ?? false,
      meal_type: meal, quantity: amount, quantity_unit: unit, servings: n.servings,
      calories: n.calories, protein_g: n.protein_g, carbs_g: n.carbs_g, fat_g: n.fat_g,
      fiber_g: n.fiber_g, sugar_g: n.sugar_g, sodium_mg: n.sodium_mg,
    };
    if (editing) updateFoodLog(editing.id, entry);
    else addFoodLog({ ...entry, user_id: LOCAL_OWNER_ID, date, notes: '' });
    buzz();
    onDone(editing ? 'Saved' : `${food.name} added to ${mealLabel}`);
  };

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="heading text-[19px]">{estimatePrefix(food.is_estimated)}{food.name}</p>
          <p className="text-[15px] text-ink-2">
            {[food.brand, food.serving_description || `${food.calories_per_serving} kcal per ${food.serving_size} ${food.serving_unit}`, food.is_estimated && 'approximate'].filter(Boolean).join(' · ')}
          </p>
          {food.source_id?.startsWith('off:') && (
            <p className="text-[14px] text-ink-2">Data from <a className="underline underline-offset-2" href={`https://world.openfoodfacts.org/product/${food.barcode}`} target="_blank" rel="noreferrer">Open Food Facts</a></p>
          )}
        </div>
        <button type="button" className="btn-icon -mr-2.5" aria-pressed={favourite} aria-label={favourite ? 'Remove from saved foods' : 'Save this food'} onClick={() => toggleFavorite(food.id)}>
          <Star key={String(favourite)} size={22} className={cn(favourite && 'stamp fill-hi text-ink')} />
        </button>
      </div>

      <PumpFace className="grid gap-4">
        <FaceRow label="Energy" value={n?.calories ?? 0} unit="kcal" big digits={3} />
        <Grades grades={[
          { label: 'Protein', value: n?.protein_g ?? 0, color: 'protein' },
          { label: 'Carbs', value: n?.carbs_g ?? 0, color: 'carbs' },
          { label: 'Fat', value: n?.fat_g ?? 0, color: 'fat' },
        ]} />
      </PumpFace>

      <div className="grid gap-3">
        <div className="flex items-center gap-2">
          <button type="button" className="btn-quiet w-13 p-0" aria-label="Less" onClick={() => add(-stepFor(unit))}><Minus size={20} /></button>
          <input type="number" inputMode="decimal" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} onFocus={(e) => e.target.select()} aria-label={`Amount in ${UNIT_LABEL[unit]}`} className="field num min-w-0 flex-1 text-center text-[24px]" />
          <button type="button" className="btn-quiet w-13 p-0" aria-label="More" onClick={() => add(stepFor(unit))}><Plus size={20} /></button>
          <select value={unit} onChange={(e) => changeUnit(e.target.value as QuantityUnit)} aria-label="Unit" className="field w-28">
            {availableUnitsFor(food).map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
          </select>
        </div>
        <PourButton onPour={() => add(stepFor(unit))} />
      </div>

      <div role="radiogroup" aria-label="Meal" className="grid grid-cols-4 gap-1.5">
        {MEAL_TYPES.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={meal === m.value} onClick={() => onMeal(m.value)} className="chip justify-center px-1">{m.label}</button>
        ))}
      </div>

      {!result.ok && quantity !== '' && <p role="alert" className="text-[15px] text-flare">{result.reason}</p>}
      <button type="button" className="btn" disabled={!n || !(amount > 0)} onClick={save}>{editing ? 'Save changes' : `Add to ${mealLabel}`}</button>
    </div>
  );
}

/** Hold and the amount runs up, slowly at first, like squeezing a pump handle. */
function PourButton({ onPour }: { onPour: () => void }) {
  const [pouring, setPouring] = useState(false);
  const pour = useRef(onPour);
  useEffect(() => { pour.current = onPour; });
  useEffect(() => {
    if (!pouring) return;
    let timer: ReturnType<typeof setTimeout>;
    let gap = 190;
    const run = () => {
      pour.current();
      buzz(6);
      gap = Math.max(45, gap * 0.9);
      timer = setTimeout(run, gap);
    };
    run();
    const stop = () => setPouring(false);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => { clearTimeout(timer); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); };
  }, [pouring]);
  return (
    <button type="button"
      onPointerDown={(e) => { if (e.button === 0) setPouring(true); }}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onPour(); } }}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex h-14 touch-none items-center justify-center gap-2 overflow-hidden rounded-xl bg-petrol font-bold text-on-petrol select-none">
      <span aria-hidden className="absolute inset-0 origin-bottom bg-hi transition-transform duration-700 ease-out" style={{ transform: `scaleY(${pouring ? 1 : 0})` }} />
      <span className={cn('relative flex items-center gap-2 transition-colors duration-300', pouring && 'text-on-hi')}><Fuel size={20} /> Hold to pour</span>
    </button>
  );
}
