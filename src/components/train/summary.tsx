'use client';
import { BodyView } from '@/components/body/body-view';
import { Burst } from '@/components/motion/burst';
import { FaceRow, PumpFace } from '@/components/today/pump-face';
import { Sheet } from '@/components/ui/sheet';
import { useExerciseStore } from '@/stores/exercise-store';
import { calculateWorkoutVolume } from '@/lib/calculations/workout';
import { muscleLoad, newRecords, setText } from '@/lib/exercise/records';
import type { Workout } from '@/lib/types';

/** What just happened: the numbers, the records, and the muscles that did it. */
export function WorkoutSummary({ workout, onClose }: { workout: Workout | null; onClose: () => void }) {
  return <Sheet open={!!workout} onClose={onClose} tall title={workout?.name ?? 'Workout'} footer={<button type="button" className="btn w-full" onClick={onClose}>Done</button>}>{workout && <SummaryBody workout={workout} />}</Sheet>;
}

export function SummaryBody({ workout }: { workout: Workout }) {
  const { workouts, exercises } = useExerciseStore();
  const name = (id: string) => exercises.find((e) => e.id === id)?.name ?? workout.exercises.find((e) => e.exercise_id === id)?.exercise?.name ?? 'Exercise';
  const records = newRecords(workout, workouts.filter((w) => w.start_time < workout.start_time));
  const worked = muscleLoad([workout], exercises, workout.date);
  const load = Object.fromEntries(Object.entries(worked).map(([id, l]) => [id, Math.min(1, 0.25 + l.sets / 6)]));
  const sets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.is_warmup).length, 0);
  const set = (kg: number, reps: number) => (kg ? `${kg} kg × ${reps}` : `${reps} reps`);
  return (
    <div className="grid gap-6">
      <BodyView load={load} idle className="h-88 rounded-2xl" label="Body showing the muscles this workout trained" />
      <PumpFace className="grid gap-2">
        {calculateWorkoutVolume(workout.exercises) > 0 && <FaceRow label="Lifted" value={calculateWorkoutVolume(workout.exercises)} unit="kg" big />}
        <FaceRow label="Sets" value={sets} unit="" digits={2} />
        <FaceRow label="Time" value={workout.duration_minutes ?? 0} unit="min" digits={2} />
      </PumpFace>
      {records.length > 0 && (
        <section className="relative"><h3 className="heading mb-1 text-[1.25rem]">{records.length === 1 ? 'A new record' : `${records.length} new records`}</h3>
          <Burst />
          <ul className="ledger">{records.map((r) => <li key={r.exerciseId} className="ledger-row"><span className="flex-1 font-semibold">{name(r.exerciseId)}</span><span className="text-right"><span className="num block text-[1.25rem]">{set(r.best.weight, r.best.reps)}</span><span className="text-[0.875rem] text-ink-2">was {set(r.previous.weight, r.previous.reps)}</span></span></li>)}</ul>
        </section>
      )}
      {workout.notes && <p className="border-y border-line py-3 whitespace-pre-wrap">{workout.notes}</p>}
      <section><h3 className="heading mb-1 text-[1.25rem]">Sets</h3>
        <ul className="ledger">{workout.exercises.map((e) => <li key={e.id} className="ledger-row flex-wrap"><span className="w-full font-semibold">{name(e.exercise_id)}</span><span className="num text-[1.0625rem] text-ink-2">{e.sets.map((s) => `${s.is_warmup ? 'warm-up ' : ''}${setText(s)}`).join(e.sets.some((s) => s.duration_seconds) ? '; ' : ', ')}</span></li>)}</ul>
      </section>
    </div>
  );
}
