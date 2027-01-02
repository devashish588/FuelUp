'use client';
import { Counter } from '@/components/motion/counter';
import { cn } from '@/lib/utils';

export interface Grade { label: string; value: number; target?: number; color: 'protein' | 'carbs' | 'fat' }

/** One line of the pump display: what it measures on the left, the drums on the right. */
export function FaceRow({ label, value, unit, big, decimals, digits = 4, alert }: {
  label: string; value: number; unit: string; big?: boolean; decimals?: 0 | 1; digits?: number; alert?: boolean;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <span className={cn('pb-1 text-[0.9375rem] font-medium', alert ? 'text-[#ffb13d]' : 'text-on-brand-2')}>{label}</span>
      <span className="flex items-end gap-2">
        <Counter value={value} digits={digits} decimals={decimals} label={`${label}: ${Math.round(value * 10) / 10} ${unit}`}
          className={cn('drum-glass rounded-md bg-black/45 px-1.5 shadow-[inset_0_3px_6px_rgb(0_0_0/0.6),inset_0_-3px_6px_rgb(0_0_0/0.35)]', big ? 'text-[min(64px,17vw)]' : 'text-[min(34px,10vw)]', alert ? 'text-[#ffb13d]' : 'text-on-brand')} />
        <span aria-hidden className="w-8 pb-1 text-[0.875rem] text-on-brand-2">{unit}</span>
      </span>
    </div>
  );
}

/** Three sight glasses, one per macro. */
export function Grades({ grades }: { grades: Grade[] }) {
  return (
    <dl className="grid grid-cols-3 gap-4">
      {grades.map((g) => {
        const fill = g.target ? Math.min(1, g.value / g.target) : 0;
        return (
          <div key={g.label}>
            <dt className="text-[0.875rem] text-on-brand-2">{g.label}</dt>
            <dd className="mt-0.5 flex items-baseline gap-1">
              <Counter value={g.value} digits={1} label={`${Math.round(g.value)} grams`} className="text-[1.5rem] text-on-brand" />
              <span className="num text-[0.9375rem] text-on-brand-2">{g.target ? `/ ${g.target} g` : 'g'}</span>
            </dd>
            {!!g.target && g.value > g.target * 1.1 && <dd className="text-[0.875rem] font-semibold text-[#ffb13d]">{Math.round(g.value - g.target)} g over</dd>}
            {g.target !== undefined && (
              <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/50">
                <div className="h-full origin-left rounded-full transition-transform duration-700 ease-(--settle)" style={{ transform: `scaleX(${fill})`, background: GRADE_COLOR[g.color] }} />
              </div>
            )}
          </div>
        );
      })}
    </dl>
  );
}

// The face is dark in both themes, so its lamps use the bright set.
const GRADE_COLOR = { protein: '#f2543c', carbs: '#1ea592', fat: '#7f86f0' } as const;

export function PumpFace({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl bg-face p-4 text-on-brand shadow-[0_14px_30px_-14px_rgb(0_0_0/0.6)] ring-1 ring-white/8', className)}>{children}</div>;
}
