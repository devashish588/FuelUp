'use client';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, EllipsisVertical, Play, Plus } from 'lucide-react';
import { getDay } from 'date-fns';
import { motion } from 'motion/react';
import { PageHeader } from '@/components/layout/header';
import { EmptyState, Section } from '@/components/ui/card';
import { confirmSheet } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { Sheet } from '@/components/ui/sheet';
import { ActiveWorkout } from '@/components/train/active-workout';
import { ExercisePicker } from '@/components/train/exercise-picker';
import { SummaryBody, WorkoutSummary } from '@/components/train/summary';
import { useExerciseStore } from '@/stores/exercise-store';
import { useWorkoutPlannerStore, type DayPlan, type RoutineExercise } from '@/stores/workout-planner-store';
import { measureOf } from '@/lib/exercise/records';
import { calculateWorkoutVolume } from '@/lib/calculations/workout';
import { cn, formatDate } from '@/lib/utils';
import type { Workout } from '@/lib/types';

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const isExtra = (day: string) => day.startsWith('routine-');

export default function TrainPage() {
  const active = useExerciseStore((s) => s.activeWorkout);
  const [finished, setFinished] = useState<Workout | null>(null);
  return (
    <>
      {active ? <ActiveWorkout key={active.id} workout={active} onFinished={setFinished} /> : <Plan />}
      <WorkoutSummary workout={finished} onClose={() => setFinished(null)} />
    </>
  );
}

function Plan() {
  const todayKey = WEEK[(getDay(new Date()) + 6) % 7];
  const { weeklyPlan, addRoutine } = useWorkoutPlannerStore();
  const { workouts, startWorkout, removeWorkout, restoreWorkout, editWorkout } = useExerciseStore();
  const [day, setDay] = useState(todayKey);
  const [browse, setBrowse] = useState(false);
  const [viewing, setViewing] = useState<Workout | null>(null);
  const [all, setAll] = useState(false);
  const history = useMemo(() => [...workouts].sort((a, b) => b.start_time.localeCompare(a.start_time)), [workouts]);
  const extras = weeklyPlan.filter((p) => isExtra(p.day));
  const plan = weeklyPlan.find((p) => p.day === day) ?? weeklyPlan.find((p) => p.day === todayKey) ?? { day: todayKey, label: 'Workout', exercises: [] };
  const repeat = (w: Workout) => { setViewing(null); startWorkout(w.name, w.exercises.map((e) => ({ exercise_id: e.exercise_id, sets: e.sets.filter((s) => !s.is_warmup).length, reps: '8' }))); };

  return (
    <>
      <PageHeader title="Train" rightAction={<button type="button" className="btn-quiet" onClick={() => setBrowse(true)}>Exercises</button>} />
      <div className="lg:grid lg:grid-cols-[1fr_380px] lg:items-start lg:gap-12">
        <div>
          <div className="grid grid-cols-7" role="group" aria-label="Day">
            {WEEK.map((key) => {
              const on = key === plan.day, filled = (weeklyPlan.find((p) => p.day === key)?.exercises.length ?? 0) > 0;
              return (
                <button key={key} type="button" aria-pressed={on} aria-label={`${key}${key === todayKey ? ', today' : ''}${filled ? ', planned' : ''}`} onClick={() => setDay(key)} className="relative grid h-14 place-items-center content-center gap-1">
                  {on && <motion.span layoutId="plan-day" className="absolute inset-x-0.5 inset-y-0 rounded-xl bg-brand" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                  <span className={cn('relative text-[0.9375rem] capitalize', on ? 'font-bold text-on-brand' : key === todayKey ? 'font-bold' : 'text-ink-2')}>{key.slice(0, 3)}</span>
                  <span className={cn('relative h-1 w-1 rounded-full', filled ? (on ? 'bg-hi' : 'bg-ink-2') : 'bg-transparent')} />
                </button>
              );
            })}
          </div>
          <Routine key={plan.day} plan={plan} />
          <button type="button" className="mt-2 flex min-h-12 w-full items-center justify-center font-semibold text-ink-2 underline decoration-line underline-offset-4" onClick={() => startWorkout('Workout')}>Start without a plan</button>
        </div>
        <div className="mt-8 grid gap-9 lg:mt-0">
          <Section title="Other routines" action={<button type="button" className="btn-icon -mr-2.5" aria-label="New routine" onClick={() => setDay(addRoutine('New routine'))}><Plus size={22} /></button>}>
            {extras.length === 0 ? <p className="text-ink-2">For workouts not tied to a day, such as travel or a home session. Make as many as you like.</p> : (
              <ul className="ledger border-y border-line">{extras.map((r) => <li key={r.day}><button type="button" aria-pressed={r.day === plan.day} onClick={() => { setDay(r.day); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="ledger-row"><span className="flex-1 font-semibold">{r.label}</span><span className="text-[0.875rem] text-ink-2">{r.exercises.length} exercises</span></button></li>)}</ul>
            )}
          </Section>
          <Section title="History" action={<button type="button" className="btn-quiet" onClick={() => { editWorkout(); window.scrollTo(0, 0); }}>Add a past one</button>}>
            {history.length === 0 ? <p className="text-ink-2">Finished workouts show up here, ready to repeat.</p> : (
              <ul className="ledger border-y border-line">
                {history.slice(0, all ? undefined : 6).map((w) => (
                  <li key={w.id}><button type="button" onClick={() => setViewing(w)} className="ledger-row">
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{w.name}</span><span className="text-[0.875rem] text-ink-2">{formatDate(w.date)}, {w.duration_minutes ?? 0} min</span></span>
                    {calculateWorkoutVolume(w.exercises) > 0 && <span className="num text-[1.125rem]">{Math.round(calculateWorkoutVolume(w.exercises)).toLocaleString()}<span className="text-[0.875rem] text-ink-2"> kg</span></span>}
                  </button></li>
                ))}
              </ul>
            )}
            {!all && history.length > 6 && <button type="button" className="btn-quiet mt-3" onClick={() => setAll(true)}>Show all {history.length}</button>}
          </Section>
        </div>
      </div>
      <ExercisePicker open={browse} onClose={() => setBrowse(false)} />
      <Sheet open={!!viewing} onClose={() => setViewing(null)} tall title={viewing?.name ?? 'Workout'} footer={viewing ? <div className="flex gap-2"><button type="button" className="btn flex-1" onClick={() => repeat(viewing)}>Do it again</button><button type="button" className="btn-quiet min-h-13" onClick={() => { setViewing(null); editWorkout(viewing); window.scrollTo(0, 0); }}>Edit</button><button type="button" className="btn-quiet min-h-13 text-flare" onClick={() => { const gone = viewing; removeWorkout(gone.id); setViewing(null); toast('Workout deleted', { label: 'Undo', run: () => restoreWorkout(gone) }); }}>Delete</button></div> : undefined}>
        {viewing && <SummaryBody workout={viewing} />}
      </Sheet>
    </>
  );
}

function Routine({ plan }: { plan: DayPlan }) {
  const { updateDayLabel, addExerciseToDay, removeRoutine } = useWorkoutPlannerStore();
  const startWorkout = useExerciseStore((s) => s.startWorkout);
  const exercises = useExerciseStore((s) => s.exercises);
  const measure = (e: RoutineExercise) => measureOf(exercises.find((x) => x.id === e.exercise_id));
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<RoutineExercise | null>(null);
  const sets = plan.exercises.reduce((n, e) => n + e.sets, 0);
  return (
    <section className="rise mt-5" aria-label={plan.label}>
      <input value={plan.label} onChange={(e) => updateDayLabel(plan.day, e.target.value)} aria-label="Routine name" maxLength={60} className="title -ml-2 min-h-12 w-full rounded-lg border-b-2 border-transparent bg-transparent px-2 py-1 text-[1.875rem] hover:border-line focus:border-ink focus:outline-none" />
      {plan.exercises.length === 0 ? (
        <div className="mt-2"><EmptyState message="Nothing here yet. Add the exercises you want, and next time they start with the weights you last used." action="Add exercises" onAction={() => setPicking(true)} /></div>
      ) : (
        <>
          <p className="text-ink-2">{plan.exercises.length} {plan.exercises.length === 1 ? 'exercise' : 'exercises'}, {sets} sets, about {Math.round((sets * 2.7) / 5) * 5 || 5} minutes</p>
          <ol className="ledger mt-3 border-y border-line">
            {plan.exercises.map((e) => <li key={e.id}><button type="button" className="ledger-row" onClick={() => setEditing(e)}><span className="min-w-0 flex-1 truncate font-semibold">{e.exercise_name}</span><span className="num text-[1.125rem]">{measure(e) === 'load' ? `${e.sets} × ${e.reps}` : `${e.sets} ${e.sets === 1 ? 'set' : 'sets'}`}</span><EllipsisVertical size={18} className="text-ink-2" /></button></li>)}
          </ol>
          <div className="mt-4 flex gap-3">
            <button type="button" className="btn flex-1" onClick={() => startWorkout(plan.label || 'Workout', plan.exercises)}><Play size={19} fill="currentColor" /> Start {plan.label || 'workout'}</button>
            <button type="button" className="btn-quiet min-h-13 w-14 p-0" aria-label="Add exercise" onClick={() => setPicking(true)}><Plus size={22} /></button>
          </div>
        </>
      )}
      {isExtra(plan.day) && <button type="button" className="mt-3 min-h-11 text-[0.9375rem] text-flare underline underline-offset-4" onClick={async () => { if (plan.exercises.length === 0 || (await confirmSheet({ title: `Delete ${plan.label}?`, body: 'Workouts you already did stay in your history.', yes: 'Delete routine' }))) removeRoutine(plan.day); }}>Delete routine</button>}
      <ExercisePicker open={picking} onClose={() => setPicking(false)} added={(id) => plan.exercises.some((e) => e.exercise_id === id)} onAdd={(e) => addExerciseToDay(plan.day, e.name, e.id, 3, '8-12')} />
      <EditTarget plan={plan} id={editing?.id ?? null} name={editing?.exercise_name ?? ''} onClose={() => setEditing(null)} />
    </section>
  );
}

function EditTarget({ plan, id, name, onClose }: { plan: DayPlan; id: string | null; name: string; onClose: () => void }) {
  const { updateExercise, moveExercise, removeExerciseFromDay } = useWorkoutPlannerStore();
  const at = plan.exercises.findIndex((e) => e.id === id);
  const e = plan.exercises[at];
  const load = useExerciseStore((s) => measureOf(s.exercises.find((x) => x.id === e?.exercise_id)) === 'load');
  return (
    <Sheet open={!!id} onClose={onClose} title={name}>
      {e && (
        <div className="grid gap-5">
          <div><p className="mb-1.5 text-[0.9375rem] font-medium">Sets</p><div role="radiogroup" aria-label="Sets" className="grid grid-cols-6 gap-1.5">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" role="radio" aria-checked={e.sets === n} className="chip justify-center px-0" onClick={() => updateExercise(plan.day, e.id, { sets: n })}>{n}</button>)}</div></div>
          {load && <div><p className="mb-1.5 text-[0.9375rem] font-medium">Reps</p><div role="radiogroup" aria-label="Reps" className="grid grid-cols-5 gap-1.5">{['3-5', '5-8', '8-12', '12-15', '15-20'].map((r) => <button key={r} type="button" role="radio" aria-checked={e.reps === r} className="chip justify-center px-0" onClick={() => updateExercise(plan.day, e.id, { reps: r })}>{r}</button>)}</div></div>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-quiet" disabled={at === 0} onClick={() => moveExercise(plan.day, e.id, -1)}><ArrowUp size={18} /> Earlier</button>
            <button type="button" className="btn-quiet" disabled={at === plan.exercises.length - 1} onClick={() => moveExercise(plan.day, e.id, 1)}><ArrowDown size={18} /> Later</button>
          </div>
          <button type="button" className="btn-quiet text-flare" onClick={() => { removeExerciseFromDay(plan.day, e.id); onClose(); }}>Remove from routine</button>
        </div>
      )}
    </Sheet>
  );
}
