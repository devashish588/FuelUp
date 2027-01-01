'use client';
import { useMemo, useState } from 'react';
import { ArrowLeft, Camera, ChefHat, PenLine, ScanBarcode, Search } from 'lucide-react';
import { useCalorieStore } from '@/stores/calorie-store';
import { useRecipeStore } from '@/stores/recipe-store';
import { useLogger, type FoodRequest, type FoodStart } from '@/stores/logger-store';
import { AiFoodLogger } from '@/components/nutrition/ai-food-logger';
import { RecipeBuilderModal } from '@/components/nutrition/recipe-builder';
import { Sheet } from '@/components/ui/sheet';
import { Counter } from '@/components/motion/counter';
import { toast } from '@/components/ui/toast';
import { estimatePrefix } from '@/features/nutrition';
import { MEAL_TYPES } from '@/lib/constants';
import type { FoodItem, MealType } from '@/lib/types';
import { BarcodeScanner } from './barcode-scanner';
import { CreateFood } from './create-food';
import { Portion } from './portion';

type View = FoodStart | 'portion';
const TITLES: Record<View, string> = { find: 'Add food', scan: 'Scan a barcode', photo: 'Photo or description', create: 'New food', recipes: 'Recipes', portion: 'How much?' };

export function FoodSheet() {
  const request = useLogger((s) => s.food);
  const close = useLogger((s) => s.close);
  // Keep the last request while the sheet animates away.
  const [shown, setShown] = useState<FoodRequest | null>(null);
  if (request && request !== shown) setShown(request);
  return shown ? <FoodSheetBody key={`${shown.start}-${shown.meal}-${shown.date}-${shown.log?.id ?? ''}`} open={!!request} request={shown} onClose={close} /> : null;
}

function FoodSheetBody({ open, request, onClose }: { open: boolean; request: FoodRequest; onClose: () => void }) {
  const { foodItems, searchFoodItems, getRecentFoods, getFavoriteFoods, getMealNutrition } = useCalorieStore();
  const foodLogs = useCalorieStore((s) => s.foodLogs);
  const editing = request.log;
  const editingFood = editing ? editing.food_item ?? foodItems.find((f) => f.id === editing.food_item_id) ?? foodFromLog(editing) : null;
  const [view, setView] = useState<View>(editing ? 'portion' : request.start);
  const [food, setFood] = useState<FoodItem | null>(editingFood);
  const [meal, setMeal] = useState<MealType>(request.meal);
  const [query, setQuery] = useState('');
  const results = useMemo(() => (query.trim().length >= 2 ? searchFoodItems(query) : []), [query, searchFoodItems]);
  const saved = getFavoriteFoods();
  const recent = getRecentFoods().filter((f) => !saved.some((s) => s.id === f.id));
  const total = foodLogs ? getMealNutrition(request.date, meal).calories : 0;
  const mealLabel = MEAL_TYPES.find((m) => m.value === meal)!.label;

  const pick = (item: FoodItem) => { setFood(item); setView('portion'); };
  const done = (message: string) => {
    toast(message);
    if (editing) return onClose();
    setFood(null);
    setQuery('');
    setView('find');
  };
  const back = !editing && view !== request.start && view !== 'find';
  const list = (items: FoodItem[]) => <ul className="ledger">{items.map((f) => <li key={f.id}><FoodRow food={f} onPick={() => pick(f)} /></li>)}</ul>;

  return (
    <Sheet open={open} onClose={onClose} tall title={editing ? 'Edit food' : TITLES[view]}
      footer={!editing && view === 'find' ? (
        <div className="flex items-center justify-between gap-4">
          <p className="text-[15px] text-ink-2">{mealLabel} so far <span className="ml-1 text-[22px] text-ink"><Counter value={total} label={`${Math.round(total)} kilocalories`} /></span> kcal</p>
          <button type="button" className="btn-quiet" onClick={onClose}>Done</button>
        </div>
      ) : undefined}>
      {back && <button type="button" onClick={() => setView('find')} className="-mt-2 mb-2 flex min-h-11 items-center gap-1.5 font-semibold"><ArrowLeft size={18} /> Back to search</button>}

      {view === 'find' && (
        <div className="grid gap-5">
          <label className="relative block">
            <span className="sr-only">Search foods</span>
            <Search size={20} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-2" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Roti, dal, eggs, banana…" className="field pl-11" enterKeyHint="search" />
          </label>
          {query.trim().length < 2 && (
            <div className="grid grid-cols-4 gap-2">
              <Source Icon={ScanBarcode} label="Barcode" onClick={() => setView('scan')} />
              <Source Icon={Camera} label="Photo" onClick={() => setView('photo')} />
              <Source Icon={ChefHat} label="Recipes" onClick={() => setView('recipes')} />
              <Source Icon={PenLine} label="New" onClick={() => setView('create')} />
            </div>
          )}
          {query.trim().length >= 2 ? (
            results.length > 0 ? list(results) : (
              <div className="grid justify-items-start gap-3">
                <p>Nothing called “{query.trim()}” yet.</p>
                <button type="button" className="btn-quiet" onClick={() => setView('create')}>Add it as a new food</button>
              </div>
            )
          ) : (
            <>
              {saved.length > 0 && <section><h3 className="heading text-[17px]">Saved</h3>{list(saved)}</section>}
              {recent.length > 0 && <section><h3 className="heading text-[17px]">Recent</h3>{list(recent)}</section>}
              {saved.length + recent.length === 0 && <p className="text-ink-2">Foods you log show up here, so the second time takes one tap.</p>}
            </>
          )}
        </div>
      )}
      {view === 'scan' && <BarcodeScanner onFood={pick} onLabel={() => setView('photo')} onCreate={() => setView('create')} />}
      {view === 'photo' && <AiFoodLogger date={request.date} onLogged={() => done('Added')} />}
      {view === 'create' && <CreateFood name={query.trim()} onFood={pick} />}
      {view === 'recipes' && <Recipes onPick={pick} />}
      {view === 'portion' && food && <Portion food={food} meal={meal} date={request.date} editing={editing} onMeal={setMeal} onDone={done} />}
    </Sheet>
  );
}

/** A log whose food was deleted still carries enough to be edited. */
function foodFromLog(log: NonNullable<FoodRequest['log']>): FoodItem {
  return {
    id: log.food_item_id, name: log.food_name ?? 'Food', brand: '', serving_size: log.quantity ?? log.servings, serving_unit: log.quantity_unit ?? 'serving',
    calories_per_serving: log.calories, protein_g: log.protein_g, carbs_g: log.carbs_g, fat_g: log.fat_g, fiber_g: log.fiber_g ?? 0,
    barcode: null, is_custom: false, created_by: null, created_at: log.created_at, is_estimated: log.is_estimated,
  };
}

function Source({ Icon, label, onClick }: { Icon: React.ElementType; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="card grid h-[76px] place-items-center content-center gap-1.5 text-[14px] font-semibold transition-[scale] active:scale-95"><Icon size={23} strokeWidth={1.9} />{label}</button>;
}

function FoodRow({ food, onPick }: { food: FoodItem; onPick: () => void }) {
  const each = food.count_weight_g && food.serving_unit === 'g' ? Math.round((food.calories_per_serving * food.count_weight_g) / food.serving_size) : null;
  return (
    <button type="button" onClick={onPick} className="ledger-row">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{food.name}</span>
        <span className="block truncate text-[14px] text-ink-2">{[food.brand, food.serving_description || `per ${food.serving_size} ${food.serving_unit}`].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="num text-[19px]">{estimatePrefix(food.is_estimated)}{each ?? Math.round(food.calories_per_serving)}</span>
    </button>
  );
}

function Recipes({ onPick }: { onPick: (food: FoodItem) => void }) {
  const { recipes, getIngredients, removeRecipe } = useRecipeStore();
  const foodItems = useCalorieStore((s) => s.foodItems);
  const [builder, setBuilder] = useState<{ id: string | null } | null>(null);
  return (
    <div className="grid gap-4">
      <button type="button" className="btn" onClick={() => setBuilder({ id: null })}>New recipe</button>
      {recipes.length === 0 && <p className="text-ink-2">Enter a home-cooked dish once. After that, logging a bowl of it takes a second.</p>}
      <ul className="ledger">
        {recipes.map((r) => {
          const item = foodItems.find((f) => f.id === r.id);
          const count = getIngredients(r.id).length;
          return (
            <li key={r.id} className="py-2">
              <button type="button" disabled={!item} onClick={() => item && onPick(item)} className="ledger-row">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span><span className="text-[14px] text-ink-2">{count} {count === 1 ? 'ingredient' : 'ingredients'}</span></span>
                {item && <span className="num text-[19px]">{Math.round(item.calories_per_serving)}<span className="text-[14px] text-ink-2"> / 100 {item.serving_unit}</span></span>}
              </button>
              <div className="flex gap-2">
                <button type="button" className="btn-quiet" onClick={() => setBuilder({ id: r.id })}>Edit</button>
                <button type="button" className="btn-quiet text-flare" onClick={() => { if (confirm(`Delete ${r.name}? Meals you already logged stay.`)) removeRecipe(r.id); }}>Delete</button>
              </div>
            </li>
          );
        })}
      </ul>
      {builder && <RecipeBuilderModal recipeId={builder.id} onClose={() => setBuilder(null)} />}
    </div>
  );
}
