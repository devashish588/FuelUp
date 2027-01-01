'use client';
import { useEffect, useMemo, useState } from 'react';
import { Check, EllipsisVertical, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { buzz } from '@/components/motion/reduced';
import { useExerciseStore } from '@/stores/exercise-store';
import { useRest } from '@/stores/rest-store';
import { getProgressionGuidance } from '@/lib/exercise/progression';
import { lastSets } from '@/lib/exercise/records';
import { resolveEquipmentTags } from '@/lib/exercise/wiki';
import { cn, toDateString } from '@/lib/utils';
import type { ExerciseSet, Workout, WorkoutExercise } from '@/lib/types';
import { Barbell } from './barbell';
import { ExercisePicker } from './exercise-picker';
import { armChime } from './rest-bar';

/** Effort in plain words, stored on the usual 1 to 10 scale. */
const EFFORT = [{ rpe: 6, label: 'Easy' }, { rpe: 8, label: 'Good' }, { rpe: 9, label: 'Hard' }, { rpe: 10, label: 'All out' }];

export function ActiveWorkout({ workout, onFinished }: { workout: Workout; onFinished: (workout: Workout) => void }) {
  const { finishWorkout, cancelWorkout, addExerciseToWorkout, hasExerciseInWorkout } = useExerciseStore();
  const { preferred, setPreferred, stop } = useRest();
  const [picking, setPicking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const sets = workout.exercises.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;

  const finish = () => {
    const saved = finishWorkout();
    setFinishing(false);
    if (!saved) return toast('Tick off a set first, or discard the workout');
    stop();
    buzz([20, 60, 40]);
    onFinished(saved);
  };
  return (
    <div>
      <header className="sticky top-0 z-20 -mx-5 flex items-center gap-4 bg-ground/95 px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 backdrop-blur-sm lg:static lg:mx-0 lg:px-0 lg:pt-10">
        <div className="min-w-0 flex-1">
          <h1 className="title truncate text-[26px]">{workout.name}</h1>
          <p className="text-[15px] text-ink-2"><Elapsed since={workout.start_time} /> · {done} of {sets.length} sets</p>
        </div>
        <button type="button" className="btn" onClick={() => (done === sets.length && done > 0 ? finish() : setFinishing(true))}>Finish</button>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-petrol transition-transform duration-500 ease-(--glide)" style={{ transform: `scaleX(${sets.length ? done / sets.length : 0})` }} />
      </header>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {workout.exercises.map((we) => <ExerciseCard key={we.id} we={we} />)}
      </div>
      {workout.exercises.length === 0 && <p className="py-4 text-ink-2">Add your first exercise. FuelUp fills in what you lifted last time.</p>}
      <div className="mt-5 grid gap-3">
        <button type="button" className="btn-quiet min-h-14" onClick={() => setPicking(true)}><Plus size={20} /> Add exercise</button>
        <label className="flex min-h-14 items-center justify-between gap-3 border-y border-line">Rest after each set
          <select className="field w-32" value={preferred} onChange={(e) => setPreferred(Number(e.target.value))}>{[0, 30, 60, 90, 120, 150, 180, 240, 300].map((s) => <option key={s} value={s}>{s === 0 ? 'Off' : s < 60 ? `${s} sec` : `${s / 60} min`}</option>)}</select>
        </label>
      </div>

      <ExercisePicker open={picking} onClose={() => setPicking(false)} added={hasExerciseInWorkout} onAdd={(e) => { addExerciseToWorkout(e.id); setPicking(false); }} />
      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?">
        <p className="text-ink-2">{done > 0 ? `${done} ticked ${done === 1 ? 'set' : 'sets'} will be saved. The ${sets.length - done} you didn't tick won't.` : 'Nothing is ticked yet, so every set with reps filled in will be saved.'}</p>
        <div className="mt-5 grid gap-3">
          <button type="button" className="btn" onClick={finish}>Save workout</button>
          <button type="button" className="btn-quiet text-flare" onClick={() => { if (confirm('Discard this workout? Its sets will be lost.')) { cancelWorkout(); stop(); setFinishing(false); } }}>Discard workout</button>
        </div>
      </Sheet>
    </div>
  );
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return <span className="num text-[17px]">{s >= 3600 && `${Math.floor(s / 3600)}:`}{String(Math.floor(s / 60) % 60).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

function ExerciseCard({ we }: { we: WorkoutExercise }) {
  const { workouts, exercises, updateSet, addSetToExercise, removeExerciseFromWorkout, getExerciseSessions } = useExerciseStore();
  const exercise = exercises.find((e) => e.id === we.exercise_id) ?? we.exercise;
  const last = useMemo(() => lastSets(workouts, we.exercise_id), [workouts, we.exercise_id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sessions change only when workouts do
  const advice = useMemo(() => getProgressionGuidance(getExerciseSessions(we.exercise_id), toDateString()), [workouts, we.exercise_id]);
  const [options, setOptions] = useState(false);
  const next = we.sets.find((s) => !s.done) ?? we.sets[we.sets.length - 1];
  const usesBar = !!exercise && resolveEquipmentTags(exercise).includes('barbell');
  const suggestion = advice.suggestion && we.sets.every((s) => !s.done) ? advice.suggestion : null;
  const applied = suggestion && we.sets.every((s) => s.weight_kg === suggestion.weight_kg && s.reps === suggestion.reps);

  const addSet = () => {
    const from = we.sets[we.sets.length - 1];
    addSetToExercise(we.id, { set_number: we.sets.length + 1, weight_kg: from?.weight_kg ?? last[0]?.weight_kg ?? null, reps: from?.reps ?? last[0]?.reps ?? null, duration_seconds: null, distance_km: null, is_warmup: false, is_pr: false, rpe: null });
  };
  return (
    <section className="card overflow-hidden pt-3" aria-label={exercise?.name}>
      <div className="flex items-start gap-2 px-4">
        <div className="min-w-0 flex-1 pt-1.5">
          <h2 className="heading text-[20px]">{exercise?.name ?? 'Exercise'}</h2>
          {last.length > 0 && <p className="text-[14px] text-ink-2">Last time {last.map((s) => (s.weight_kg ? `${s.weight_kg} × ${s.reps}` : s.reps)).join(', ')}</p>}
        </div>
        <button type="button" className="btn-icon -mr-2" aria-label={`Options for ${exercise?.name}`} onClick={() => setOptions(true)}><EllipsisVertical size={20} /></button>
      </div>
      {suggestion && !applied && (
        <div className="mx-4 mt-2 flex items-center gap-3 border-y border-line py-2">
          <p className="flex-1 text-[14px] text-ink-2">{nudge(advice.latest?.loadedTop ?? null, suggestion) ?? advice.rationale}</p>
          <button type="button" className="btn-quiet shrink-0" onClick={() => we.sets.forEach((s) => updateSet(we.id, s.id, { weight_kg: suggestion.weight_kg, reps: suggestion.reps }))}>Use {suggestion.weight_kg ? `${suggestion.weight_kg} × ` : ''}{suggestion.reps}</button>
        </div>
      )}
      {usesBar && next && (next.weight_kg ?? 0) > 0 && <div className="mx-4 mt-3"><Barbell weight={next.weight_kg!} /></div>}
      <div aria-hidden className="mt-3 grid grid-cols-[44px_1fr_1fr_56px] gap-2 px-4 text-[13px] text-ink-2"><span>Set</span><span className="text-center">kg</span><span className="text-center">Reps</span><span /></div>
      <ul className="mt-1">{we.sets.map((set, i) => <SetRow key={set.id} we={we} set={set} index={i} />)}</ul>
      <button type="button" onClick={addSet} className="mt-1 flex min-h-13 w-full items-center justify-center gap-2 border-t border-line font-semibold"><Plus size={18} /> Add set</button>
      <Sheet open={options} onClose={() => setOptions(false)} title={exercise?.name ?? 'Exercise'}>
        <ul className="ledger">
          <li><button type="button" className="ledger-row font-semibold" onClick={() => {
            addSetToExercise(we.id, { set_number: we.sets.length + 1, weight_kg: next?.weight_kg ? Math.round((next.weight_kg * 0.5) / 2.5) * 2.5 : null, reps: 8, duration_seconds: null, distance_km: null, is_warmup: true, is_pr: false, rpe: null });
            setOptions(false);
          }}>Add a warm-up set</button></li>
          <li><button type="button" className="ledger-row font-semibold text-flare" onClick={() => removeExerciseFromWorkout(we.id)}>Remove exercise</button></li>
        </ul>
      </Sheet>
    </section>
  );
}

/** Why this suggestion, in one short line. */
function nudge(last: { weight_kg: number; reps: number } | null, next: { weight_kg: number | null; reps: number }): string | null {
  if (!last || next.weight_kg === null) return null;
  if (next.weight_kg > last.weight_kg) return 'You managed that well. Try a small step up.';
  if (next.weight_kg === last.weight_kg && next.reps > last.reps) return 'Same weight, one more rep.';
  return null;
}

function SetRow({ we, set, index }: { we: WorkoutExercise; set: ExerciseSet; index: number }) {
  const { updateSet, removeSet } = useExerciseStore();
  const startRest = useRest((s) => s.start);
  const [rating, setRating] = useState(false);
  const change = (updates: Partial<ExerciseSet>) => updateSet(we.id, set.id, updates);
  const number = (raw: string) => (raw === '' ? null : Math.max(0, parseFloat(raw) || 0));
  const tick = () => {
    if (set.done) { change({ done: false }); setRating(false); return; }
    change({ done: true });
    armChime();
    buzz(18);
    setRating(!set.is_warmup);
    startRest();
  };
  const working = we.sets.slice(0, index + 1).filter((s) => !s.is_warmup).length;
  return (
    <li className={cn('px-4 transition-colors duration-300', set.done && 'flash bg-carbs/12')}>
      <div className="grid grid-cols-[44px_1fr_1fr_56px] items-center gap-2 py-1.5">
        <button type="button" className="num h-12 rounded-lg text-[18px] text-ink-2" aria-label={set.is_warmup ? 'Warm-up set. Make it a working set' : `Set ${working}. Make it a warm-up`} onClick={() => change({ is_warmup: !set.is_warmup })}>{set.is_warmup ? <span className="text-[14px]">Warm</span> : working}</button>
        <input type="number" inputMode="decimal" min={0} step="any" value={set.weight_kg ?? ''} placeholder="–" onChange={(e) => change({ weight_kg: number(e.target.value) })} onFocus={(e) => e.target.select()} aria-label={`Set ${index + 1} weight in kilograms`} className="field num min-h-12 px-1 text-center text-[22px]" />
        <input type="number" inputMode="numeric" min={0} value={set.reps ?? ''} placeholder="–" onChange={(e) => { const n = number(e.target.value); change({ reps: n === null ? null : Math.round(n) }); }} onFocus={(e) => e.target.select()} aria-label={`Set ${index + 1} reps`} className="field num min-h-12 px-1 text-center text-[22px]" />
        <button type="button" disabled={!set.reps} onClick={tick} aria-pressed={!!set.done} aria-label={`Set ${index + 1} done`}
          className={cn('relative grid h-12 w-14 place-items-center overflow-hidden rounded-xl border-[1.5px] transition-[scale] active:scale-90 disabled:opacity-40', set.done ? 'border-hi text-on-hi' : 'border-ink-2')}>
          <span aria-hidden className="absolute inset-0 bg-hi transition-[scale] duration-400 ease-(--settle)" style={{ scale: set.done ? 1 : 0 }} />
          <Check key={String(!!set.done)} size={26} strokeWidth={3} className={cn('relative', set.done && 'stamp')} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {set.done && rating && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 38 }} className="overflow-hidden">
            <div role="group" aria-label="How hard was it?" className="grid grid-cols-4 gap-1.5 pt-1 pb-3">
              {EFFORT.map((e) => <button key={e.rpe} type="button" aria-pressed={set.rpe === e.rpe} className="chip justify-center px-1" onClick={() => { change({ rpe: e.rpe }); buzz(8); setTimeout(() => setRating(false), 220); }}>{e.label}</button>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {!set.done && we.sets.length > 1 && index === we.sets.length - 1 && <button type="button" onClick={() => removeSet(we.id, set.id)} className="-mt-1 min-h-11 text-[14px] text-ink-2 underline underline-offset-4">Remove last set</button>}
    </li>
  );
}
