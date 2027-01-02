'use client';
import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { motion } from 'motion/react';
import { PageHeader } from '@/components/layout/header';
import { FaceRow, Grades, PumpFace } from '@/components/today/pump-face';
import { Counter } from '@/components/motion/counter';
import { toast } from '@/components/ui/toast';
import { useCalorieStore } from '@/stores/calorie-store';
import { useLogger } from '@/stores/logger-store';
import { useProfileStore } from '@/stores/profile-store';
import { estimatePrefix } from '@/features/nutrition';
import { MEAL_TYPES } from '@/lib/constants';
import { cn, formatDate, toDateString } from '@/lib/utils';
import { useToday } from '@/lib/utils/use-today';
import type { FoodLog } from '@/lib/types';

const amount = (log: FoodLog) => {
  if (log.quantity == null || !log.quantity_unit) return `${Math.round(log.servings * 10) / 10} serving`;
  const q = Math.round(log.quantity * 100) / 100;
  return log.quantity_unit === 'count' ? `${q} ${q === 1 ? 'portion' : 'portions'}` : `${q} ${log.quantity_unit}`;
};

export default function FoodPage() {
  const today = useToday();
  // Null follows today, so a screen left open overnight moves on with it.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const setDate = (next: string) => setPicked(next === today ? null : next);
  // The second tap of a double tap lands on the row that just appeared: let it pass.
  const copied = useRef(0);
  const openFood = useLogger((s) => s.openFood);
  const profile = useProfileStore((s) => s.profile);
  const logs = useCalorieStore((s) => s.foodLogs);
  const { getDailySummary, getLogsByMealType, getMealNutrition, addFoodLog, removeFoodLog } = useCalorieStore();
  const sum = getDailySummary(date);
  const target = profile?.daily_calorie_target || 2000;
  const left = target - Math.round(sum.calories);
  const monday = startOfWeek(parseISO(date), { weekStartsOn: 1 });
  const yesterday = toDateString(addDays(parseISO(date), -1));

  const put = (list: FoodLog[], onto?: string) => list.forEach((log) => {
    const entry: Partial<FoodLog> = { ...log, date: onto ?? log.date };
    delete entry.id;
    delete entry.created_at;
    addFoodLog(entry as Omit<FoodLog, 'id' | 'created_at'>);
  });
  const remove = (log: FoodLog) => {
    removeFoodLog(log.id);
    toast(`${log.food_name ?? 'Food'} removed`, { label: 'Undo', run: () => put([log]) });
  };

  return (
    <>
      <PageHeader title="Food" subtitle={formatDate(date)} />
      <div className="lg:grid lg:grid-cols-[380px_1fr] lg:items-start lg:gap-12">
        <div className="grid gap-5 lg:sticky lg:top-8">
          <div className="flex items-center">
            <button type="button" className="btn-icon -ml-3" aria-label="Previous week" onClick={() => setDate(toDateString(addDays(parseISO(date), -7)))}><ChevronLeft size={20} /></button>
            <div className="grid flex-1 grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => {
                const day = addDays(monday, i), key = toDateString(day), on = key === date;
                const filled = logs.some((l) => l.date === key);
                return (
                  <button key={key} type="button" disabled={key > today} aria-pressed={on} aria-label={`${format(day, 'EEEE d MMMM')}${filled ? ', has food logged' : ''}`} onClick={() => setDate(key)}
                    className="relative grid h-16 place-items-center content-center gap-0.5 disabled:opacity-40">
                    {on && <motion.span layoutId="day" className="absolute inset-x-0.5 inset-y-0 rounded-xl bg-brand" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                    <span className={cn('relative text-[0.8125rem]', on ? 'text-on-brand-2' : 'text-ink-2')}>{format(day, 'EEEEE')}</span>
                    <span className={cn('num relative text-[1.1875rem]', on && 'text-on-brand')}>{format(day, 'd')}</span>
                    <span className={cn('relative h-1 w-1 rounded-full', filled ? (on ? 'bg-hi' : 'bg-ink-2') : 'bg-transparent')} />
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn-icon -mr-3" aria-label="Next week" disabled={toDateString(addDays(monday, 7)) > today} onClick={() => { const next = toDateString(addDays(parseISO(date), 7)); setDate(next > today ? today : next); }}><ChevronRight size={20} /></button>
          </div>
          <PumpFace className="grid gap-3">
            <FaceRow label="Eaten" value={sum.calories} unit="kcal" big />
            <FaceRow label={left < 0 ? 'Over' : 'Left'} value={Math.abs(left)} unit="kcal" alert={left < 0} />
            <div className="my-1 border-t border-white/12" />
            <Grades grades={[
              { label: 'Protein', value: sum.protein_g, target: profile?.protein_target_g ?? 150, color: 'protein' },
              { label: 'Carbs', value: sum.carbs_g, target: profile?.carbs_target_g ?? 200, color: 'carbs' },
              { label: 'Fat', value: sum.fat_g, target: profile?.fat_target_g ?? 65, color: 'fat' },
            ]} />
          </PumpFace>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:mt-0">
          {MEAL_TYPES.map(({ value, label }) => {
            const items = getLogsByMealType(date, value);
            const before = items.length === 0 ? getLogsByMealType(yesterday, value) : [];
            return (
              <section key={value} aria-label={label}>
                <div className="flex min-h-12 items-center gap-3 border-b-2 border-ink">
                  <h2 className="heading flex-1 text-[1.25rem]">{label}</h2>
                  {items.length > 0 && <Counter value={getMealNutrition(date, value).calories} className="text-[1.375rem]" label={`${Math.round(getMealNutrition(date, value).calories)} kilocalories`} />}
                  <button type="button" aria-label={`Add to ${label.toLowerCase()}`} onClick={() => openFood({ meal: value, date })} className="btn-icon -mr-2.5"><Plus size={24} /></button>
                </div>
                <ul className="ledger">
                  {items.map((log) => (
                    <li key={log.id} className="flex items-center">
                      <button type="button" onClick={() => { if (Date.now() - copied.current > 500) openFood({ log }); }} className="ledger-row min-w-0 flex-1">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{estimatePrefix(log.is_estimated)}{log.food_name || log.food_item?.name || 'Food'}</span>
                          <span className="text-[0.875rem] text-ink-2">{amount(log)}, {Math.round(log.protein_g)} g protein</span>
                        </span>
                        <span className="num text-[1.1875rem]">{Math.round(log.calories)}</span>
                      </button>
                      <button type="button" aria-label={`Remove ${log.food_name ?? 'food'}`} onClick={() => remove(log)} className="btn-icon -mr-2.5 text-ink-2"><Trash2 size={18} /></button>
                    </li>
                  ))}
                </ul>
                {before.length > 0 && (
                  <button type="button" className="mt-2 flex min-h-11 items-center gap-2 text-left text-[0.9375rem] font-semibold text-ink-2" onClick={() => { if (getLogsByMealType(date, value).length === 0) { copied.current = Date.now(); put(before, date); toast(`${label} copied`); } }}>
                    <Copy size={17} className="shrink-0" /> <span className="line-clamp-1">Same as the day before: {before.map((l) => l.food_name).join(', ')}</span>
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
