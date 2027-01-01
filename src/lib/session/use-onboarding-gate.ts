'use client';
import { useSyncExternalStore } from 'react';
import { useProfileStore } from '@/stores/profile-store';
import { useSessionStore } from './session-store';

const noop = () => () => {};

/** False on the server and during hydration, when saved state can't be read yet. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

/**
 * 'wait' until it is certain whether this person has been set up. Deciding
 * earlier sent returning users back to onboarding on every reload.
 */
export function useOnboardingGate(): 'wait' | 'onboard' | 'ready' {
  const hydrated = useHydrated();
  const isOnboarded = useProfileStore((s) => s.isOnboarded);
  const booted = useSessionStore((s) => s.booted);
  if (!hydrated) return 'wait';
  if (isOnboarded) return 'ready';
  return booted ? 'onboard' : 'wait';
}
