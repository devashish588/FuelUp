'use client';
import { NumberField, parseDecimal } from '@/components/ui/number-field';
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { useCalorieStore } from '@/stores/calorie-store';
import { buildLabelFoodDraft, type LabelFoodDraft } from '@/lib/ai/label';
import type { AiLabelCandidate } from '@/lib/ai/vision-schemas';
import type { QuantityUnit } from '@/lib/types';

const SERVING_UNITS: QuantityUnit[] = ['g', 'ml', 'serving', 'count'];

export function LabelReviewPanel({
  label,
  onReset,
}: {
  label: AiLabelCandidate;
  onReset: () => void;
}) {
  const addFoodItem = useCalorieStore((s) => s.addFoodItem);
  const initial: LabelFoodDraft = buildLabelFoodDraft(label);
  const [name, setName] = useState(initial.name);
  const [brand, setBrand] = useState(initial.brand);
  const [servingQty, setServingQty] = useState(String(initial.serving_size));
  const [servingUnit, setServingUnit] = useState<QuantityUnit>(initial.serving_unit);
  const [cal, setCal] = useState(initial.calories_per_serving === 0 ? '' : String(initial.calories_per_serving));
  const [pro, setPro] = useState(initial.protein_g === 0 ? '' : String(initial.protein_g));
  const [carb, setCarb] = useState(initial.carbs_g === 0 ? '' : String(initial.carbs_g));
  const [fat, setFat] = useState(initial.fat_g === 0 ? '' : String(initial.fat_g));
  const [fiber, setFiber] = useState(initial.fiber_g === 0 ? '' : String(initial.fiber_g));
  const [sugar, setSugar] = useState(initial.sugar_g === null ? '' : String(initial.sugar_g));
  const [sodium, setSodium] = useState(initial.sodium_mg === null ? '' : String(initial.sodium_mg));
  const [formError, setFormError] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);

  const save = () => {
    const basisQty = parseFloat(servingQty);
    const calories = parseFloat(cal);
    if (!name.trim()) {
      setFormError('Give the food a name.');
      return;
    }
    if (!(basisQty > 0)) {
      setFormError('Serving size must be greater than zero.');
      return;
    }
    if (!(calories > 0)) {
      setFormError('Calories must be greater than zero — check the label.');
      return;
    }
    const food = addFoodItem({
      name: name.trim(),
      brand: brand.trim(),
      serving_size: basisQty,
      serving_unit: servingUnit,
      calories_per_serving: calories,
      protein_g: parseFloat(pro) || 0,
      carbs_g: parseFloat(carb) || 0,
      fat_g: parseFloat(fat) || 0,
      fiber_g: parseFloat(fiber) || 0,
      sugar_g: sugar === '' ? null : parseFloat(sugar) || 0,
      sodium_mg: sodium === '' ? null : parseFloat(sodium) || 0,
      count_weight_g: null,
      category: 'other',
      source: brand.trim() ? 'branded' : 'user',
      source_id: null,
      aliases: [],
      food_state: '',
      preparation: '',
      serving_description: '',
      is_estimated: false,
      barcode: null,
      is_custom: true,
      created_by: null,
    });
    setSavedName(food.name);
    setFormError(null);
  };

  if (savedName) {
    return (
      <div className="space-y-3" aria-live="polite">
        <div className="rounded-xl bg-panel border border-ink p-4 flex items-start gap-2">
          <Check className="w-5 h-5 text-ink shrink-0 mt-0.5" />
          <div>
            <p className="text-[0.9375rem] font-bold text-ink">Saved “{savedName}” to My Foods.</p>
            <p className="text-[0.9375rem] text-ink-2 mt-1">
              No meal was logged — find it in Search when you&apos;re ready to log a quantity.
            </p>
          </div>
        </div>
        <button onClick={onReset} className="w-full py-3 min-h-[48px] rounded-xl bg-sunk text-ink-2 border border-line text-[0.9375rem] font-bold">
          Scan another label
        </button>
      </div>
    );
  }

  const input = 'field';
  const lab = 'text-[0.875rem] font-bold text-ink-2';
  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex items-center justify-between">
        <h3 className="text-[0.875rem] font-bold text-ink">Review Nutrition Label</h3>
        <button onClick={onReset} className="text-[0.9375rem] text-ink-2 hover:text-ink flex items-center gap-1">
          <X className="w-3.5 h-3.5" /> Start over
        </button>
      </div>
      <p className="text-[0.875rem] text-ink-2 leading-relaxed">
        Review before saving — values come from the label photo and were not independently verified by FuelUp.
      </p>
      {initial.warnings.map((w) => (
        <p key={w} className="text-[0.875rem] text-ink leading-relaxed">
          • {w}
        </p>
      ))}
      <div>
        <label htmlFor="label-name" className={lab}>Food</label>
        <input id="label-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name" className={`${input} mt-1`} />
      </div>
      <div>
        <label htmlFor="label-brand" className={lab}>Brand</label>
        <input id="label-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Brand (optional)" className={`${input} mt-1`} />
      </div>
      <div>
        <span className={lab} id="label-serving-group">Serving size</span>
        <div className="flex gap-2 mt-1" role="group" aria-labelledby="label-serving-group">
          <NumberField id="label-serving-qty" value={parseDecimal(servingQty)} onValue={(n) => setServingQty(n === null ? '' : String(n))} placeholder="40" className={`${input} flex-1`} aria-label="Serving quantity" />
          <select value={servingUnit} onChange={(e) => setServingUnit(e.target.value as QuantityUnit)} className={`${input} w-[110px] shrink-0`} aria-label="Serving unit">
            {SERVING_UNITS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </div>
      </div>
      {(
        [
          ['label-cal', 'Calories', cal, setCal, '180'],
          ['label-pro', 'Protein (g)', pro, setPro, '8'],
          ['label-carb', 'Carbs (g)', carb, setCarb, '22'],
          ['label-fat', 'Fat (g)', fat, setFat, '7'],
          ['label-fiber', 'Fiber (g)', fiber, setFiber, '3'],
          ['label-sugar', 'Sugar (g)', sugar, setSugar, '5'],
          ['label-sodium', 'Sodium (mg)', sodium, setSodium, '140'],
        ] as const
      ).map(([id, labelText, value, setter, placeholder]) => (
        <div key={id}>
          <label htmlFor={id} className={lab}>{labelText}</label>
          <NumberField id={id} value={parseDecimal(value)} onValue={(n) => setter(n === null ? '' : String(n))} placeholder={placeholder} className={`${input} mt-1`} />
        </div>
      ))}
      {formError && (
        <div role="alert" className="rounded-xl bg-panel border border-ink p-3">
          <p className="text-[0.9375rem] text-ink">{formError}</p>
        </div>
      )}
      <button onClick={save} className="w-full btn py-3 min-h-[48px]">
        Save food
      </button>
      <p className="text-[0.875rem] text-ink-2">Saving creates a food — nothing is logged until you log it from Search.</p>
    </div>
  );
}
