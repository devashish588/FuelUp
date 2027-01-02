'use client';
import { Sheet } from '@/components/ui/sheet';
import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useCalorieStore } from '@/stores/calorie-store';
import { previewRecipeDraft, useRecipeStore, type RecipeDraft } from '@/stores/recipe-store';
import { NumberField, parseDecimal } from '@/components/ui/number-field';
import { availableUnitsFor, convertQuantity, defaultUnitFor } from '@/lib/calculations/quantity';
import { roundNutrientsForDisplay } from '@/lib/calculations/nutrition';
import type { FoodItem, QuantityUnit, RecipeYieldUnit } from '@/lib/types';

interface BuilderIngredientRow {
  key: string;
  food_id: string;
  quantity: string;
  quantity_unit: QuantityUnit;
  notes: string;
}

export function RecipeBuilderModal({ recipeId, onClose }: { recipeId: string | null; onClose: () => void }) {
  const { foodItems, searchFoodItems } = useCalorieStore();
  const { recipes, getIngredients, saveRecipe } = useRecipeStore();

  const existing = recipeId ? recipes.find((r) => r.id === recipeId) : undefined;
  const existingRows = recipeId ? getIngredients(recipeId) : [];

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [preparation, setPreparation] = useState(existing?.preparation ?? '');
  const [yieldQty, setYieldQty] = useState(existing ? String(existing.yield_quantity) : '');
  const [yieldUnit, setYieldUnit] = useState<RecipeYieldUnit>(existing?.yield_unit ?? 'g');
  const [servingQty, setServingQty] = useState(existing?.serving_quantity != null ? String(existing.serving_quantity) : '');
  const [servingDesc, setServingDesc] = useState(existing?.serving_description ?? '');
  const [rows, setRows] = useState<BuilderIngredientRow[]>(
    existingRows.map((r, i) => ({
      key: `${r.id}-${i}`,
      food_id: r.food_id,
      quantity: String(r.quantity),
      quantity_unit: r.quantity_unit,
      notes: r.notes,
    }))
  );
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(foodItems.map((f) => [f.id, f])), [foodItems]);
  const results = useMemo(() => (search.trim().length >= 2 ? searchFoodItems(search.trim()) : []), [search, searchFoodItems]);

  const draft: RecipeDraft = useMemo(
    () => ({
      name,
      description,
      category,
      preparation,
      yield_quantity: parseFloat(yieldQty) || 0,
      yield_unit: yieldUnit,
      serving_quantity: servingQty.trim() === '' ? null : parseFloat(servingQty) || null,
      serving_description: servingDesc,
      ingredients: rows.map((r) => ({
        food_id: r.food_id,
        quantity: parseFloat(r.quantity) || 0,
        quantity_unit: r.quantity_unit,
        notes: r.notes,
      })),
    }),
    [name, description, category, preparation, yieldQty, yieldUnit, servingQty, servingDesc, rows]
  );

  const preview = useMemo(() => previewRecipeDraft(draft, foodItems), [draft, foodItems]);
  const per100 = preview.per100 ? roundNutrientsForDisplay({ ...preview.per100 }) : null;

  const addIngredient = (food: FoodItem) => {
    setRows((s) => [...s, {
      key: `${food.id}-${Date.now()}-${s.length}`,
      food_id: food.id,
      quantity: String(food.serving_size),
      quantity_unit: defaultUnitFor(food),
      notes: '',
    }]);
    setSearch('');
  };

  const updateRow = (key: string, patch: Partial<BuilderIngredientRow>) =>
    setRows((s) => s.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) => setRows((s) => s.filter((r) => r.key !== key));

  const save = () => {
    const result = saveRecipe(recipeId, draft);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  };

  return (
    <Sheet open onClose={onClose} tall title={existing ? 'Edit recipe' : 'New recipe'} footer={<button type="button" onClick={save} className="btn w-full">Save recipe</button>}>
        <div className="space-y-4">
          <div>
            <label htmlFor="recipe-name" className="text-[0.9375rem] font-medium">Name</label>
            <input id="recipe-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Chicken Curry" maxLength={200} autoFocus className="field mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="recipe-category" className="text-[0.9375rem] font-medium">Category</label>
              <select id="recipe-category" value={category} onChange={e => setCategory(e.target.value)} className="field mt-1" aria-label="Recipe category">
                <option value="">None…</option>
                <option value="curry">Curry</option>
                <option value="dal">Dal / legumes</option>
                <option value="rice">Rice / grains</option>
                <option value="breakfast">Breakfast</option>
                <option value="snack">Snack</option>
                <option value="sauce">Sauce</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="recipe-prep" className="text-[0.9375rem] font-medium">Preparation</label>
              <input id="recipe-prep" value={preparation} onChange={e => setPreparation(e.target.value)} placeholder="e.g. curry" className="field mt-1" />
            </div>
          </div>

          <div>
            <div className="text-[0.9375rem] font-medium mb-1">Ingredients</div>
            {rows.length === 0 && (
              <p className="text-[0.9375rem] text-ink-2 py-2">Search below to add the first ingredient.</p>
            )}
            {rows.map((row) => {
              const food = byId.get(row.food_id);
              const units = food ? availableUnitsFor(food) : (['g', 'kg', 'ml', 'L', 'count', 'serving'] as QuantityUnit[]);
              return (
                <div key={row.key} className="rounded-xl bg-sunk border border-line p-2.5 mb-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-[0.9375rem] font-medium text-ink truncate">{food?.name ?? row.food_id}</div>
                      {!food && <div className="text-[0.875rem] text-flare">This food was deleted. Remove it or add another.</div>}
                    </div>
                    <button onClick={() => removeRow(row.key)} aria-label={`Remove ${food?.name ?? 'ingredient'}`} className="btn-icon shrink-0 text-ink-2">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex gap-2 mt-2">
                    <NumberField value={parseDecimal(row.quantity)} onValue={(n) => updateRow(row.key, { quantity: n === null ? '' : String(n) })}
                      aria-label={`Quantity for ${food?.name ?? 'ingredient'}`} placeholder="Amount" className="field flex-1" />
                    <select
                      value={units.includes(row.quantity_unit) ? row.quantity_unit : units[0]}
                      onChange={e => {
                        // Same food, counted another way: 118 g of banana is one banana, not 118.
                        const next = e.target.value as QuantityUnit;
                        const same = food ? convertQuantity(food, parseDecimal(row.quantity) ?? 0, row.quantity_unit, next) : null;
                        updateRow(row.key, { quantity_unit: next, ...(same === null ? {} : { quantity: String(Number(same.toPrecision(4))) }) });
                      }}
                      aria-label={`Unit for ${food?.name ?? 'ingredient'}`}
                      className="field w-[100px] shrink-0"
                    >
                      {units.map(u => <option key={u} value={u}>{u === 'count' ? 'portions' : u === 'serving' ? 'servings' : u}</option>)}
                    </select>
                  </div>
                </div>
              );
            })}
            <div className="relative mt-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-2" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search foods to add…" aria-label="Search foods to add" className="field pl-10" />
            </div>
            {results.slice(0, 6).map(fd => (
              <button key={fd.id} onClick={() => addIngredient(fd)} className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-sunk text-left">
                <span className="text-[0.9375rem] text-ink truncate">{fd.name}</span>
                <Plus className="w-4 h-4 text-ink shrink-0" />
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="recipe-yield" className="text-[0.9375rem] font-medium">The finished dish weighs</label>
              <div className="flex gap-2 mt-1">
                <NumberField id="recipe-yield" value={parseDecimal(yieldQty)} onValue={(n) => setYieldQty(n === null ? '' : String(n))} placeholder="760" className="field flex-1" />
                <select value={yieldUnit} onChange={e => setYieldUnit(e.target.value as RecipeYieldUnit)} aria-label="Yield unit" className="field w-[80px] shrink-0">
                  <option value="g">g</option>
                  <option value="ml">ml</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="recipe-serving" className="text-[0.9375rem] font-medium">One portion weighs</label>
              <NumberField id="recipe-serving" value={parseDecimal(servingQty)} onValue={(n) => setServingQty(n === null ? '' : String(n))} placeholder="190" className="field mt-1" />
            </div>
          </div>
          <input value={servingDesc} onChange={e => setServingDesc(e.target.value)} placeholder="What a portion looks like, such as 1 bowl" aria-label="Serving description" className="field" />
          <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Notes (optional)" aria-label="Recipe notes" className="field" />

          <div className="rounded-xl bg-sunk border border-line p-3">
            <div className="text-[0.9375rem] font-medium mb-1">What it comes to</div>
            {per100 ? (
              <div className="text-[0.9375rem] text-ink-2">
                Total ≈ <span className="font-bold text-ink">{Math.round(preview.totals.calories)} kcal</span>
                {' '}· per 100{yieldUnit} <span className="font-bold text-ink">{per100.calories} kcal</span>
                {' '}· P {per100.protein_g}g · C {per100.carbs_g}g · F {per100.fat_g}g
                {preview.totals.is_estimated ? <span className="text-ink"> · estimated</span> : ''}
              </div>
            ) : (
              <p className="text-[0.9375rem] text-ink-2">Add the ingredients and what the finished dish weighs.</p>
            )}
            {preview.totals.unresolved.length > 0 && (
              <p className="mt-1 text-[0.9375rem] text-flare">
                {preview.totals.unresolved.length} ingredient{preview.totals.unresolved.length === 1 ? '' : 's'} couldn’t be worked out. Check the amounts.
              </p>
            )}
          </div>

          {error && <p className="text-[0.9375rem] text-flare">{error}</p>}
        </div>
    </Sheet>
  );
}
