'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useUser } from '@/lib/auth/client';
import { ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Wordmark } from '@/components/layout/mark';
import { Tank } from '@/components/motion/tank';
import { Counter } from '@/components/motion/counter';
import { useProfileStore } from '@/stores/profile-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { generateRecommendation } from '@/lib/services/recommendation-engine';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';
import { useOnboardingGate } from '@/lib/session/use-onboarding-gate';
import { calculateAge, calculateBMI, generateId, toDateString } from '@/lib/utils';
import type { ActivityLevel, GoalType, Profile } from '@/lib/types';

const ACTIVITY: [ActivityLevel, string, string][] = [
  ['sedentary', 'Mostly sitting', 'Desk job, little exercise'],
  ['lightly_active', 'Lightly active', 'Exercise 1 to 3 days a week'],
  ['moderately_active', 'Active', 'Exercise 3 to 5 days a week'],
  ['very_active', 'Very active', 'Hard exercise most days'],
  ['extremely_active', 'Extremely active', 'Physical job and training'],
];
const PLAN: Record<GoalType, string> = {
  cut: 'A little less than you burn, so you lose fat at a pace you can keep up.',
  bulk: 'A little more than you burn, with the protein to turn it into muscle.',
  recomp: 'About what you burn, with enough protein to build muscle while your weight stays steady.',
  maintain: 'About what you burn, to keep your weight where it is.',
  custom: 'Your own target.',
};
const STEPS = 4;

export default function OnboardingPage() {
  const router = useRouter();
  const gate = useOnboardingGate();
  const { user } = useUser();
  const [step, setStep] = useState(0);
  const [back, setBack] = useState(false);
  const [f, setF] = useState({ name: '', born: '', gender: '' as '' | 'male' | 'female' | 'other', weight: '', height: '', fat: '', activity: '' as '' | ActivityLevel });
  const [finishing, setFinishing] = useState(false);
  const under = useRef<HTMLDivElement>(null);
  const set = (updates: Partial<typeof f>) => setF((x) => ({ ...x, ...updates }));

  // Someone already set up (a new device after sign-in, or a stray link) goes to their day.
  useEffect(() => { if (gate === 'ready' && !finishing) router.replace('/dashboard'); }, [gate, finishing, router]);

  const age = f.born ? calculateAge(f.born) : 0;
  const weight = parseFloat(f.weight), height = parseFloat(f.height);
  const rec = weight > 0 && height > 0 && f.gender && f.activity && age > 0
    ? generateRecommendation({ weight_kg: weight, height_cm: height, body_fat_percentage: parseFloat(f.fat) || null, age, gender: f.gender, activity_level: f.activity })
    : null;
  const problem = [
    null,
    !f.gender ? 'Choose one to continue' : !f.born ? 'Add your date of birth' : age < 13 || age > 110 ? 'FuelUp is for people aged 13 and over' : null,
    !(height >= 90 && height <= 260) ? 'Add your height in centimetres' : !(weight >= 25 && weight <= 400) ? 'Add your weight in kilograms' : null,
    !f.activity ? 'Choose the closest match' : null,
    null,
  ][step];

  const go = (to: number) => { setBack(to < step); setStep(to); window.scrollTo(0, 0); };
  const finish = (goal?: GoalType) => {
    if (!rec || !f.gender || !f.activity) return;
    setFinishing(true);
    const now = new Date().toISOString();
    const profile: Profile = {
      id: generateId(), full_name: f.name.trim() || user?.fullName || '', email: user?.primaryEmailAddress?.emailAddress ?? '',
      date_of_birth: f.born, gender: f.gender, activity_level: f.activity, goal: goal ?? rec.goal, unit_system: 'metric',
      daily_calorie_target: rec.daily_calories, protein_target_g: rec.protein_g, carbs_target_g: rec.carbs_g, fat_target_g: rec.fat_g,
      target_rate_kg_per_week: null, target_source: 'initial', created_at: now, updated_at: now,
    };
    useProfileStore.getState().completeOnboarding(profile);
    useMetricsStore.getState().addMetric({ user_id: '', date: toDateString(), weight_kg: weight, height_cm: height, bmi: calculateBMI(weight, height), body_fat_percentage: parseFloat(f.fat) || null, waist_cm: null, chest_cm: null, arms_cm: null, thighs_cm: null, notes: '' });
    router.replace('/dashboard');
  };

  if (step === 0) {
    const hero = (
      <div className="flex min-h-dvh flex-col px-6 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] lg:px-16">
        <Wordmark />
        <div className="mt-auto max-w-2xl">
          <h1 className="title text-[clamp(44px,13vw,92px)] leading-[0.95]">Eat. Train. See it add up.</h1>
          <p className="mt-5 max-w-[34ch] text-[18px] font-medium">Food and training in one log. It works without signal and without an account.</p>
          <div className="mt-9 grid gap-2 sm:max-w-sm">
            <span className="h-14" />
            <span className="h-12" />
          </div>
        </div>
      </div>
    );
    return (
      <main className="relative min-h-dvh overflow-hidden bg-petrol">
        <Tank level={0.56} color="--hi" submerged={under} />
        <div className="relative text-on-petrol">{hero}</div>
        <div ref={under} aria-hidden className="pointer-events-none absolute inset-0 text-on-hi" style={{ clipPath: 'inset(100% 0 0 0)' }}>{hero}</div>
        <div className="absolute inset-x-6 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] grid gap-2 sm:max-w-sm lg:left-16">
          <button type="button" onClick={() => go(1)} className="h-14 rounded-xl bg-[#0c2326] text-[17px] font-bold text-white transition-[scale] active:scale-[0.98]">Set up, about a minute</button>
          {ACCOUNTS_ENABLED && <Link href="/sign-in" className="grid h-12 place-items-center font-bold text-[#0c2326] underline underline-offset-4">I have an account</Link>}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => go(step - 1)} aria-label="Back" className="btn-icon -ml-3"><ArrowLeft size={22} /></button>
        <div role="progressbar" aria-label="Setup" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step} className="h-2 flex-1 overflow-hidden rounded-full bg-sunk"><div className="h-full origin-left bg-petrol transition-transform duration-500 ease-(--glide)" style={{ transform: `scaleX(${step / STEPS})` }} /></div>
      </div>
      <AnimatePresence mode="wait" initial={false} custom={back}>
        <motion.form key={step} className="flex flex-1 flex-col pt-7" onSubmit={(e) => { e.preventDefault(); if (!problem) { if (step < STEPS) go(step + 1); else finish(); } }}
          initial={{ x: back ? -36 : 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: back ? 36 : -36, opacity: 0, transition: { duration: 0.12 } }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
          <div className="flex-1">
            {step === 1 && (
              <div className="grid gap-6">
                <h1 className="title text-[34px]">About you</h1>
                <label className="grid gap-1 font-medium">First name, if you like<input className="field" autoComplete="given-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
                <label className="grid gap-1 font-medium">Date of birth<input type="date" className="field" autoComplete="bday" max={toDateString()} value={f.born} onChange={(e) => set({ born: e.target.value })} /></label>
                <fieldset><legend className="font-medium">Sex</legend><p className="mb-2 text-[14px] text-ink-2">Only used in the calorie formula.</p><div className="grid grid-cols-3 gap-2">{(['female', 'male', 'other'] as const).map((g) => <button key={g} type="button" aria-pressed={f.gender === g} className="chip justify-center capitalize" onClick={() => set({ gender: g })}>{g}</button>)}</div></fieldset>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-6">
                <h1 className="title text-[34px]">Your size</h1>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 font-medium">Height, cm<input type="number" inputMode="numeric" className="field num h-16 text-[30px]" placeholder="170" value={f.height} onChange={(e) => set({ height: e.target.value })} /></label>
                  <label className="grid gap-1 font-medium">Weight, kg<input type="number" inputMode="decimal" step="0.1" className="field num h-16 text-[30px]" placeholder="70" value={f.weight} onChange={(e) => set({ weight: e.target.value })} /></label>
                </div>
                <label className="grid gap-1 font-medium">Body fat %, if you know it<input type="number" inputMode="decimal" step="0.1" min={3} max={70} className="field" value={f.fat} onChange={(e) => set({ fat: e.target.value })} /></label>
              </div>
            )}
            {step === 3 && (
              <div className="grid gap-5">
                <h1 className="title text-[34px]">A normal week</h1>
                <div className="ledger border-y border-line" role="radiogroup" aria-label="Activity">
                  {ACTIVITY.map(([value, label, hint]) => (
                    <button key={value} type="button" role="radio" aria-checked={f.activity === value} onClick={() => set({ activity: value })} className="ledger-row min-h-[68px]">
                      <span className="flex-1"><span className="block text-[17px] font-semibold">{label}</span><span className="text-[15px] text-ink-2">{hint}</span></span>
                      <span aria-hidden className={`grid h-7 w-7 place-items-center rounded-full border-2 ${f.activity === value ? 'border-ink' : 'border-line'}`}>{f.activity === value && <span className="stamp h-3.5 w-3.5 rounded-full bg-ink" />}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {step === 4 && rec && (
              <div>
                <h1 className="title text-[34px]">Your daily fuel</h1>
                <p className="mt-7"><Counter value={rec.daily_calories} from={0} className="text-[104px]" label={`${rec.daily_calories} kilocalories a day`} /></p>
                <p className="title text-[22px]">kcal a day</p>
                <dl className="mt-7 grid grid-cols-3 gap-4 border-y border-line py-4">{([['Protein', rec.protein_g], ['Carbs', rec.carbs_g], ['Fat', rec.fat_g]] as const).map(([label, grams]) => <div key={label}><dt className="text-[15px] text-ink-2">{label}</dt><dd><Counter value={grams} from={0} className="text-[28px]" /> g</dd></div>)}</dl>
                <p className="mt-5 max-w-[46ch]">{PLAN[rec.goal]}</p>
                <p className="mt-3 max-w-[46ch] text-[15px] text-ink-2">This is an estimate, not medical advice. FuelUp corrects it from your own food and weight after about two weeks, and you can change it any time.</p>
              </div>
            )}
          </div>
          {problem && <p className="mt-6 text-center text-[15px] text-ink-2" role="status">{problem}</p>}
          <button type="submit" className="btn mt-3" disabled={!!problem || (step === STEPS && !rec)}>{step < STEPS ? 'Continue' : 'Start today'}</button>
        </motion.form>
      </AnimatePresence>
    </main>
  );
}
