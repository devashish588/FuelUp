'use client';
import { useState } from 'react';
import { Sparkles, Camera, ScanLine } from 'lucide-react';
import { useCalorieStore } from '@/stores/calorie-store';
import { isAiOnline, requestFoodParse, type AiClientError } from '@/lib/ai/client';
import { resolveFoodCandidates, type ResolvedFoodItem } from '@/lib/ai/resolve';
import type { MealType } from '@/lib/types';
import { AiReviewPanel } from './ai-review-panel';
import { MealScanPanel } from './meal-scan-panel';
import { LabelScanPanel } from './label-scan-panel';

type AiMode = 'describe' | 'meal' | 'label';

const MODES: { key: AiMode; label: string; icon: typeof Sparkles }[] = [
  { key: 'describe', label: 'Describe', icon: Sparkles },
  { key: 'meal', label: 'Scan Meal', icon: Camera },
  { key: 'label', label: 'Scan Label', icon: ScanLine },
];

export function AiFoodLogger({ date, onLogged }: { date: string; onLogged: () => void }) {
  const foodItems = useCalorieStore((s) => s.foodItems);
  const [mode, setMode] = useState<AiMode>('describe');
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [items, setItems] = useState<ResolvedFoodItem[] | null>(null);
  const [meal, setMeal] = useState<MealType>('lunch');
  const [notice, setNotice] = useState<string | null>(null);

  const offline = !isAiOnline();

  const switchMode = (next: AiMode) => {
    setMode(next);
    setItems(null);
    setError(null);
    setNotice(null);
  };

  const parse = async () => {
    const value = text.trim();
    if (!value || parsing) return;
    setError(null);
    setNotice(null);
    setItems(null);
    setParsing(true);
    try {
      const result = await requestFoodParse(value);
      if (result.items.length === 0 || result.clarificationRequired) {
        setError({ message: "Couldn't understand that meal. You can edit it manually.", retryable: true });
        return;
      }
      setMatching(true);
      // Resolution is local + synchronous; the state flip keeps the
      // "Matching foods…" indicator honest on slow devices.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const resolved = resolveFoodCandidates(result.items, foodItems);
      const hint = resolved.find((r) => r.mealHint)?.mealHint;
      setMeal(hint ?? 'lunch');
      setItems(resolved);
      setNotice(`Found ${resolved.length} item${resolved.length === 1 ? '' : 's'} — review before adding.`);
    } catch (e) {
      const err = e as AiClientError;
      setError({ message: err.message ?? 'AI unavailable — use manual logging.', retryable: err.retryable !== false });
    } finally {
      setParsing(false);
      setMatching(false);
    }
  };

  const reset = () => {
    setItems(null);
    setError(null);
    setNotice(null);
    setText('');
  };

  return (
    <div>
      <div className="flex gap-2 mb-4" role="tablist" aria-label="How to add it">
        {MODES.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={mode === m.key}
            onClick={() => switchMode(m.key)}
            className="chip flex-1 justify-center gap-1.5 px-1"
          >
            <m.icon className="w-3.5 h-3.5" />
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'meal' ? (
        <MealScanPanel date={date} onLogged={onLogged} />
      ) : mode === 'label' ? (
        <LabelScanPanel />
      ) : items === null ? (
        <div className="space-y-3">
          <label htmlFor="ai-meal-text" className="text-[14px] font-bold text-ink-2">
            Describe your meal
          </label>
          <textarea
            id="ai-meal-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='e.g. "2 rotis, 200g chicken curry and a bowl of dal"'
            rows={3}
            maxLength={500}
            disabled={parsing || offline}
            className="field resize-none"
            aria-describedby="ai-hint"
          />
          <p id="ai-hint" className="text-[14px] text-ink-2">
            You check every item before it&apos;s added. Calories come from FuelUp&apos;s food list.
          </p>
          {offline ? (
            <p role="status" className="text-[15px] text-ink">
              You&apos;re offline. Manual food logging is available.
            </p>
          ) : (
            <button onClick={parse} disabled={parsing || text.trim().length === 0} className="w-full btn py-3 min-h-[48px] flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              {parsing ? 'Understanding your meal…' : 'Find the foods'}
            </button>
          )}
          <div aria-live="polite">
            {matching && <p className="text-[15px] text-ink-2">Matching foods…</p>}
            {error && (
              <div role="alert" className="rounded-xl bg-panel border border-ink p-3">
                <p className="text-[15px] text-ink">{error.message}</p>
                <button onClick={parse} className="mt-2 text-[15px] font-bold text-ink underline">
                  Try again
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <AiReviewPanel
          items={items}
          onItemsChange={setItems}
          meal={meal}
          onMealChange={setMeal}
          notice={notice}
          date={date}
          onConfirmed={onLogged}
          onReset={reset}
        />
      )}
    </div>
  );
}
