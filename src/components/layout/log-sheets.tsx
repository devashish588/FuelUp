'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Droplets, Dumbbell, ScanBarcode, Scale, Search } from 'lucide-react';
import { useLogger } from '@/stores/logger-store';
import { useExerciseStore } from '@/stores/exercise-store';
import { useHabitStore, findWaterHabit } from '@/stores/habit-store';
import { useCalorieStore } from '@/stores/calorie-store';
import { useProfileStore } from '@/stores/profile-store';
import { useRecipeStore } from '@/stores/recipe-store';
import { useWorkoutPlannerStore } from '@/stores/workout-planner-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { FoodSheet } from '@/components/food/food-sheet';
import { Sheet } from '@/components/ui/sheet';
import { Toaster, toast } from '@/components/ui/toast';
import { calculateBMI, formatDate, toDateString } from '@/lib/utils';

/** Every way to log something, available from every screen. */
export function LogSheets() {
  const router = useRouter();
  const { menu, weight, close, openFood, openWeight } = useLogger();
  const training = useExerciseStore((s) => !!s.activeWorkout);
  const water = useHabitStore((s) => findWaterHabit(s.habits.filter((h) => h.is_active)));

  // A save that fails must never pass silently.
  useEffect(() => {
    const stops = [useCalorieStore, useExerciseStore, useHabitStore, useMetricsStore, useProfileStore, useWorkoutPlannerStore, useRecipeStore].map((store) =>
      (store.subscribe as (fn: (now: { lastError: string | null }, before: { lastError: string | null }) => void) => () => void)((now, before) => {
        if (now.lastError && now.lastError !== before.lastError) toast(now.lastError);
      })
    );
    return () => stops.forEach((stop) => stop());
  }, []);

  const drink = () => {
    if (!water) return;
    const { getLogForHabit, logHabit } = useHabitStore.getState();
    const today = toDateString();
    const before = getLogForHabit(water.id, today)?.value ?? 0;
    logHabit(water.id, today, before + 1);
    close();
    toast(`${before + 1} of ${water.target_value} ${water.unit}`, { label: 'Undo', run: () => logHabit(water.id, today, before) });
  };
  const items = [
    { label: 'Find a food', Icon: Search, run: () => openFood() },
    { label: 'Scan a barcode', Icon: ScanBarcode, run: () => openFood({ start: 'scan' }) },
    { label: 'Photo or description', Icon: Camera, run: () => openFood({ start: 'photo' }) },
    { label: training ? 'Back to your workout' : 'Train', Icon: Dumbbell, run: () => { close(); router.push('/exercise'); } },
    { label: 'Weigh in', Icon: Scale, run: openWeight },
    ...(water ? [{ label: 'Drink a glass of water', Icon: Droplets, run: drink }] : []),
  ];
  return (
    <>
      <Sheet open={menu} onClose={close} title="Log">
        <ul className="ledger">
          {items.map(({ label, Icon, run }, i) => (
            <li key={label} className="rise" style={{ '--i': i } as React.CSSProperties}>
              <button type="button" onClick={run} className="ledger-row text-[18px] font-semibold"><Icon size={24} strokeWidth={1.9} /> {label}</button>
            </li>
          ))}
        </ul>
      </Sheet>
      <FoodSheet />
      <Sheet open={weight} onClose={close} title="Weigh in"><WeighIn onDone={close} /></Sheet>
      <Toaster />
    </>
  );
}

const MEASURES = [['waist_cm', 'Waist (cm)'], ['chest_cm', 'Chest (cm)'], ['arms_cm', 'Arms (cm)'], ['thighs_cm', 'Thighs (cm)'], ['body_fat_percentage', 'Body fat (%)']] as const;

function WeighIn({ onDone }: { onDone: () => void }) {
  const addMetric = useMetricsStore((s) => s.addMetric);
  const [latest] = useState(() => useMetricsStore.getState().getLatestMetric());
  const [weight, setWeight] = useState(latest ? String(latest.weight_kg) : '');
  const [date, setDate] = useState(toDateString());
  const [extra, setExtra] = useState<Partial<Record<(typeof MEASURES)[number][0], string>>>({});
  const kg = parseFloat(weight);
  const valid = kg >= 20 && kg <= 400;
  const nudge = (by: number) => setWeight(String(Math.round(((Number.isFinite(kg) ? kg : 70) + by) * 10) / 10));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const same = useMetricsStore.getState().metrics.find((m) => m.date === date);
    const height = latest?.height_cm ?? 0;
    const value = (key: (typeof MEASURES)[number][0]) => parseFloat(extra[key] ?? '') || same?.[key] || null;
    addMetric({
      user_id: '', date, weight_kg: kg, height_cm: height, bmi: height ? calculateBMI(kg, height) : null,
      waist_cm: value('waist_cm'), chest_cm: value('chest_cm'), arms_cm: value('arms_cm'), thighs_cm: value('thighs_cm'), body_fat_percentage: value('body_fat_percentage'), notes: same?.notes ?? '',
    });
    toast(`${kg} kg saved`);
    onDone();
  };
  return (
    <form onSubmit={save} className="grid gap-5">
      <div className="flex items-center gap-2">
        <button type="button" className="btn-quiet h-16 w-16 p-0 text-[17px]" onClick={() => nudge(-0.1)} aria-label="0.1 kilograms less">−0.1</button>
        <label className="relative flex-1"><span className="sr-only">Weight in kilograms</span>
          <input type="number" inputMode="decimal" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} onFocus={(e) => e.target.select()} placeholder="70" className="field num h-16 text-center text-[36px]" />
          <span className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-2">kg</span>
        </label>
        <button type="button" className="btn-quiet h-16 w-16 p-0 text-[17px]" onClick={() => nudge(0.1)} aria-label="0.1 kilograms more">+0.1</button>
      </div>
      {latest && <p className="text-[15px] text-ink-2">Last time: {latest.weight_kg} kg, {formatDate(latest.date).toLowerCase()}</p>}
      <details className="border-y border-line">
        <summary className="flex min-h-12 items-center font-semibold">Measurements and date</summary>
        <div className="grid grid-cols-2 gap-3 pb-4">
          {MEASURES.map(([key, label]) => (
            <label key={key} className="grid gap-1 text-[15px] font-medium">{label}<input type="number" inputMode="decimal" min={0} step="0.1" value={extra[key] ?? ''} placeholder={latest?.[key] ? String(latest[key]) : ''} onChange={(e) => setExtra((x) => ({ ...x, [key]: e.target.value }))} className="field" /></label>
          ))}
          <label className="grid gap-1 text-[15px] font-medium">Date<input type="date" max={toDateString()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="field" /></label>
        </div>
      </details>
      <button type="submit" className="btn" disabled={!valid}>Save weight</button>
    </form>
  );
}
