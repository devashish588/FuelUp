'use client';
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useHabitStore } from '@/stores/habit-store';
import { Counter } from '@/components/motion/counter';
import { buzz } from '@/components/motion/reduced';
import { toast } from '@/components/ui/toast';
import { Sheet } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { Habit } from '@/lib/types';

/** Small counts go up a tap at a time; large ones (steps) ask for the number. */
export function HabitRow({ habit, date, onOpen }: { habit: Habit; date: string; onOpen?: () => void }) {
  const value = useHabitStore((s) => s.habitLogs.find((l) => l.habit_id === habit.id && l.date === date)?.value ?? 0);
  const logHabit = useHabitStore((s) => s.logHabit);
  const streak = useHabitStore((s) => s.getStreak(habit.id));
  const [asking, setAsking] = useState(false);
  const done = value >= habit.target_value;
  const log = (next: number) => {
    logHabit(habit.id, date, next);
    buzz(next >= habit.target_value ? [12, 50, 24] : 10);
  };
  const tap = () => {
    if (habit.target_value > 30) return setAsking(true);
    if (done) { log(0); toast(`${habit.name} cleared`, { label: 'Undo', run: () => logHabit(habit.id, date, value) }); } else log(value + 1);
  };
  const Info = onOpen ? 'button' : 'div';
  return (
    <div className="ledger-row">
      <Info {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-semibold">{habit.name}</span>
        <span className="text-[14px] text-ink-2">
          {habit.target_value > 1 && <><Counter value={value} label={String(value)} className="text-[16px]" /> of {habit.target_value.toLocaleString()} {habit.unit}</>}
          {habit.target_value > 1 && streak > 1 && ', '}{streak > 1 ? `${streak} days running` : habit.target_value === 1 ? (done ? 'Done today' : 'Not yet today') : ''}
        </span>
      </Info>
      <button type="button" onClick={tap} aria-pressed={done} aria-label={done ? `${habit.name}: done. Clear it` : `Log ${habit.name}`}
        className={cn('relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border-[1.5px] transition-[scale,border-color] active:scale-90', done ? 'border-hi text-on-hi' : 'border-line')}>
        <span aria-hidden className="absolute inset-0 origin-bottom bg-hi transition-transform duration-500 ease-(--settle)" style={{ transform: `scaleY(${Math.min(1, value / habit.target_value)})` }} />
        {done ? <Check size={24} strokeWidth={3} className="stamp relative" /> : <Plus size={22} className={cn('relative', value / habit.target_value > 0.5 && 'text-on-hi')} />}
      </button>
      <Sheet open={asking} onClose={() => setAsking(false)} title={habit.name}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); log(Math.max(0, parseInt(String(new FormData(e.currentTarget).get('value'))) || 0)); setAsking(false); }}>
          <label className="grid gap-1 text-[15px] font-medium">How many {habit.unit}?<input name="value" type="number" inputMode="numeric" min={0} defaultValue={value || ''} placeholder={String(habit.target_value)} className="field num h-16 text-[32px]" autoFocus /></label>
          <button type="submit" className="btn">Save</button>
        </form>
      </Sheet>
    </div>
  );
}
