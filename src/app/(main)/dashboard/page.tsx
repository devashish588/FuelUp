'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ChevronRight, Plus, Settings } from 'lucide-react';
import { format, getDay, subDays } from 'date-fns';
import { Counter } from '@/components/motion/counter';
import { Tank } from '@/components/motion/tank';
import { Section } from '@/components/ui/card';
import { HabitRow } from '@/components/today/habit-row';
import { WeightChart } from '@/components/charts/weight-chart';
import { useCalorieStore } from '@/stores/calorie-store';
import { useEnergyStore } from '@/stores/energy-store';
import { useExerciseStore } from '@/stores/exercise-store';
import { useHabitStore } from '@/stores/habit-store';
import { useLogger } from '@/stores/logger-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { useProfileStore } from '@/stores/profile-store';
import { useWorkoutPlannerStore } from '@/stores/workout-planner-store';
import { MEAL_TYPES } from '@/lib/constants';
import { cn, toDateString } from '@/lib/utils';
import { useToday } from '@/lib/utils/use-today';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export default function TodayPage() {
  const today = useToday();
  const { openFood, openWeight } = useLogger();
  useCalorieStore((s) => s.foodLogs);
  const { getLogsByMealType, getMealNutrition } = useCalorieStore();
  const habits = useHabitStore((s) => s.habits).filter((h) => h.is_active);
  const metrics = useMetricsStore((s) => s.metrics);
  const reviewDue = useEnergyStore((s) => s.state?.updateDue ?? false);
  const recent = metrics.filter((m) => m.date >= toDateString(subDays(new Date(), 60)));

  return (
    <>
      <FuelGauge date={today} />
      {reviewDue && (
        <Link href="/metrics#target" className="mt-5 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-brand px-4 py-3 font-semibold text-on-brand">
          Your weekly target check is ready <ChevronRight size={20} />
        </Link>
      )}
      <div className="mt-7 grid grid-cols-1 gap-9 lg:grid-cols-2 lg:gap-x-12">
        <NextWorkout today={today} />
        <Section title="Meals">
          <ul className="ledger border-y border-line">
            {MEAL_TYPES.map(({ value, label }) => {
              const names = getLogsByMealType(today, value).map((l) => l.food_name || l.food_item?.name).filter(Boolean);
              return (
                <li key={value}>
                  <button type="button" onClick={() => openFood({ meal: value })} className="ledger-row" aria-label={`Add to ${label.toLowerCase()}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{label}</span>
                      {names.length > 0 && <span className="block truncate text-[0.875rem] text-ink-2">{names.join(', ')}</span>}
                    </span>
                    {names.length > 0 && <Counter value={getMealNutrition(today, value).calories} className="text-[1.3125rem]" />}
                    <Plus size={22} className="text-ink-2" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
        <Section title="Habits" action={<Link href="/habits" className="flex min-h-11 items-center font-semibold underline decoration-line underline-offset-4">All habits</Link>}>
          <ul className="ledger border-y border-line">{habits.map((h) => <li key={h.id}><HabitRow habit={h} date={today} /></li>)}</ul>
          {habits.length === 0 && <p className="py-4 text-ink-2">No habits yet. Start with one you could do on a bad day.</p>}
        </Section>
        <Section title="Weight" action={<button type="button" onClick={openWeight} className="btn-quiet">Weigh in</button>}>
          {recent.length > 1 ? <WeightChart metrics={recent} /> : <p className="border-y border-line py-5 text-ink-2">{recent.length === 1 ? `${recent[0].weight_kg} kg so far. One more weigh-in starts your trend.` : 'Weigh in now and then. After two, you get a trend that ignores daily wobble.'}</p>}
        </Section>
      </div>
    </>
  );
}

/** The day's calories as a tank. Text turns dark where the liquid covers it. */
function FuelGauge({ date }: { date: string }) {
  const submerged = useRef<HTMLDivElement>(null);
  useCalorieStore((s) => s.foodLogs);
  const logging = useLogger((s) => !!s.food);
  const live = useCalorieStore.getState().getDailySummary(date);
  // Hold the gauge while the food sheet covers it, so the fill is seen when it closes.
  const [sum, setSum] = useState(live);
  if (!logging && sum.calories !== live.calories) setSum(live);
  const profile = useProfileStore((s) => s.profile);
  const target = profile?.daily_calorie_target || 2000;
  const eaten = Math.round(sum.calories);
  const over = eaten > target;
  const body = (wet: boolean) => (
    <GaugeText wet={wet} eaten={eaten} target={target} macros={[
      ['Protein', sum.protein_g, profile?.protein_target_g ?? 150],
      ['Carbs', sum.carbs_g, profile?.carbs_target_g ?? 200],
      ['Fat', sum.fat_g, profile?.fat_target_g ?? 65],
    ]} />
  );
  return (
    <section aria-label="Today's fuel" className="relative -mx-5 overflow-hidden bg-brand lg:mx-0 lg:mt-8 lg:rounded-[22px]">
      <Tank level={Math.min(1, eaten / target) * 0.9} color={over ? '--spill' : '--hi'} submerged={submerged} />
      <div className="relative text-on-brand">{body(false)}</div>
      <div ref={submerged} aria-hidden inert className="pointer-events-none absolute inset-0 text-on-hi" style={{ clipPath: 'inset(100% 0 0 0)' }}>{body(true)}</div>
    </section>
  );
}

function GaugeText({ wet, eaten, target, macros }: { wet: boolean; eaten: number; target: number; macros: [string, number, number][] }) {
  const over = eaten > target;
  return (
    <div className="px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-6 lg:px-8">
      <div className="flex min-h-11 items-center justify-between">
        <p className="text-[1rem] font-semibold">{format(new Date(), 'EEEE d MMMM')}</p>
        {wet ? <span className="btn-icon -mr-2.5"><Settings size={22} /></span> : <Link href="/settings" aria-label="Settings" className="btn-icon -mr-2.5 text-on-brand"><Settings size={22} /></Link>}
      </div>
      <div className="mt-5 lg:flex lg:items-end lg:justify-between">
        <div>
          <Counter value={Math.abs(target - eaten)} className="-ml-1 text-[min(118px,34vw)] font-bold lg:text-[150px]" label={`${Math.abs(target - eaten)} kilocalories ${over ? 'over' : 'left'}`} />
          <p className="title -mt-1 text-[1.5rem]">{over ? 'kcal over' : 'kcal left'}</p>
          <p className="mt-2 text-[1rem]"><Counter value={eaten} label={String(eaten)} /> eaten of {target.toLocaleString()}</p>
        </div>
        <dl className="mt-9 grid grid-cols-3 gap-5 lg:mt-0 lg:w-[440px]">
          {macros.map(([label, value, goal]) => (
            <div key={label}>
              <dt className="text-[0.9375rem] font-medium">{label}</dt>
              <dd className="mt-0.5"><Counter value={value} className="text-[1.625rem]" label={`${Math.round(value)}`} /><span className="num text-[1rem]"> / {goal} g</span>{goal > 0 && value > goal * 1.1 && <span className="block text-[0.875rem] font-semibold">{Math.round(value - goal)} g over</span>}</dd>
              <div aria-hidden className="mt-2 h-[7px] overflow-hidden rounded-full bg-current/25">
                <div className="h-full w-full origin-left rounded-full bg-current transition-transform duration-700 ease-(--glide)" style={{ transform: `scaleX(${goal > 0 ? Math.min(1, value / goal) : 0})` }} />
              </div>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function NextWorkout({ today }: { today: string }) {
  const active = useExerciseStore((s) => s.activeWorkout);
  const done = useExerciseStore((s) => s.workouts).filter((w) => w.date === today);
  const plan = useWorkoutPlannerStore((s) => s.weeklyPlan).find((d) => d.day === WEEKDAYS[getDay(new Date())]);
  const names = plan?.exercises.map((e) => e.exercise_name) ?? [];
  const [title, detail, action] = active
    ? [active.name, `Started ${format(new Date(active.start_time), 'h:mm a')}`, 'Resume']
    : done.length > 0
      ? [`${done[done.length - 1].name}, done`, `${done[done.length - 1].duration_minutes ?? 0} min, ${done[done.length - 1].exercises.length} exercises`, 'View']
      : names.length > 0
        ? [plan!.label, names.join(', '), 'Open']
        : [plan?.label || 'Nothing planned', 'No exercises added yet', 'Plan it'];
  return (
    <Section title="Training">
      <Link href="/exercise" className="card flex items-center gap-4 p-4">
        <span className="min-w-0 flex-1">
          <span className="heading block text-[1.375rem]">{title}</span>
          <span className="mt-1 line-clamp-2 block text-[0.9375rem] text-ink-2">{detail}</span>
        </span>
        <span className={cn(active || (done.length === 0 && names.length > 0) ? 'btn' : 'btn-quiet')}>{action}</span>
      </Link>
    </Section>
  );
}
