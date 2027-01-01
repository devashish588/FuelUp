'use client';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth/client';
import { initLocalSession } from '@/lib/session/session-init';

/** How long to wait for sign-in before opening local data without it. */
const AUTH_WAIT_MS = 2500;

/**
 * Boots the local-first session once Clerk state is known and re-boots on
 * sign-in/out. Offline (or when Clerk can't load) it opens the data already
 * on this device. Renders nothing and never blocks the UI.
 */
export function LocalSessionBootstrap() {
  const { isLoaded, isSignedIn, userId } = useAuth();

  useEffect(() => {
    if (isLoaded) {
      void initLocalSession({ isLoaded: true, isSignedIn: !!isSignedIn, clerkUserId: userId ?? null });
      return;
    }
    const timer = setTimeout(
      () => void initLocalSession({ isLoaded: false, isSignedIn: false, clerkUserId: null, authUnavailable: true }),
      navigator.onLine ? AUTH_WAIT_MS : 0
    );
    return () => clearTimeout(timer);
  }, [isLoaded, isSignedIn, userId]);

  return null;
}
