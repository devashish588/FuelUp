'use client';
import { useState } from 'react';
import { addDays, format, startOfWeek, subWeeks } from 'date-fns';
import { PageHeader } from '@/components/layout/header';
import { HabitRow } from '@/components/today/habit-row';
import { EmptyState } from '@/components/ui/card';
import { Sheet } from '@/components/ui/sheet';
import { useHabitStore } from '@/stores/habit-store';
import { toDateString } from '@/lib/utils';
import type { Habit } from '@/lib/types';

const WEEKS = 12;

export default function HabitsPage() {
  const { habits, addHabit, updateHabit, removeHabit } = useHabitStore();
  const [editing, setEditing] = useState<Habit | 'new' | null>(null);
  const today = toDateString();
  const shown = habits.filter((h) => h.is_active);
  const habit = editing && editing !== 'new' ? editing : null;
  return (
    <>
      <PageHeader title="Habits" showBack rightAction={<button type="button" className="btn-quiet" onClick={() => setEditing('new')}>New habit</button>} />
      {shown.length === 0 && <EmptyState message="Pick one thing you could do even on a bad day. Small habits are the ones that last." action="New habit" onAction={() => setEditing('new')} />}
      <ul className="grid grid-cols-1 gap-x-12 lg:grid-cols-2">
        {shown.map((h) => (
          <li key={h.id} className="border-t border-line pt-1 pb-6">
            <HabitRow habit={h} date={today} onOpen={() => setEditing(h)} />
            <History habit={h} />
          </li>
        ))}
      </ul>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={habit ? 'Edit habit' : 'New habit'}>
        <form key={habit?.id ?? 'new'} className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const values = { name: String(data.get('name')).trim(), target_value: Math.max(1, parseInt(String(data.get('target'))) || 1), unit: String(data.get('unit')).trim() || 'times' };
          if (!values.name) return;
          if (habit) updateHabit(habit.id, values); else addHabit({ ...values, icon: '', color: '' });
          setEditing(null);
        }}>
          <label className="grid gap-1 text-[15px] font-medium">What<input name="name" defaultValue={habit?.name} placeholder="Read before bed" className="field" autoFocus={!habit} required maxLength={60} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-[15px] font-medium">How many a day<input name="target" type="number" inputMode="numeric" min={1} defaultValue={habit?.target_value ?? 1} className="field" /></label>
            <label className="grid gap-1 text-[15px] font-medium">Of what<input name="unit" defaultValue={habit?.unit ?? 'times'} className="field" maxLength={20} /></label>
          </div>
          <button type="submit" className="btn">Save</button>
          {habit && <button type="button" className="btn-quiet text-flare" onClick={() => { if (confirm(`Delete ${habit.name} and its history?`)) { removeHabit(habit.id); setEditing(null); } }}>Delete habit</button>}
        </form>
      </Sheet>
    </>
  );
}

/** Twelve weeks, a column each, filling from the bottom like little tanks. Tap a day to correct it. */
function History({ habit }: { habit: Habit }) {
  const logs = useHabitStore((s) => s.habitLogs);
  const logHabit = useHabitStore((s) => s.logHabit);
  const rate = useHabitStore((s) => s.getCompletionRate(habit.id, 30));
  const byDate = new Map(logs.filter((l) => l.habit_id === habit.id).map((l) => [l.date, l.value]));
  const today = toDateString();
  const first = startOfWeek(subWeeks(new Date(), WEEKS - 1), { weekStartsOn: 1 });
  return (
    <div className="mt-2">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" role="group" aria-label={`${habit.name}, last ${WEEKS} weeks`}>
        {Array.from({ length: WEEKS * 7 }, (_, i) => {
          const date = addDays(first, i), key = toDateString(date);
          const fill = Math.min(1, (byDate.get(key) ?? 0) / habit.target_value);
          if (key > today) return <span key={key} />;
          return (
            <button key={key} type="button" aria-pressed={fill === 1} aria-label={`${format(date, 'd MMMM')}: ${fill === 1 ? 'done' : byDate.get(key) ?? 'nothing logged'}`} title={format(date, 'EEE d MMM')}
              onClick={() => logHabit(habit.id, key, fill === 1 ? 0 : habit.target_value)}
              className={`relative h-6 overflow-hidden rounded-[5px] bg-sunk ${key === today ? 'ring-2 ring-ink' : ''}`}>
              <span aria-hidden className="absolute inset-0 origin-bottom bg-petrol transition-transform duration-400 ease-(--glide)" style={{ transform: `scaleY(${fill})` }} />
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[14px] text-ink-2">Done {rate}% of the last 30 days</p>
    </div>
  );
}
