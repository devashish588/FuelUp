'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth, useClerk, useUser } from '@/lib/auth/client';
import { ChevronRight } from 'lucide-react';
import { BackupPanel } from '@/components/data/backup-panel';
import { PageHeader } from '@/components/layout/header';
import { DiagnosticsCard } from '@/components/pwa/diagnostics-card';
import { InstallCard } from '@/components/pwa/install-card';
import { SyncStatusCard } from '@/components/sync/sync-status-card';
import { Section } from '@/components/ui/card';
import { confirmSheet } from '@/components/ui/confirm';
import { NumberField } from '@/components/ui/number-field';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ACTIVITY_LABELS, GOAL_LABELS } from '@/lib/constants';
import { resolveTargetRate } from '@/lib/calculations/energy';
import { heightOf, targetsFor, type Targets } from '@/lib/calculations/targets';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';
import { clearOwnerLocalData } from '@/lib/migration/reset';
import { useSessionStore } from '@/lib/session/session-store';
import { setTheme, useTheme } from '@/lib/theme';
import { useEnergyStore } from '@/stores/energy-store';
import { useExerciseStore } from '@/stores/exercise-store';
import { useMetricsStore } from '@/stores/metrics-store';
import { useProfileStore } from '@/stores/profile-store';
import { useRest } from '@/stores/rest-store';
import type { ActivityLevel, GoalType } from '@/lib/types';

type Field = 'full_name' | 'height_cm' | 'goal' | 'activity_level' | 'daily_calorie_target' | 'protein_target_g' | 'carbs_target_g' | 'fat_target_g' | 'target_rate_kg_per_week';
const LABEL: Record<Field, string> = {
  full_name: 'Name', height_cm: 'Height', goal: 'Goal', activity_level: 'Activity', daily_calorie_target: 'Calories', protein_target_g: 'Protein', carbs_target_g: 'Carbs', fat_target_g: 'Fat', target_rate_kg_per_week: 'Weekly pace',
};

async function resetEverything() {
  const { ownerId, mode } = useSessionStore.getState();
  const body = mode === 'user'
    ? 'This clears FuelUp from this device. The copy in your account stays, and downloads again if you keep using FuelUp here signed in.'
    : 'Your log exists only on this device, so this deletes it for good. Save a backup first if you might want it.';
  if (!(await confirmSheet({ title: 'Delete everything here?', body, yes: 'Delete everything' }))) return;
  try {
    if (ownerId) await clearOwnerLocalData(ownerId);
  } catch {
    toast("Some data couldn't be deleted. Close other FuelUp tabs and try again.");
    return;
  }
  useProfileStore.persist.clearStorage();
  useExerciseStore.persist.clearStorage();
  useRest.persist.clearStorage();
  // A full load starts every store empty.
  window.location.href = '/onboarding';
}

export default function SettingsPage() {
  const { profile, setProfile } = useProfileStore();
  const [field, setField] = useState<Field | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [offer, setOffer] = useState<Targets | null>(null);
  const metrics = useMetricsStore((s) => s.metrics);
  const theme = useTheme();
  if (!profile) return <PageHeader title="Settings" />;

  const value: Record<Field, string> = {
    full_name: profile.full_name || 'Add', height_cm: heightOf(profile, metrics) ? `${heightOf(profile, metrics)} cm` : 'Add', goal: GOAL_LABELS[profile.goal] ?? profile.goal, activity_level: (ACTIVITY_LABELS[profile.activity_level] ?? profile.activity_level).replace(/ \(.*/, ''),
    daily_calorie_target: `${profile.daily_calorie_target} kcal`, protein_target_g: `${profile.protein_target_g} g`, carbs_target_g: `${profile.carbs_target_g} g`, fat_target_g: `${profile.fat_target_g} g`,
    target_rate_kg_per_week: `${profile.target_rate_kg_per_week ?? resolveTargetRate(profile.goal, null)} kg`,
  };
  const row = (f: Field) => (
    <li key={f}><button type="button" onClick={() => { setField(f); setProblem(null); setDraft(f === 'height_cm' ? heightOf(profile, metrics) : f === 'full_name' || f === 'goal' || f === 'activity_level' ? null : profile[f]); }} className="ledger-row"><span className="flex-1 font-semibold">{LABEL[f]}</span><span className="text-ink-2">{value[f]}</span><ChevronRight size={18} className="text-ink-2" /></button></li>
  );
  const choose = (updates: Partial<typeof profile>) => { setProfile(updates); setField(null); useEnergyStore.getState().refresh(); };
  /** Goal, activity and height change what someone needs, so offer the new numbers. */
  const rethink = (updates: Partial<typeof profile>) => {
    choose(updates);
    const next = targetsFor({ ...profile, ...updates }, metrics, useEnergyStore.getState().state);
    if (next && (next.daily_calorie_target !== profile.daily_calorie_target || next.protein_target_g !== profile.protein_target_g)) setOffer(next);
    else toast('Saved');
  };
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (field === 'full_name') return choose({ full_name: String(new FormData(e.currentTarget).get('value')).trim() });
    if (field === 'target_rate_kg_per_week') {
      if (draft !== profile.target_rate_kg_per_week) useEnergyStore.getState().recordRateChange(profile.target_rate_kg_per_week, draft);
      return choose({ target_rate_kg_per_week: draft });
    }
    if (field === 'height_cm') return draft && draft >= 90 && draft <= 260 ? rethink({ height_cm: draft }) : setProblem('Enter your height in centimetres, such as 170.');
    if (!field || draft === null) return;
    const [least, most] = field === 'daily_calorie_target' ? [800, 15000] : [0, 1000];
    if (draft < least || draft > most) return setProblem(field === 'daily_calorie_target' ? 'FuelUp takes targets from 800 to 15,000 kcal. Going lower than 800 needs a doctor’s supervision.' : 'Enter up to 1,000 g.');
    // A target typed by hand pauses automatic updates.
    choose({ [field]: draft, target_source: 'manual' });
  };

  return (
    <>
      <PageHeader title="Settings" showBack />
      <div className="grid grid-cols-1 gap-9 lg:grid-cols-2 lg:gap-x-12">
        {ACCOUNTS_ENABLED && <Account />}
        <Section title="Look">
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">{([['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([t, label]) => <button key={t} type="button" role="radio" aria-checked={theme === t} className="chip justify-center px-1" onClick={() => setTheme(t)}>{label}</button>)}</div>
        </Section>
        <Section title="You"><ul className="ledger border-y border-line">{(['full_name', 'height_cm', 'goal', 'activity_level'] as const).map(row)}</ul></Section>
        <Section title="Daily targets">
          <ul className="ledger border-y border-line">{(['daily_calorie_target', 'protein_target_g', 'carbs_target_g', 'fat_target_g', 'target_rate_kg_per_week'] as const).map(row)}</ul>
          {profile.target_source === 'manual' && (
            <p className="mt-3 text-[0.9375rem] text-ink-2">You set these by hand, so automatic updates are paused. <button type="button" className="min-h-11 font-semibold text-ink underline underline-offset-4" onClick={() => setProfile({ target_source: 'initial' })}>Turn them back on</button></p>
          )}
        </Section>
        <Section title="Your data">
          <div className="grid gap-4">
            <SyncStatusCard />
            <BackupPanel />
            <button type="button" className="btn-quiet text-flare" onClick={() => void resetEverything()}>Delete everything on this device</button>
          </div>
        </Section>
        <Section title="App">
          <div className="grid gap-4">
            <InstallCard />
            <DiagnosticsCard />
            <p className="text-[0.875rem] text-ink-2">
              3D body made from <a className="underline underline-offset-2" href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer">BodyParts3D</a>, © The Database Center for Life Science, licensed under CC Attribution 4.0 International; simplified and reshaped for FuelUp. Packaged food data from <a className="underline underline-offset-2" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, under the Open Database License.
            </p>
          </div>
        </Section>
      </div>
      <Sheet open={!!field} onClose={() => setField(null)} title={field ? LABEL[field] : ''}>
        {field === 'goal' || field === 'activity_level' ? (
          <div role="radiogroup" aria-label={LABEL[field]} className="ledger">
            {Object.entries(field === 'goal' ? GOAL_LABELS : ACTIVITY_LABELS).map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={profile[field] === v} className="ledger-row" onClick={() => rethink(field === 'goal' ? { goal: v as GoalType } : { activity_level: v as ActivityLevel })}>
                <span className="flex-1 font-semibold">{label}</span><span aria-hidden className={`h-6 w-6 rounded-full border-2 ${profile[field] === v ? 'border-[7px] border-ink' : 'border-line'}`} />
              </button>
            ))}
          </div>
        ) : field && (
          <form key={field} onSubmit={save} className="grid gap-4">
            {field === 'full_name'
              ? <input name="value" aria-label="Name" defaultValue={profile.full_name} autoFocus maxLength={80} className="field h-14 text-[1.25rem]" />
              : <label className="relative block"><span className="sr-only">{LABEL[field]}</span>
                  <NumberField value={draft} onValue={(n) => { setDraft(n); setProblem(null); }} whole={field !== 'target_rate_kg_per_week' && field !== 'height_cm'} max={field === 'target_rate_kg_per_week' ? 1.5 : undefined} autoFocus className="field num h-16 pr-16 text-[1.75rem]" />
                  <span aria-hidden className="absolute top-1/2 right-4 -translate-y-1/2 text-ink-2">{field === 'daily_calorie_target' ? 'kcal' : field === 'target_rate_kg_per_week' ? 'kg' : field === 'height_cm' ? 'cm' : 'g'}</span>
                </label>}
            {field === 'target_rate_kg_per_week' && <p className="text-[0.9375rem] text-ink-2">Kilograms a week, up to 1.5. Leave it empty to use the usual pace for your goal.</p>}
            {problem && <p role="alert" className="text-[0.9375rem] text-flare">{problem}</p>}
            <button type="submit" className="btn">Save</button>
          </form>
        )}
      </Sheet>
      <Sheet open={!!offer} onClose={() => setOffer(null)} title="Update your targets?">
        {offer && (
          <div className="grid gap-5">
            <dl className="ledger border-y border-line">
              {([['Calories', 'daily_calorie_target', 'kcal'], ['Protein', 'protein_target_g', 'g'], ['Carbs', 'carbs_target_g', 'g'], ['Fat', 'fat_target_g', 'g']] as const).map(([label, key, unit]) => (
                <div key={key} className="ledger-row"><dt className="flex-1 font-semibold">{label}</dt><dd className="num text-[1.1875rem]"><span className="text-ink-2">{profile[key].toLocaleString()} to </span>{offer[key].toLocaleString()} {unit}</dd></div>
              ))}
            </dl>
            <p className="text-[0.9375rem] text-ink-2">{offer.target_source === 'adaptive' ? 'Worked out from what you actually burn.' : 'Worked out from your size, age and activity.'}</p>
            <div className="grid gap-3">
              <button type="button" className="btn" onClick={() => { setProfile(offer); useEnergyStore.getState().refresh(); setOffer(null); toast('Targets updated'); }}>Use these</button>
              <button type="button" className="btn-quiet" onClick={() => setOffer(null)}>Keep my current targets</button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

function Account() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut, openUserProfile } = useClerk();
  return (
    <Section title="Account">
      {isSignedIn ? (
        <div className="grid gap-3">
          <p>Signed in as <b>{user?.primaryEmailAddress?.emailAddress}</b>. Your log is backed up and synced.</p>
          <div className="flex gap-2"><button type="button" className="btn-quiet" onClick={() => openUserProfile()}>Manage account</button><button type="button" className="btn-quiet" onClick={() => void signOut({ redirectUrl: '/' })}>Sign out</button></div>
        </div>
      ) : isLoaded ? (
        <div className="grid gap-3">
          <p className="text-ink-2">Your log lives only on this device. Sign in to back it up and use it on your other devices; everything you have comes with you.</p>
          <div className="flex gap-2"><Link href="/sign-up" className="btn flex-1">Create account</Link><Link href="/sign-in" className="btn-quiet min-h-13 flex-1">Sign in</Link></div>
        </div>
      ) : <p className="text-ink-2">Account settings need a connection. Everything else works offline.</p>}
    </Section>
  );
}
