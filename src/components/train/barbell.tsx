'use client';
import { AnimatePresence, motion } from 'motion/react';
import { platesPerSide } from '@/lib/exercise/records';

/** Competition plate colours, with the height and width they have on a real bar. */
const PLATE: Record<number, { color: string; ink: string; h: number; w: number }> = {
  25: { color: '#c8321f', ink: '#fff', h: 74, w: 15 },
  20: { color: '#1f56a8', ink: '#fff', h: 74, w: 13 },
  15: { color: '#f2c21a', ink: '#14201b', h: 66, w: 12 },
  10: { color: '#2b8a57', ink: '#fff', h: 54, w: 11 },
  5: { color: '#eef1ec', ink: '#14201b', h: 40, w: 9 },
  2.5: { color: '#c8321f', ink: '#fff', h: 32, w: 7 },
  1.25: { color: '#9aa7a3', ink: '#14201b', h: 26, w: 6 },
};

/** One end of the bar, loaded for this weight. */
export function Barbell({ weight }: { weight: number }) {
  const { plates, missing } = platesPerSide(weight);
  const counts = new Map<number, number>();
  const keyed = plates.map((p) => { const n = (counts.get(p) ?? 0) + 1; counts.set(p, n); return { p, key: `${p}-${n}` }; });
  const words = [...counts].map(([p, n]) => (n > 1 ? `${n} × ${p}` : `${p}`)).join(' + ');
  return (
    <div className="flex items-center gap-4 rounded-xl bg-sunk px-3">
      <div aria-hidden className="relative flex h-[88px] w-40 shrink-0 items-center overflow-hidden">
        <span className="absolute left-0 h-[7px] w-7 bg-[#8b9793]" />
        <span className="absolute left-6 h-[18px] w-[6px] rounded-sm bg-[#6f7c78]" />
        <span className="absolute left-7 h-[11px] w-32 rounded-r-sm bg-[#a9b4b0]" />
        <div className="relative ml-[31px] flex items-center gap-[2px]">
          <AnimatePresence initial={false} mode="popLayout">
            {keyed.map(({ p, key }) => (
              <motion.span key={key} layout className="block rounded-[3px] shadow-[inset_-2px_0_0_rgb(0_0_0/0.18),inset_1px_0_0_rgb(255_255_255/0.3)]" style={{ width: PLATE[p].w, height: PLATE[p].h, background: PLATE[p].color }}
                initial={{ x: 130, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 130, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 30 }} />
            ))}
          </AnimatePresence>
        </div>
      </div>
      <p className="min-w-0 py-3 text-[15px]">
        {plates.length > 0 ? <><span className="text-ink-2">Each side</span><br /><span className="num text-[18px]">{words}</span></> : <span className="text-ink-2">{weight < 20 ? 'Lighter than a 20 kg bar' : 'Empty 20 kg bar'}</span>}
        {missing > 0 && <span className="block text-[14px] text-ink-2">{missing} kg can&apos;t be made with plates</span>}
      </p>
    </div>
  );
}
