'use client';
import { useEffect, useMemo, useState } from 'react';
import { Check, EllipsisVertical, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { confirmSheet } from '@/components/ui/confirm';
import { NumberField } from '@/components/ui/number-field';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { buzz } from '@/components/motion/reduced';
import { useExerciseStore } from '@/stores/exercise-store';
import { useRest } from '@/stores/rest-store';
import { calculateWorkoutDurationMinutes } from '@/lib/calculations/workout';
import { getProgressionGuidance, weightStep } from '@/lib/exercise/progression';
import { isFilled, lastSets, measureOf, setText, type Measure } from '@/lib/exercise/records';
import { resolveEquipmentTags } from '@/lib/exercise/wiki';
import { cn, formatDate, toDateString } from '@/lib/utils';
import type { ExerciseSet, Workout, WorkoutExercise } from '@/lib/types';
import { Barbell } from './barbell';
import { ExercisePicker } from './exercise-picker';
import { armChime } from './rest-bar';

/** Effort in plain words, stored on the usual 1 to 10 scale. */
const EFFORT = [{ rpe: 6, label: 'Easy' }, { rpe: 8, label: 'Good' }, { rpe: 9, label: 'Hard' }, { rpe: 10, label: 'All out' }];

/** Past this, someone probably forgot to press Finish. */
const LONG_MINUTES = 180;

export function ActiveWorkout({ workout, onFinished }: { workout: Workout; onFinished: (workout: Workout) => void }) {
  const { finishWorkout, cancelWorkout, updateWorkout, addExerciseToWorkout, hasExerciseInWorkout } = useExerciseStore();
  const { preferred, setPreferred, stop } = useRest();
  const [picking, setPicking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [minutes, setMinutes] = useState<number | null>(null);
  const sets = workout.exercises.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;
  const editing = !!workout.editing;
  const long = !editing && minutes !== null;

  const ask = () => {
    const open = calculateWorkoutDurationMinutes(workout.start_time);
    // A fair guess to start from: about three minutes a set.
    const guess = open > LONG_MINUTES ? Math.max(10, Math.round((Math.max(done, 1) * 3) / 5) * 5) : null;
    setMinutes(guess);
    if (guess === null && done === sets.length && done > 0) finish(null); else setFinishing(true);
  };
  const finish = (took: number | null) => {
    const saved = finishWorkout(took ?? undefined);
    setFinishing(false);
    if (!saved) return toast(editing ? 'Add at least one set, or delete the workout instead' : 'Fill in a set first, or discard the workout');
    stop();
    if (editing) return toast('Workout saved');
    buzz([20, 60, 40]);
    onFinished(saved);
  };
  const discard = async () => {
    setFinishing(false);
    if (done > 0 && !(await confirmSheet({ title: 'Discard this workout?', body: `The ${done} ${done === 1 ? 'set' : 'sets'} you ticked will be lost.`, yes: 'Discard it', no: 'Keep training' }))) return;
    cancelWorkout();
    stop();
  };
  return (
    <div>
      <header className="sticky top-0 z-20 -mx-5 flex items-center gap-4 bg-ground/95 px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 backdrop-blur-sm lg:static lg:mx-0 lg:px-0 lg:pt-10">
        <div className="min-w-0 flex-1">
          <h1 className="title truncate text-[1.625rem]">{workout.name}</h1>
          <p className="text-[0.9375rem] text-ink-2">{editing ? `${formatDate(workout.date)}, ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}` : <><Elapsed since={workout.start_time} /> · {done} of {sets.length} sets</>}</p>
        </div>
        {editing && <button type="button" className="btn-quiet" onClick={cancelWorkout}>Cancel</button>}
        <button type="button" className="btn" onClick={() => (editing ? finish(null) : ask())}>{editing ? 'Save' : 'Finish'}</button>
        {!editing && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-brand transition-transform duration-500 ease-(--glide)" style={{ transform: `scaleX(${sets.length ? done / sets.length : 0})` }} />}
      </header>

      {editing && (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <label className="col-span-2 grid gap-1 text-[0.9375rem] font-medium">Name<input className="field" maxLength={60} value={workout.name} onChange={(e) => updateWorkout({ name: e.target.value })} /></label>
          <label className="grid gap-1 text-[0.9375rem] font-medium">Date<input type="date" className="field" max={toDateString()} value={workout.date} onChange={(e) => e.target.value && updateWorkout({ date: e.target.value })} /></label>
          <label className="grid gap-1 text-[0.9375rem] font-medium">Minutes<NumberField whole max={1440} className="field" value={workout.duration_minutes} onValue={(duration_minutes) => updateWorkout({ duration_minutes })} /></label>
        </div>
      )}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {workout.exercises.map((we) => <ExerciseCard key={we.id} we={we} editing={editing} />)}
      </div>
      {workout.exercises.length === 0 && <p className="py-4 text-ink-2">Add your first exercise. FuelUp fills in what you did last time.</p>}
      <div className="mt-5 grid gap-3">
        <button type="button" className="btn-quiet min-h-14" onClick={() => setPicking(true)}><Plus size={20} /> Add exercise</button>
        {!editing && <label className="flex min-h-14 items-center justify-between gap-3 border-y border-line">Rest after each set
          <select className="field w-32" value={preferred} onChange={(e) => setPreferred(Number(e.target.value))}>{[0, 30, 60, 90, 120, 150, 180, 240, 300].map((s) => <option key={s} value={s}>{s === 0 ? 'Off' : s < 60 ? `${s} sec` : `${s / 60} min`}</option>)}</select>
        </label>}
        <label className="grid gap-1 text-[0.9375rem] font-medium">Notes<textarea className="field min-h-20 py-3" rows={2} maxLength={2000} value={workout.notes} onChange={(e) => updateWorkout({ notes: e.target.value })} /></label>
      </div>

      <ExercisePicker open={picking} onClose={() => setPicking(false)} added={hasExerciseInWorkout} onAdd={(e) => { addExerciseToWorkout(e.id); setPicking(false); }} />
      <Sheet open={finishing} onClose={() => setFinishing(false)} title={done > 0 ? 'Finish workout?' : 'Nothing is ticked yet'}>
        <div className="grid gap-5">
          <p className="text-ink-2">{done === 0 ? 'Tick sets as you do them. If you did them all already, you can save everything that’s filled in.' : done < sets.length ? `${done} ticked ${done === 1 ? 'set' : 'sets'} will be saved. The ${sets.length - done} you didn't tick won't.` : 'Every set is ticked.'}</p>
          {long && done > 0 && <label className="grid gap-1 font-medium">This has been open for over {Math.floor(calculateWorkoutDurationMinutes(workout.start_time) / 60)} hours. How many minutes did you train?<NumberField whole max={1440} className="field num h-16 text-[1.875rem]" value={minutes} onValue={(n) => setMinutes(n ?? 0)} /></label>}
          <div className="grid gap-3">
            {done > 0 ? <button type="button" className="btn" onClick={() => finish(minutes || null)}>Save workout</button> : <button type="button" className="btn" onClick={() => setFinishing(false)}>Keep training</button>}
            {done === 0 && sets.some(isFilled) && <button type="button" className="btn-quiet" onClick={() => finish(minutes || null)}>I did all of it, save it</button>}
            <button type="button" className="btn-quiet text-flare" onClick={() => void discard()}>Discard workout</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return <span className="num text-[1.0625rem]">{s >= 3600 && `${Math.floor(s / 3600)}:`}{String(Math.floor(s / 60) % 60).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

function ExerciseCard({ we, editing }: { we: WorkoutExercise; editing: boolean }) {
  const { workouts, exercises, updateSet, addSetToExercise, removeExerciseFromWorkout, getExerciseSessions } = useExerciseStore();
  const exercise = exercises.find((e) => e.id === we.exercise_id) ?? we.exercise;
  const last = useMemo(() => lastSets(workouts, we.exercise_id), [workouts, we.exercise_id]);
  const measure = measureOf(exercise);
  const step = exercise ? weightStep(resolveEquipmentTags(exercise)) : undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sessions change only when workouts do
  const advice = useMemo(() => getProgressionGuidance(getExerciseSessions(we.exercise_id), toDateString(), { step }), [workouts, we.exercise_id, step]);
  const [options, setOptions] = useState(false);
  const next = we.sets.find((s) => !s.done) ?? we.sets[we.sets.length - 1];
  const usesBar = !!exercise && resolveEquipmentTags(exercise).includes('barbell');
  const working = we.sets.filter((s) => !s.is_warmup);
  const suggestion = !editing && measure === 'load' && advice.suggestion && we.sets.every((s) => !s.done) ? advice.suggestion : null;
  const applied = suggestion && working.every((s) => s.weight_kg === suggestion.weight_kg && s.reps === suggestion.reps);

  const addSet = () => {
    const from = we.sets[we.sets.length - 1];
    addSetToExercise(we.id, { set_number: we.sets.length + 1, weight_kg: from?.weight_kg ?? last[0]?.weight_kg ?? null, reps: from?.reps ?? last[0]?.reps ?? null, duration_seconds: from?.duration_seconds ?? null, distance_km: from?.distance_km ?? null, is_warmup: false, is_pr: false, rpe: null, done: editing });
  };
  return (
    <section className="card overflow-hidden pt-3" aria-label={exercise?.name}>
      <div className="flex items-start gap-2 px-4">
        <div className="min-w-0 flex-1 pt-1.5">
          <h2 className="heading text-[1.25rem]">{exercise?.name ?? 'Exercise'}</h2>
          {last.length > 0 && !editing && <p className="text-[0.875rem] text-ink-2">Last time {last.map(setText).join(measure === 'load' ? ', ' : '; ')}</p>}
        </div>
        <button type="button" className="btn-icon -mr-2" aria-label={`Options for ${exercise?.name}`} onClick={() => setOptions(true)}><EllipsisVertical size={20} /></button>
      </div>
      {suggestion && !applied && (
        <div className="mx-4 mt-2 flex items-center gap-3 border-y border-line py-2">
          <p className="flex-1 text-[0.875rem] text-ink-2">{nudge(advice.latest?.loadedTop ?? null, suggestion) ?? advice.rationale}</p>
          <button type="button" className="btn-quiet shrink-0" onClick={() => working.forEach((s) => updateSet(we.id, s.id, { weight_kg: suggestion.weight_kg, reps: suggestion.reps }))}>Use {suggestion.weight_kg ? `${suggestion.weight_kg} × ` : ''}{suggestion.reps}</button>
        </div>
      )}
      {usesBar && next && (next.weight_kg ?? 0) > 0 && <div className="mx-4 mt-3"><Barbell weight={next.weight_kg!} /></div>}
      <div aria-hidden className="mt-3 grid grid-cols-[44px_1fr_1fr_56px] gap-2 px-4 text-[0.8125rem] text-ink-2"><span>Set</span>{COLUMNS[measure].map((label) => <span key={label} className="text-center">{label}</span>)}<span /></div>
      <ul className="mt-1">{we.sets.map((set, i) => <SetRow key={set.id} we={we} set={set} index={i} measure={measure} editing={editing} />)}</ul>
      <button type="button" onClick={addSet} className="mt-1 flex min-h-13 w-full items-center justify-center gap-2 border-t border-line font-semibold"><Plus size={18} /> Add set</button>
      <Sheet open={options} onClose={() => setOptions(false)} title={exercise?.name ?? 'Exercise'}>
        <ul className="ledger">
          {measure === 'load' && <li><button type="button" className="ledger-row font-semibold" onClick={() => {
            const first = working[0]?.weight_kg;
            addSetToExercise(we.id, { set_number: 1, weight_kg: first ? Math.max(usesBar ? 20 : 0, Math.round((first * 0.5) / 2.5) * 2.5) || null : null, reps: 8, duration_seconds: null, distance_km: null, is_warmup: true, is_pr: false, rpe: null, done: editing });
            setOptions(false);
          }}>Add a warm-up set</button></li>}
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

const COLUMNS: Record<Measure, [string, string]> = { load: ['kg', 'Reps'], time: ['min', 'sec'], cardio: ['min', 'km'] };

function SetRow({ we, set, index, measure, editing }: { we: WorkoutExercise; set: ExerciseSet; index: number; measure: Measure; editing: boolean }) {
  const { updateSet, removeSet } = useExerciseStore();
  const { start: startRest, stop: stopRest } = useRest();
  const [rating, setRating] = useState(false);
  const [options, setOptions] = useState(false);
  const change = (updates: Partial<ExerciseSet>) => updateSet(we.id, set.id, updates);
  const tick = () => {
    if (set.done) { change({ done: false }); setRating(false); if (!editing) stopRest(); return; }
    change({ done: true });
    buzz(18);
    setRating(!set.is_warmup);
    if (editing) return;
    armChime();
    startRest();
  };
  const working = we.sets.slice(0, index + 1).filter((s) => !s.is_warmup).length;
  const name = set.is_warmup ? 'Warm-up set' : `Set ${working}`;
  const seconds = set.duration_seconds ?? 0;
  const box = 'field num min-h-12 px-1 text-center text-[1.375rem]';
  return (
    <li className={cn('px-4 transition-colors duration-300', set.done && !editing && 'flash bg-carbs/12')}>
      <div className="grid grid-cols-[44px_1fr_1fr_56px] items-center gap-2 py-1.5">
        <button type="button" className="num h-12 rounded-lg text-[1.125rem] text-ink-2 underline decoration-line underline-offset-4" aria-label={`${name}. Options`} onClick={() => setOptions(true)}>{set.is_warmup ? <span className="text-[0.875rem]">Warm</span> : working}</button>
        {measure === 'load' && <>
          <NumberField value={set.weight_kg} max={1000} placeholder="–" onValue={(weight_kg) => change({ weight_kg })} aria-label={`${name} weight in kilograms`} className={box} />
          <NumberField whole value={set.reps} max={9999} placeholder="–" onValue={(reps) => change({ reps })} aria-label={`${name} reps`} className={box} />
        </>}
        {measure === 'time' && <>
          <NumberField whole value={set.duration_seconds === null ? null : Math.floor(seconds / 60)} max={600} placeholder="–" onValue={(m) => change({ duration_seconds: (m ?? 0) * 60 + (seconds % 60) })} aria-label={`${name} minutes`} className={box} />
          <NumberField whole value={set.duration_seconds === null ? null : seconds % 60} max={59} placeholder="–" onValue={(s) => change({ duration_seconds: seconds - (seconds % 60) + (s ?? 0) })} aria-label={`${name} seconds`} className={box} />
        </>}
        {measure === 'cardio' && <>
          <NumberField value={set.duration_seconds === null ? null : Math.round(seconds / 6) / 10} max={1440} placeholder="–" onValue={(m) => change({ duration_seconds: m === null ? null : Math.round(m * 60) })} aria-label={`${name} minutes`} className={box} />
          <NumberField value={set.distance_km} max={500} placeholder="–" onValue={(distance_km) => change({ distance_km })} aria-label={`${name} distance in kilometres`} className={box} />
        </>}
        <button type="button" disabled={!isFilled(set)} onClick={tick} aria-pressed={!!set.done} aria-label={`${name} done`}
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
      <Sheet open={options} onClose={() => setOptions(false)} title={name}>
        <ul className="ledger">
          {measure === 'load' && <li><button type="button" className="ledger-row font-semibold" onClick={() => { change({ is_warmup: !set.is_warmup }); setOptions(false); }}>{set.is_warmup ? 'Count it as a working set' : 'Make it a warm-up'}</button></li>}
          <li><button type="button" className="ledger-row font-semibold" onClick={() => { setRating(true); change({ done: true }); setOptions(false); }}>Rate how hard it was</button></li>
          <li><button type="button" className="ledger-row font-semibold text-flare" onClick={() => removeSet(we.id, set.id)}>Remove set</button></li>
        </ul>
      </Sheet>
    </li>
  );
}
