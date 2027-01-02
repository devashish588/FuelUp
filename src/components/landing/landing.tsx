'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { BodyView } from '@/components/body/body-view';
import { Wordmark } from '@/components/layout/mark';
import { Tank } from '@/components/motion/tank';
import { FaceRow, Grades, PumpFace } from '@/components/today/pump-face';
import { Barbell } from '@/components/train/barbell';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';
import type { MuscleRegionId } from '@/lib/exercise/muscles';
import { cn } from '@/lib/utils';

/** Scroll position inside one section, 0 to 1, as state that changes only when `read` does. */
function useScrub<T>(target: React.RefObject<HTMLElement | null>, read: (progress: number) => T): [T, MotionValue<number>] {
  const { scrollYProgress } = useScroll({ target, offset: ['start start', 'end end'] });
  const [value, setValue] = useState<T>(() => read(0));
  useMotionValueEvent(scrollYProgress, 'change', (p) => setValue(read(p)));
  return [value, scrollYProgress];
}

/** What a new visitor sees. Scrolling pours the tank, loads the bar and turns the body. */
export function Landing({ onStart }: { onStart: () => void }) {
  return (
    <div className="bg-brand-deep text-on-brand">
      <Pour />
      <Plate />
      <Body />
      <Lift />
      <End />
      <div className="fixed inset-x-0 bottom-0 z-30 px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <button type="button" onClick={onStart} className="mx-auto flex h-14 w-full max-w-sm items-center justify-center rounded-xl bg-[#260916] text-[1.0625rem] font-bold text-white shadow-[0_14px_34px_-10px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.16)] ring-1 ring-white/12 transition-[scale] active:scale-[0.97]">Set up, about a minute</button>
      </div>
    </div>
  );
}

/** The tank fills as you scroll until the screen is under. */
function Pour() {
  const section = useRef<HTMLElement>(null), under = useRef<HTMLDivElement>(null);
  const [level] = useScrub(section, (p) => Math.round((0.46 + p * 0.56) * 60) / 60);
  const text = (wet: boolean) => (
    <div className="flex h-dvh flex-col px-6 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:px-16">
      <div className="flex min-h-11 items-center justify-between">
        <Wordmark />
        {ACCOUNTS_ENABLED && (wet ? <span className="font-bold">Sign in</span> : <Link href="/sign-in" className="grid min-h-11 place-items-center font-bold">Sign in</Link>)}
      </div>
      <div className="my-auto">
        {wet ? <p className="title text-[clamp(58px,18.5vw,190px)] leading-[0.86]">Eat.<br />Train.<br />Feel it.</p> : <h1 className="title text-[clamp(58px,18.5vw,190px)] leading-[0.86]">Eat.<br />Train.<br />Feel it.</h1>}
        <p className="mt-6 max-w-[32ch] text-[1.125rem] font-medium">Food and training in one log. It works without signal and without an account.</p>
      </div>
    </div>
  );
  return (
    <section ref={section} className="h-[190dvh]">
      <div className="sticky top-0 h-dvh overflow-hidden bg-[radial-gradient(130%_80%_at_30%_0%,#7d1a41,var(--brand)_45%,var(--brand-deep))]">
        <Tank level={level} color="--hi" submerged={under} />
        <div className="relative [text-shadow:0_2px_14px_rgb(54_8_25/0.45)]">{text(false)}</div>
        <div ref={under} aria-hidden inert className="pointer-events-none absolute inset-0 text-on-hi" style={{ clipPath: 'inset(100% 0 0 0)' }}>{text(true)}</div>
      </div>
    </section>
  );
}

/** A sentence that lights up word by word as it is scrolled through. */
function ScrollSentence({ children, progress, from, to, className }: { children: string; progress: MotionValue<number>; from: number; to: number; className?: string }) {
  const words = children.split(' ');
  return (
    <p className={cn('title', className)}>
      <span className="sr-only">{children}</span>
      <span aria-hidden>{words.map((word, i) => <Word key={i} progress={progress} at={from + ((to - from) * i) / words.length} span={(to - from) / words.length}>{word}</Word>)}</span>
    </p>
  );
}

function Word({ children, progress, at, span }: { children: string; progress: MotionValue<number>; at: number; span: number }) {
  const lit = useTransform(progress, [at, at + span * 1.6], [0, 1]);
  const opacity = useTransform(lit, [0, 1], [0.2, 1]);
  const fontStretch = useTransform(lit, (v) => `${72 + v * 46}%`);
  return <motion.span style={{ opacity, fontStretch }} className="inline-block pr-[0.24em]">{children}</motion.span>;
}

const DAY = [['Masala dosa', 306, 7, 45, 11], ['Dal tadka and 2 rotis', 430, 20, 72, 9], ['Banana', 105, 1, 27, 0], ['Chicken curry', 420, 38, 9, 26]] as const;

/** Four foods from an example day, each one poured in by scrolling. */
function Plate() {
  const section = useRef<HTMLElement>(null);
  const [count, progress] = useScrub(section, (p) => Math.min(DAY.length, Math.floor(p * 6)));
  const sum = (i: 1 | 2 | 3 | 4) => DAY.slice(0, count).reduce((n, food) => n + food[i], 0);
  return (
    <section ref={section} className="h-[300dvh] bg-[linear-gradient(#ed4839,var(--hi)_18%)] text-on-hi">
      <div className="sticky top-0 mx-auto flex h-dvh max-w-5xl flex-col justify-center gap-7 px-6 pb-24 lg:flex-row lg:items-center lg:gap-16">
        <ScrollSentence progress={progress} from={0} to={0.62} className="text-[clamp(34px,9.6vw,68px)] leading-[0.98] lg:flex-1">Scan it, search it or hold to pour. The day adds itself up.</ScrollSentence>
        <div className="lg:w-[400px]">
          <PumpFace className="grid gap-3">
            <FaceRow label="Eaten" value={sum(1)} unit="kcal" big />
            <Grades grades={[{ label: 'Protein', value: sum(2), target: 130, color: 'protein' }, { label: 'Carbs', value: sum(3), target: 220, color: 'carbs' }, { label: 'Fat', value: sum(4), target: 65, color: 'fat' }]} />
          </PumpFace>
          <ul className="mt-3 grid min-h-[136px] content-start">
            {DAY.slice(0, count).map(([name, kcal]) => (
              <motion.li key={name} layout initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }} className="flex justify-between border-b border-on-hi/25 py-1.5 font-semibold"><span>{name}</span><span className="num">{kcal}</span></motion.li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const SPLIT: { name: string; load: Partial<Record<MuscleRegionId, number>>; turn: number }[] = [
  { name: 'Push', load: { chest: 1, front_delts: 0.8, side_delts: 0.5, triceps: 0.6 }, turn: -0.3 },
  { name: 'Pull', load: { lats: 1, upper_back: 0.9, traps: 0.7, rear_delts: 0.5, biceps: 0.5, lower_back: 0.4 }, turn: Math.PI - 0.25 },
  { name: 'Legs', load: { quads: 1, glutes: 0.9, hamstrings: 0.8, calves: 0.5 }, turn: Math.PI * 2 - 0.6 },
];

/** The body turns with the scroll while each day's muscles light up behind its name. */
function Body() {
  const section = useRef<HTMLElement>(null);
  const [step, progress] = useScrub(section, (p) => Math.min(SPLIT.length - 1, Math.floor(p * SPLIT.length)));
  const turn = SPLIT[step].turn;
  return (
    <section ref={section} className="h-[360dvh]">
      <div className="sticky top-0 h-dvh overflow-hidden bg-[radial-gradient(90%_60%_at_50%_42%,#7d1a41,var(--brand-deep)_75%)]">
        <div aria-hidden className="absolute inset-x-0 top-[17dvh]">
          {SPLIT.map(({ name }, i) => <BigWord key={name} progress={progress} index={i}>{name}</BigWord>)}
        </div>
        <div className="absolute inset-x-0 top-[4dvh] bottom-[calc(env(safe-area-inset-bottom)+13.5rem)]"><BodyView load={SPLIT[step].load} turn={turn} className="h-full !bg-transparent !bg-none" label={`A body with the muscles of a ${SPLIT[step].name.toLowerCase()} day lit up`} /></div>
        <div className="pointer-events-none absolute inset-x-6 bottom-[calc(env(safe-area-inset-bottom)+6rem)] mx-auto max-w-sm text-center">
          <h2 className="title text-[clamp(22px,6.6vw,30px)]">See what you trained</h2>
          <p className="mt-2 text-on-brand-2">A real anatomical body, lit by your own sets.</p>
        </div>
      </div>
    </section>
  );
}

function BigWord({ children, progress, index }: { children: string; progress: MotionValue<number>; index: number }) {
  const calm = useReducedMotion();
  const mid = (index + 0.5) / SPLIT.length, reach = 0.5 / SPLIT.length;
  const smooth = useSpring(progress, { stiffness: 140, damping: 26 });
  const x = useTransform(smooth, [mid - reach * 1.6, mid, mid + reach * 1.6], [index === 0 ? '0%' : '62%', '0%', index === SPLIT.length - 1 ? '0%' : '-62%']);
  const opacity = useTransform(smooth, [mid - reach * 1.2, mid - reach * 0.6, mid + reach * 0.6, mid + reach * 1.2], [index === 0 ? 1 : 0, 1, 1, index === SPLIT.length - 1 ? 1 : 0]);
  const fontStretch = useTransform(smooth, [mid - reach * 1.4, mid, mid + reach * 1.4], [index === 0 ? '100%' : '62%', '125%', index === SPLIT.length - 1 ? '100%' : '62%']);
  return <motion.p style={calm ? { opacity } : { x, opacity, fontStretch }} className="title absolute inset-x-0 text-center text-[clamp(110px,34vw,420px)] leading-none text-hi">{children}</motion.p>;
}

const WEIGHTS = [20, 40, 60, 80, 90, 100, 102.5];

/** The bar loads a plate at a time. */
function Lift() {
  const section = useRef<HTMLElement>(null);
  const [step, progress] = useScrub(section, (p) => Math.min(WEIGHTS.length - 1, Math.floor(p * 8.5)));
  return (
    <section ref={section} className="h-[260dvh] bg-[#efe9ec] text-[#260916]">
      <div className="sticky top-0 mx-auto flex h-dvh max-w-4xl flex-col justify-center gap-10 overflow-hidden px-6 pb-24">
        <ScrollSentence progress={progress} from={0} to={0.7} className="text-[clamp(38px,11vw,88px)] leading-[0.95]">It remembers last time, so you only add a little.</ScrollSentence>
        <div>
          <FaceRowLight weight={WEIGHTS[step]} />
          <div className="mt-4 [--ink-2:#6a4757] [--sunk:#e1d8dd]"><Barbell weight={WEIGHTS[step]} /></div>
        </div>
      </div>
    </section>
  );
}

function FaceRowLight({ weight }: { weight: number }) {
  return <PumpFace><FaceRow label="On the bar" value={weight} unit="kg" big digits={3} decimals={1} /></PumpFace>;
}

function End() {
  const calm = useReducedMotion();
  const section = useRef<HTMLElement>(null), under = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start end', 'end end'] });
  const [level, setLevel] = useState(calm ? 0.6 : 0.05);
  useMotionValueEvent(scrollYProgress, 'change', (p) => setLevel(Math.round((0.05 + p * 0.6) * 40) / 40));
  const text = <div className="flex h-dvh flex-col justify-center px-6 pb-28 text-center"><p className="title mx-auto max-w-[9ch] text-[clamp(56px,17vw,170px)] leading-[0.88]">Fill up.</p><p className="mx-auto mt-5 max-w-[30ch] text-[1.125rem] font-medium">Private on your device, and ready offline.</p></div>;
  return (
    <section ref={section} className="relative h-dvh overflow-hidden bg-brand">
      <Tank level={level} color="--hi" submerged={under} />
      <div className="relative">{text}</div>
      <div ref={under} aria-hidden inert className="pointer-events-none absolute inset-0 text-on-hi" style={{ clipPath: 'inset(100% 0 0 0)' }}>{text}</div>
    </section>
  );
}
