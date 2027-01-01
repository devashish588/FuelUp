'use client';
import { create } from 'zustand';
import { Sheet } from './sheet';

interface Ask { title: string; body?: string; yes: string; no?: string }
const useAsk = create<{ ask: Ask | null; answer: (yes: boolean) => void }>()(() => ({ ask: null, answer: () => {} }));

/** Ask before something that can't be undone. Resolves true only for an explicit yes. */
export function confirmSheet(ask: Ask): Promise<boolean> {
  useAsk.getState().answer(false);
  return new Promise((resolve) => useAsk.setState({
    ask,
    answer: (yes) => { useAsk.setState({ ask: null, answer: () => {} }); resolve(yes); },
  }));
}

export function Confirmer() {
  const { ask, answer } = useAsk();
  return (
    <Sheet open={!!ask} onClose={() => answer(false)} title={ask?.title ?? ''}>
      {ask && (
        <div className="grid gap-5">
          {ask.body && <p className="text-ink-2">{ask.body}</p>}
          <div className="grid gap-3">
            <button type="button" className="btn-quiet min-h-13 border-flare text-flare" onClick={() => answer(true)}>{ask.yes}</button>
            <button type="button" className="btn" onClick={() => answer(false)}>{ask.no ?? 'Keep it'}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
