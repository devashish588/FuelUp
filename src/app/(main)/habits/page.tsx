'use client';
import { useState } from 'react';
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek, subWeeks } from 'date-fns';
import { PageHeader } from '@/components/layout/header';
import { HabitRow } from '@/components/today/habit-row';
import { EmptyState } from '@/components/ui/card';
import { confirmSheet } from '@/components/ui/confirm';
import { NumberField } from '@/components/ui/number-field';
import { toast } from '@/components/ui/toast';
import { Sheet } from '@/components/ui/sheet';
import { isDone, useHabitStore } from '@/stores/habit-store';
import { toDateString } from '@/lib/utils';
import { useToday } from '@/lib/utils/use-today';
import type { Habit } from '@/lib/types';

const WEEKS = 12;

export default function HabitsPage() {
  const { habits, addHabit, updateHabit, removeHabit } = useHabitStore();
  const [editing, setEditing] = useState<Habit | 'new' | null>(null);
  const today = useToday();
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
          <label className="grid gap-1 text-[0.9375rem] font-medium">What<input name="name" defaultValue={habit?.name} placeholder="Read before bed" className="field" autoFocus={!habit} required maxLength={60} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-[0.9375rem] font-medium">How many a day<input name="target" inputMode="numeric" pattern="[0-9]*" maxLength={6} defaultValue={habit?.target_value ?? 1} className="field" /></label>
            <label className="grid gap-1 text-[0.9375rem] font-medium">Of what<input name="unit" defaultValue={habit?.unit ?? 'times'} className="field" maxLength={20} /></label>
          </div>
          <button type="submit" className="btn">Save</button>
          {habit && <button type="button" className="btn-quiet text-flare" onClick={async () => { setEditing(null); if (await confirmSheet({ title: `Delete ${habit.name}?`, body: 'Its history goes too. You can’t undo this.', yes: 'Delete habit' })) removeHabit(habit.id); }}>Delete habit</button>}
        </form>
      </Sheet>
    </>
  );
}

/** Twelve weeks, a column each, filling from the bottom like little tanks. */
function History({ habit }: { habit: Habit }) {
  const logs = useHabitStore((s) => s.habitLogs).filter((l) => l.habit_id === habit.id);
  const getCompletionRate = useHabitStore((s) => s.getCompletionRate);
  const logHabit = useHabitStore((s) => s.logHabit);
  const [fixing, setFixing] = useState<{ date: string; value: number | null } | null>(null);
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const today = useToday();
  const first = startOfWeek(subWeeks(parseISO(today), WEEKS - 1), { weekStartsOn: 1 });
  // Judge a new habit from its first day, not from a month before it existed.
  const began = logs.reduce((min, l) => (l.date < min ? l.date : min), toDateString(new Date(habit.created_at)));
  const days = Math.min(30, differenceInCalendarDays(parseISO(today), parseISO(began)) + 1);
  const rate = getCompletionRate(habit.id, days);
  const save = (value: number) => {
    if (!fixing) return;
    const { date } = fixing, before = byDate.get(date)?.value ?? 0;
    logHabit(habit.id, date, value);
    setFixing(null);
    toast(`${habit.name}, ${format(parseISO(date), 'd MMMM')} updated`, { label: 'Undo', run: () => logHabit(habit.id, date, before) });
  };
  return (
    <div className="mt-2">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`${habit.name}, last ${WEEKS} weeks: done on ${logs.filter((l) => isDone(l, habit)).length} days`}>
        {Array.from({ length: WEEKS * 7 }, (_, i) => {
          const key = toDateString(addDays(first, i)), log = byDate.get(key);
          const fill = log ? (isDone(log, habit) ? 1 : Math.min(0.9, log.value / habit.target_value)) : 0;
          return key > today ? <span key={key} /> : (
            <span key={key} className={`relative h-6 overflow-hidden rounded-[5px] bg-sunk ${key === today ? 'ring-2 ring-ink' : ''}`}>
              <span className="absolute inset-0 origin-bottom bg-brand transition-transform duration-400 ease-(--glide)" style={{ transform: `scaleY(${fill})` }} />
            </span>
          );
        })}
      </div>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-3 text-[0.875rem] text-ink-2">
        <p>{days < 3 ? 'Just started' : `Done ${rate}% of the last ${days} days`}</p>
        <button type="button" className="min-h-11 font-semibold underline decoration-line underline-offset-4" onClick={() => setFixing({ date: toDateString(addDays(parseISO(today), -1)), value: byDate.get(toDateString(addDays(parseISO(today), -1)))?.value ?? null })}>Correct a day</button>
      </div>
      <Sheet open={!!fixing} onClose={() => setFixing(null)} title={`Correct ${habit.name}`}>
        {fixing && (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(fixing.value ?? 0); }}>
            <label className="grid gap-1 text-[0.9375rem] font-medium">Day<input type="date" className="field" max={today} value={fixing.date} onChange={(e) => e.target.value && setFixing({ date: e.target.value, value: byDate.get(e.target.value)?.value ?? null })} /></label>
            {habit.target_value > 1 ? (
              <>
                <label className="grid gap-1 text-[0.9375rem] font-medium">How many {habit.unit}?<NumberField whole max={1_000_000} value={fixing.value} onValue={(value) => setFixing({ ...fixing, value })} placeholder={String(habit.target_value)} className="field num h-16 text-[32px]" /></label>
                <button type="submit" className="btn">Save</button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2"><button type="button" className="btn" onClick={() => save(1)}>Done</button><button type="button" className="btn-quiet min-h-13" onClick={() => save(0)}>Not done</button></div>
            )}
          </form>
        )}
      </Sheet>
    </div>
  );
}
