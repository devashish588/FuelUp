'use client';
import { usePwaStore } from '@/lib/pwa/pwa-store';

/**
 * Unobtrusive update prompt: appears only when a newer service worker is
 * waiting. Reload is strictly user-initiated (never during a workout unless
 * the user chooses it); dismissing hides it for this session.
 */
export function PwaUpdateBanner() {
  const { updateWaiting, dismissed, dismissUpdate, applyUpdate } = usePwaStore();

  if (!updateWaiting || dismissed) return null;

  return (
    <div role="status" className="rise fixed inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[65] mx-auto flex max-w-md items-center gap-1 rounded-xl bg-face py-1.5 pr-1.5 pl-4 text-on-brand shadow-xl">
      <p className="flex-1 text-[0.9375rem] font-medium">A new version is ready</p>
      <button type="button" onClick={dismissUpdate} className="min-h-11 rounded-lg px-3 font-semibold text-on-brand-2">Later</button>
      <button type="button" onClick={applyUpdate} className="min-h-11 rounded-lg px-3 font-bold text-hi">Update</button>
    </div>
  );
}
