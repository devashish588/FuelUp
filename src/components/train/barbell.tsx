'use client';
import { useEffect } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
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

// Turned steel and moulded rubber: light falls from above, as on a real bar.
const STEEL = 'linear-gradient(#f4f1f0, #b9b2b3 28%, #857d80 62%, #5c5558 88%, #8d8588)';
const RUBBER = 'linear-gradient(rgb(255 255 255 / .42), rgb(255 255 255 / .06) 14%, rgb(0 0 0 / 0) 50%, rgb(0 0 0 / .34) 92%, rgb(0 0 0 / .5))';
const EDGES = 'linear-gradient(90deg, rgb(255 255 255 / .35), rgb(255 255 255 / 0) 22%, rgb(0 0 0 / 0) 70%, rgb(0 0 0 / .35))';

/** One end of the bar, loaded for this weight. */
export function Barbell({ weight }: { weight: number }) {
  const { plates, missing } = platesPerSide(weight);
  const counts = new Map<number, number>();
  const keyed = plates.map((p) => { const n = (counts.get(p) ?? 0) + 1; counts.set(p, n); return { p, key: `${p}-${n}` }; });
  // The bar whips as each plate lands.
  const bar = useAnimationControls();
  const calm = useReducedMotion();
  useEffect(() => {
    if (!calm) void bar.start({ rotate: [0, 1.5, -0.9, 0.45, 0], y: [0, 2, -1, 0.5, 0], transition: { duration: 0.6, delay: 0.16, ease: 'easeOut' } });
  }, [weight, bar, calm]);
  const words = [...counts].map(([p, n]) => (n > 1 ? `${n} × ${p}` : `${p}`)).join(' + ');
  return (
    <div className="flex items-center gap-4 rounded-xl bg-sunk px-3">
      <motion.div aria-hidden animate={bar} style={{ transformOrigin: '0 50%' }} className="relative flex h-[88px] w-40 shrink-0 items-center overflow-hidden">
        <span className="absolute left-0 h-[7px] w-7" style={{ background: STEEL }} />
        <span className="absolute left-6 h-[18px] w-[6px] rounded-sm" style={{ background: STEEL }} />
        <span className="absolute left-7 h-[11px] w-32 rounded-r-sm" style={{ background: STEEL }} />
        <div className="relative ml-[31px] flex items-center gap-[2px]">
          <AnimatePresence initial={false} mode="popLayout">
            {keyed.map(({ p, key }) => (
              <motion.span key={key} layout className="block rounded-[3px] shadow-[2px_3px_5px_rgb(0_0_0/0.35)]" style={{ width: PLATE[p].w, height: PLATE[p].h, background: `${RUBBER}, ${EDGES}, ${PLATE[p].color}` }}
                initial={{ x: 130, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 130, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 30 }} />
            ))}
          </AnimatePresence>
        </div>
      </motion.div>
      <p className="min-w-0 py-3 text-[0.9375rem]">
        {plates.length > 0 ? <><span className="text-ink-2">Each side</span><br /><span className="num text-[1.125rem]">{words}</span></> : <span className="text-ink-2">{weight < 20 ? 'Lighter than a 20 kg bar' : 'Empty 20 kg bar'}</span>}
        {missing > 0 && <span className="block text-[0.875rem] text-ink-2">{missing} kg can&apos;t be made with plates</span>}
      </p>
    </div>
  );
}
