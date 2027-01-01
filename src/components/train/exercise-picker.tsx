'use client';
import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Search } from 'lucide-react';
import { BodyView } from '@/components/body/body-view';
import { Sheet } from '@/components/ui/sheet';
import { useExerciseStore } from '@/stores/exercise-store';
import { EQUIPMENT_LABELS, EQUIPMENT_TAGS, filterExercises, getDetailSections, resolveEquipmentTags } from '@/lib/exercise/wiki';
import { bestsFrom, lastSets } from '@/lib/exercise/records';
import { MUSCLE_REGIONS, regionsForExercise, type MuscleRegionId } from '@/lib/exercise/muscles';
import { MUSCLE_GROUPS } from '@/lib/constants';
import { formatDateShort } from '@/lib/utils';
import type { EquipmentTag, Exercise, MuscleGroup } from '@/lib/types';

export function ExercisePicker({ open, onClose, onAdd, added, region: startRegion }: {
  open: boolean; onClose: () => void; onAdd?: (exercise: Exercise) => void; added?: (id: string) => boolean; region?: MuscleRegionId | null;
}) {
  const { exercises, addCustomExercise } = useExerciseStore();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const [equipment, setEquipment] = useState<EquipmentTag | 'all'>('all');
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [creating, setCreating] = useState(false);
  const found = filterExercises(exercises, { query, muscle, equipment, region: startRegion ?? null });
  const leave = () => { onClose(); setDetail(null); setCreating(false); };

  return (
    <Sheet open={open} onClose={leave} tall title={detail?.name ?? (creating ? 'New exercise' : startRegion ? `${MUSCLE_REGIONS[startRegion].label} exercises` : 'Exercises')}
      footer={detail && onAdd ? (
        <button type="button" className="btn w-full" disabled={added?.(detail.id)} onClick={() => { onAdd(detail); setDetail(null); }}>{added?.(detail.id) ? 'Already added' : 'Add exercise'}</button>
      ) : undefined}>
      {(detail || creating) && <button type="button" onClick={() => { setDetail(null); setCreating(false); }} className="-mt-2 mb-2 flex min-h-11 items-center gap-1.5 font-semibold"><ArrowLeft size={18} /> All exercises</button>}
      {detail ? <ExerciseDetail exercise={detail} /> : creating ? (
        <NewExercise name={query} onSave={(name, group, gear) => {
          const made = addCustomExercise({ name, muscle_group: group, equipment: EQUIPMENT_LABELS[gear], equipment_tags: [gear], instructions: '', is_custom: true });
          setCreating(false);
          if (onAdd) onAdd(made); else setDetail(made);
        }} />
      ) : (
        <div className="grid gap-4">
          <label className="relative block"><span className="sr-only">Search exercises</span><Search size={20} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-2" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search exercises" className="field pl-11" /></label>
          <div className="grid grid-cols-2 gap-2">
            {!startRegion && <select aria-label="Muscle group" className="field" value={muscle} onChange={(e) => setMuscle(e.target.value as MuscleGroup | 'all')}><option value="all">Any muscle</option>{MUSCLE_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select>}
            <select aria-label="Equipment" className="field" value={equipment} onChange={(e) => setEquipment(e.target.value as EquipmentTag | 'all')}><option value="all">Any equipment</option>{EQUIPMENT_TAGS.filter((t) => t !== 'other').map((t) => <option key={t} value={t}>{EQUIPMENT_LABELS[t]}</option>)}</select>
          </div>
          <ul className="ledger">
            {found.map((e) => {
              const has = added?.(e.id);
              return (
                <li key={e.id} className="flex items-center">
                  <button type="button" onClick={() => setDetail(e)} className="ledger-row min-w-0 flex-1">
                    <span className="min-w-0"><span className="block truncate font-semibold">{e.name}</span><span className="text-[0.875rem] text-ink-2">{MUSCLE_GROUPS.find((g) => g.value === e.muscle_group)?.label}, {EQUIPMENT_LABELS[resolveEquipmentTags(e)[0]].toLowerCase()}</span></span>
                  </button>
                  {onAdd && <button type="button" disabled={has} onClick={() => onAdd(e)} aria-label={has ? `${e.name} added` : `Add ${e.name}`} className="btn-icon -mr-2.5">{has ? <Check size={22} className="stamp" /> : <Plus size={22} />}</button>}
                </li>
              );
            })}
          </ul>
          {found.length === 0 && <p>No exercise matches that.</p>}
          <button type="button" className="btn-quiet" onClick={() => setCreating(true)}>Create your own</button>
        </div>
      )}
    </Sheet>
  );
}

function NewExercise({ name: initial, onSave }: { name: string; onSave: (name: string, group: MuscleGroup, gear: EquipmentTag) => void }) {
  const [name, setName] = useState(initial);
  const [group, setGroup] = useState<MuscleGroup>('chest');
  const [gear, setGear] = useState<EquipmentTag>('dumbbell');
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim(), group, gear); }}>
      <label className="grid gap-1 text-[0.9375rem] font-medium">Name<input className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      <label className="grid gap-1 text-[0.9375rem] font-medium">Main muscle<select className="field" value={group} onChange={(e) => setGroup(e.target.value as MuscleGroup)}>{MUSCLE_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select></label>
      <label className="grid gap-1 text-[0.9375rem] font-medium">Equipment<select className="field" value={gear} onChange={(e) => setGear(e.target.value as EquipmentTag)}>{EQUIPMENT_TAGS.map((t) => <option key={t} value={t}>{EQUIPMENT_LABELS[t]}</option>)}</select></label>
      <button type="submit" className="btn" disabled={!name.trim()}>Save exercise</button>
    </form>
  );
}

function ExerciseDetail({ exercise }: { exercise: Exercise }) {
  const workouts = useExerciseStore((s) => s.workouts);
  const sections = getDetailSections(exercise);
  const { primary, secondary } = regionsForExercise(exercise);
  const load = useMemo(() => Object.fromEntries([...secondary.map((id) => [id, 0.34]), ...primary.map((id) => [id, 1])]), [primary, secondary]);
  const best = bestsFrom(workouts).get(exercise.id);
  const last = lastSets(workouts, exercise.id);
  const show = (kg: number | null, reps: number | null) => (kg ? `${kg} kg × ${reps}` : `${reps} reps`);
  return (
    <div className="grid gap-7">
      <div>
        <BodyView load={load} idle className="h-80 rounded-2xl" label={`Body showing the muscles ${exercise.name} works`} />
        <p className="mt-3"><span className="font-semibold">Works </span>{primary.map((id) => MUSCLE_REGIONS[id].label.toLowerCase()).join(', ') || 'the whole body'}{secondary.length > 0 && <span className="text-ink-2">, with help from {secondary.map((id) => MUSCLE_REGIONS[id].label.toLowerCase()).join(', ')}</span>}</p>
      </div>
      {best && (
        <dl className="grid grid-cols-2 gap-4 border-y border-line py-4">
          <div><dt className="text-[0.875rem] text-ink-2">Best set, {formatDateShort(best.date)}</dt><dd className="num text-[1.375rem]">{show(best.weight, best.reps)}</dd></div>
          <div><dt className="text-[0.875rem] text-ink-2">Last time</dt><dd className="num text-[1.375rem]">{show(last[0]?.weight_kg ?? null, last[0]?.reps ?? null)}</dd></div>
        </dl>
      )}
      {sections.instructions.length > 0 && (
        <section><h3 className="heading mb-3 text-[1.125rem]">How to do it</h3><ol className="grid gap-3">{sections.instructions.map((step, i) => <li key={i} className="flex gap-3"><span className="num w-5 shrink-0 text-[1.125rem] text-ink-2">{i + 1}</span><span className="max-w-[60ch]">{step}</span></li>)}</ol></section>
      )}
      {sections.cues.length > 0 && <section><h3 className="heading mb-2 text-[1.125rem]">Keep in mind</h3><ul className="grid gap-2">{sections.cues.map((cue, i) => <li key={i} className="max-w-[60ch]">{cue}</li>)}</ul></section>}
    </div>
  );
}
