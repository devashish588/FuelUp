'use client';
import { useEffect, useRef, useState } from 'react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Counter } from '@/components/motion/counter';
import { calculateWeightTrend, collapseDailyWeights } from '@/lib/calculations/metrics';
import { formatDateShort } from '@/lib/utils';
import type { BodyMetric } from '@/lib/types';

const H = 168, TOP = 14, BOTTOM = 26;

/** Smoothed trend line with each weigh-in as a dot. Drag across to read a day. */
export function WeightChart({ metrics }: { metrics: BodyMetric[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const size = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    size.observe(box.current!);
    return () => size.disconnect();
  }, []);

  const days = collapseDailyWeights(metrics);
  const { points, rateKgPerDay, spanDays } = calculateWeightTrend(metrics);
  if (days.length < 2) return null;
  const all = [...days, ...points].map((p) => p.weight_kg);
  const mid = (Math.min(...all) + Math.max(...all)) / 2, range = Math.max(1, Math.max(...all) - Math.min(...all)) * 1.1;
  const span = Math.max(1, differenceInCalendarDays(parseISO(days[days.length - 1].date), parseISO(days[0].date)));
  const x = (date: string) => 6 + (differenceInCalendarDays(parseISO(date), parseISO(days[0].date)) / span) * (width - 12);
  const y = (kg: number) => TOP + (0.5 - (kg - mid) / range) * (H - TOP - BOTTOM);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.weight_kg).toFixed(1)}`).join('');
  const shown = at ?? days.length - 1;
  const day = days[shown], trend = points.find((p) => p.date === day.date);
  const weekly = Math.round(rateKgPerDay * 70) / 10;
  const pick = (clientX: number) => {
    const px = clientX - box.current!.getBoundingClientRect().left;
    setAt(days.reduce((best, d, i) => (Math.abs(x(d.date) - px) < Math.abs(x(days[best].date) - px) ? i : best), 0));
  };
  return (
    <figure>
      <figcaption className="flex items-end justify-between gap-3">
        <p><Counter value={at === null ? trend?.weight_kg ?? day.weight_kg : day.weight_kg} decimals={1} className="text-[40px]" label={`${day.weight_kg} kilograms`} /> <span className="text-ink-2">kg {at === null ? 'trend' : formatDateShort(day.date)}</span></p>
        {spanDays >= 6 && <p className="pb-1.5 text-[0.9375rem] text-ink-2">{weekly === 0 ? 'Holding steady' : `${weekly > 0 ? 'Up' : 'Down'} ${Math.abs(weekly)} kg a week`}</p>}
      </figcaption>
      <div ref={box} className="touch-pan-y" role="slider" tabIndex={0} aria-label="Weigh-ins over time" aria-valuemin={0} aria-valuemax={days.length - 1} aria-valuenow={shown} aria-valuetext={`${formatDateShort(day.date)}: ${day.weight_kg} kilograms`}
        onKeyDown={(e) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by) { e.preventDefault(); setAt(Math.max(0, Math.min(days.length - 1, shown + by))); } }}
        onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}>
        <svg width={width} height={H} className="block overflow-visible">
          <line x1={0} x2={width} y1={H - BOTTOM + 4} y2={H - BOTTOM + 4} stroke="var(--line)" />
          {days.map((d, i) => <circle key={d.date} cx={x(d.date)} cy={y(d.weight_kg)} r={i === at ? 0 : 3} fill="var(--ink-2)" opacity={0.5} />)}
          <path d={line} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="draw" />
          {at !== null && <><line x1={x(day.date)} x2={x(day.date)} y1={TOP - 8} y2={H - BOTTOM + 4} stroke="var(--ink-2)" /><circle cx={x(day.date)} cy={y(day.weight_kg)} r={6} fill="var(--hi)" stroke="var(--ink)" strokeWidth={2} /></>}
          <text x={0} y={H - 4} fontSize={13} fill="var(--ink-2)">{formatDateShort(days[0].date)}</text>
          <text x={width} y={H - 4} fontSize={13} fill="var(--ink-2)" textAnchor="end">{formatDateShort(days[days.length - 1].date)}</text>
        </svg>
      </div>
    </figure>
  );
}
