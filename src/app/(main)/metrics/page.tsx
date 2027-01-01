'use client';
import { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { differenceInCalendarDays, parseISO, subDays } from 'date-fns';
import { BodyView } from '@/components/body/body-view';
import { WeightChart } from '@/components/charts/weight-chart';
import { PageHeader } from '@/components/layout/header';
import { Counter } from '@/components/motion/counter';
import { ExercisePicker } from '@/components/train/exercise-picker';
import { EmptyState, Section } from '@/components/ui/card';
import { toast } from '@/components/ui/toast';
import { useEnergyStore } from '@/stores/energy-store';
import { useExerciseStore } from '@/stores/exercise-store';
import { useLogger } from '@/stores/logger-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { useProfileStore } from '@/stores/profile-store';
import { bestsFrom, FULL_WEEK_SETS, muscleLoad } from '@/lib/exercise/records';
import { MUSCLE_REGION_IDS, MUSCLE_REGIONS, type MuscleRegionId } from '@/lib/exercise/muscles';
import { formatDate, toDateString } from '@/lib/utils';

const RANGES = [['30', '1 month'], ['90', '3 months'], ['365', '1 year'], ['0', 'All']] as const;

export default function ProgressPage() {
  return (
    <>
      <PageHeader title="Progress" />
      <MuscleMap />
      <div className="mt-9 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-12">
        <Weight />
        <TargetCheck />
        <Records />
        <Measurements />
      </div>
    </>
  );
}

function ago(date: string | null): string {
  if (!date) return 'Not trained yet';
  const days = differenceInCalendarDays(new Date(), parseISO(date));
  return days <= 0 ? 'Trained today' : days === 1 ? 'Trained yesterday' : `Last trained ${days} days ago`;
}

function MuscleMap() {
  const { workouts, exercises } = useExerciseStore();
  const [selected, setSelected] = useState<MuscleRegionId | null>(null);
  const [picking, setPicking] = useState(false);
  const loads = useMemo(() => muscleLoad(workouts, exercises, toDateString(subDays(new Date(), 6))), [workouts, exercises]);
  const shown = useMemo(() => Object.fromEntries(Object.entries(loads).map(([id, l]) => [id, l.sets / FULL_WEEK_SETS])), [loads]);
  const ranked = [...MUSCLE_REGION_IDS].sort((a, b) => (loads[b]?.sets ?? 0) - (loads[a]?.sets ?? 0));
  const trained = ranked.filter((id) => (loads[id]?.sets ?? 0) > 0);
  const sets = (id: MuscleRegionId) => Math.round((loads[id]?.sets ?? 0) * 2) / 2;
  return (
    <section aria-label="Muscles trained this week" className="-mx-5 lg:mx-0 lg:grid lg:grid-cols-[1fr_340px] lg:gap-10">
      <div className="relative">
        <BodyView load={shown} selected={selected} onSelect={setSelected} className="h-[min(74dvh,640px)] lg:rounded-[22px]" label="Your body, with the muscles you trained in the last 7 days lit up. Use the list of muscles to explore it." />
        <div className="pointer-events-none absolute inset-x-5 top-4 flex items-start justify-between text-on-brand">
          <p className="max-w-[16ch] text-[0.9375rem] text-on-brand-2">{trained.length > 0 ? 'Last 7 days. Brighter means more sets.' : 'Train, and the muscles you use light up here.'}</p>
        </div>
        <AnimatePresence>
          {selected && (
            <motion.div key="info" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-x-4 bottom-4 flex items-center gap-4 rounded-2xl bg-face p-4 text-on-brand lg:inset-x-auto lg:right-4 lg:w-96">
              <div className="min-w-0 flex-1" aria-live="polite">
                <p className="heading text-[1.25rem]">{MUSCLE_REGIONS[selected].label}</p>
                <p className="text-[0.9375rem] text-on-brand-2"><Counter value={sets(selected)} decimals={Number.isInteger(sets(selected)) ? 0 : 1} className="text-[1.125rem] text-on-brand" /> {sets(selected) === 1 ? 'set' : 'sets'} this week. {ago(loads[selected]?.lastDate ?? null)}.</p>
              </div>
              <button type="button" className="min-h-11 shrink-0 rounded-lg px-2 font-bold text-hi" onClick={() => setPicking(true)}>Exercises</button>
              <button type="button" aria-label="Show whole body" className="btn-icon -mr-2 -ml-3 text-on-brand" onClick={() => setSelected(null)}><X size={20} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5 pb-1 lg:mt-0 lg:flex-wrap lg:content-start lg:px-0" role="group" aria-label="Muscles">
        {ranked.map((id) => <button key={id} type="button" aria-pressed={selected === id} onClick={() => setSelected(selected === id ? null : id)} className="chip gap-2 px-3.5">{MUSCLE_REGIONS[id].label}{sets(id) > 0 && <span className="num text-[1rem] opacity-75">{sets(id)}</span>}</button>)}
      </div>
      <ExercisePicker key={selected} open={picking} onClose={() => setPicking(false)} region={selected} />
    </section>
  );
}

function Weight() {
  const metrics = useMetricsStore((s) => s.metrics);
  const openWeight = useLogger((s) => s.openWeight);
  const [range, setRange] = useState('90');
  const shown = range === '0' ? metrics : metrics.filter((m) => m.date >= toDateString(subDays(new Date(), Number(range))));
  return (
    <Section title="Weight" action={<button type="button" className="btn-quiet" onClick={openWeight}>Weigh in</button>}>
      {metrics.length < 2 ? <EmptyState message={metrics.length === 1 ? `You weighed ${metrics[0].weight_kg} kg. One more weigh-in starts the trend.` : 'Two weigh-ins are enough to start a trend.'} /> : (
        <>
          <select aria-label="Period" value={range} onChange={(e) => setRange(e.target.value)} className="field mb-3 w-36">{RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {shown.length > 1 ? <WeightChart metrics={shown} /> : <p className="py-4 text-ink-2">Fewer than two weigh-ins in this period.</p>}
        </>
      )}
    </Section>
  );
}

/** The adaptive target, explained in the numbers it came from. */
function TargetCheck() {
  const energy = useEnergyStore((s) => s.state);
  const apply = useEnergyStore((s) => s.applyAdaptiveTarget);
  const profile = useProfileStore((s) => s.profile);
  if (!profile) return null;
  const manual = profile.target_source === 'manual';
  const ready = energy?.updateDue && energy.steppedTarget !== null;
  const learning = !energy || energy.mode === 'initial';
  return (
    <div id="target" className="scroll-mt-6">
      <Section title="Daily target">
        <p><Counter value={profile.daily_calorie_target} className="text-[52px]" /> <span className="text-ink-2">kcal a day</span></p>
        {manual ? <p className="mt-2 max-w-[52ch] text-ink-2">You set this yourself, so FuelUp leaves it alone.</p> : learning ? (
          <p className="mt-2 max-w-[52ch] text-ink-2">A starting estimate from your height, weight and activity. Once you have about two weeks of food and weigh-ins, FuelUp works out what you actually burn{energy ? ` (${energy.validNutritionDays} ${energy.validNutritionDays === 1 ? 'day' : 'days'} of food and ${energy.weightObservations} ${energy.weightObservations === 1 ? 'weigh-in' : 'weigh-ins'} so far)` : ''}.</p>
        ) : (
          <>
            <p className="mt-2 max-w-[52ch]">You ate about <b className="num text-[1.125rem]">{Math.round(energy.averageIntakeKcal).toLocaleString()}</b> kcal a day{energy.maintenance && <>, and your weight shows you burn about <b className="num text-[1.125rem]">{energy.maintenance.estimate.toLocaleString()}</b></>}.</p>
            {energy.explanation.reasons.length > 0 && <ul className="mt-3 grid max-w-[56ch] gap-1.5 text-[0.9375rem] text-ink-2">{energy.explanation.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          </>
        )}
        {ready && <button type="button" className="btn mt-4 w-full lg:w-auto" onClick={() => { const r = apply(); toast(r.ok ? `New target: ${r.target.toLocaleString()} kcal` : r.reason); }}>Change to {energy.steppedTarget!.toLocaleString()} kcal</button>}
      </Section>
    </div>
  );
}

function Records() {
  const { workouts, exercises } = useExerciseStore();
  const [all, setAll] = useState(false);
  const bests = [...bestsFrom(workouts).values()].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Section title="Records">
      {bests.length === 0 ? <EmptyState message="Your best set for each exercise is kept here. FuelUp finds them in your workouts, so there's nothing to enter." /> : (
        <ul className="ledger border-y border-line">
          {bests.slice(0, all ? undefined : 6).map((b) => (
            <li key={b.exerciseId} className="ledger-row">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{exercises.find((e) => e.id === b.exerciseId)?.name ?? 'Exercise'}</span><span className="text-[0.875rem] text-ink-2">{formatDate(b.date)}{b.weight > 0 && b.reps > 1 && `, about ${b.oneRepMax} kg for one rep`}</span></span>
              <span className="num text-[1.25rem]">{b.weight > 0 ? `${b.weight} kg × ${b.reps}` : `${b.reps} reps`}</span>
            </li>
          ))}
        </ul>
      )}
      {!all && bests.length > 6 && <button type="button" className="btn-quiet mt-3" onClick={() => setAll(true)}>Show all {bests.length}</button>}
    </Section>
  );
}

const PARTS = [['waist_cm', 'Waist', 'cm'], ['chest_cm', 'Chest', 'cm'], ['arms_cm', 'Arms', 'cm'], ['thighs_cm', 'Thighs', 'cm'], ['body_fat_percentage', 'Body fat', '%']] as const;

function Measurements() {
  const { metrics, removeMetric, addMetric } = useMetricsStore();
  const sorted = [...metrics].sort((a, b) => a.date.localeCompare(b.date));
  const rows = PARTS.flatMap(([key, label, unit]) => {
    const have = sorted.filter((m) => m[key]);
    const now = have[have.length - 1]?.[key], first = have[0]?.[key];
    return now && first ? [{ label, unit, now, change: Math.round((now - first) * 10) / 10 }] : [];
  });
  return (
    <div className="grid content-start gap-9">
      <Section title="Measurements">
        {rows.length === 0 ? <p className="text-ink-2">Add waist, chest, arms or thighs when you weigh in.</p> : (
          <ul className="ledger border-y border-line">{rows.map((r) => <li key={r.label} className="ledger-row"><span className="flex-1 font-semibold">{r.label}</span>{r.change !== 0 && <span className="num text-[1rem] text-ink-2">{r.change > 0 ? '+' : '−'}{Math.abs(r.change)}</span>}<span className="num text-[1.25rem]">{r.now} {r.unit}</span></li>)}</ul>
        )}
      </Section>
      {metrics.length > 0 && (
        <details className="border-y border-line">
          <summary className="flex min-h-13 items-center font-semibold">All weigh-ins</summary>
          <ul className="ledger pb-2">{sorted.reverse().map((m) => (
            <li key={m.id} className="ledger-row min-h-12 py-0"><span className="flex-1">{formatDate(m.date)}</span><span className="num text-[1.125rem]">{m.weight_kg} kg</span>
              <button type="button" className="btn-icon -mr-2.5 text-ink-2" aria-label={`Delete weigh-in from ${formatDate(m.date)}`} onClick={() => { removeMetric(m.id); toast('Weigh-in deleted', { label: 'Undo', run: () => addMetric(m) }); }}><Trash2 size={18} /></button></li>
          ))}</ul>
        </details>
      )}
    </div>
  );
}
