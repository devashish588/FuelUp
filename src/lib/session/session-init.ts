// =============================================
// FuelUp - Local session initialization (client, single flow)
// App start → Clerk state → owner namespace → legacy migration →
// device carryover → load domain stores → render.
//
// Runs from <LocalSessionBootstrap/> on auth change. Never throws: offline
// or signed-out sessions fall back to the device namespace so data
// operations never depend on the network.
// =============================================
'use client';
import { getOrCreateDeviceId, isDeviceOwner, toDeviceOwner } from './owner';
import { useSessionStore } from './session-store';
import { migrateLegacyStorageToIdb } from '@/lib/migration/legacy-migration';
import { carryOverDeviceDataToUser, mergeDuplicateHabits } from '@/lib/migration/carryover';
import { setupSyncTriggers } from '@/lib/sync/sync-triggers';
import { seedPlanSync } from '@/lib/repositories/workout-repository';
import { syncNow } from '@/lib/sync/sync-controller';
import { loadAllStores } from './load-stores';
import { startTabSync } from './tab-sync';
import { logger } from '@/lib/logger/logger';
import { useProfileStore } from '@/stores/profile-store';
import { useHabitStore } from '@/stores/habit-store';

const LAST_USER_KEY = 'fuelup-last-user';

interface LastUser {
  clerkUserId: string;
  ownerId: string;
}

/** Who last signed in on this device, so their data opens without a network. */
export function readLastUser(): LastUser | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(LAST_USER_KEY) ?? 'null') as LastUser | null;
    return value && typeof value.clerkUserId === 'string' && typeof value.ownerId === 'string' ? value : null;
  } catch {
    return null;
  }
}

function writeLastUser(value: LastUser | null): void {
  try {
    if (value) window.localStorage.setItem(LAST_USER_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // Private mode: offline start falls back to the device namespace.
  }
}

interface InitParams {
  isLoaded: boolean;
  isSignedIn: boolean;
  clerkUserId: string | null;
  /** Clerk can't be reached: open this device's data without waiting for it. */
  authUnavailable?: boolean;
}

let inFlight: Promise<void> | null = null;
let initializedFor: string | null = null;

async function fetchFuelUpUserId(): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    // Identity comes from the Clerk session cookie; no id is sent.
    const res = await fetch('/api/me', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === 'string' && data.id.length > 0 ? data.id : null;
  } catch (error) {
    logger.error('Owner resolution fell back to device namespace', {});
    void error;
    return null;
  }
}

/** Boot (or re-boot on auth change) the local-first session. Idempotent. */
export function initLocalSession(params: InitParams): Promise<void> {
  if (!params.isLoaded && !params.authUnavailable) return Promise.resolve();
  const cacheKey = params.authUnavailable ? 'offline' : `${params.isSignedIn ? 'in' : 'out'}:${params.clerkUserId ?? '-'}`;
  if (initializedFor === cacheKey && inFlight === null) return Promise.resolve();
  // Sign-in state can settle while an offline boot is still running: go next, don't get dropped.
  if (inFlight) return inFlight.then(() => initLocalSession(params));

  inFlight = (async () => {
    const deviceOwner = toDeviceOwner(getOrCreateDeviceId());
    let ownerId = deviceOwner;
    let mode: 'user' | 'device' = 'device';
    let fuelUpUserId: string | null = null;

    if (params.isSignedIn && params.clerkUserId) {
      const last = readLastUser();
      const known = last?.clerkUserId === params.clerkUserId ? last.ownerId : null;
      const resolved = (await fetchFuelUpUserId()) ?? known;
      if (resolved) {
        ownerId = resolved;
        mode = 'user';
        fuelUpUserId = resolved;
        writeLastUser({ clerkUserId: params.clerkUserId, ownerId: resolved });
      }
    } else if (params.authUnavailable) {
      const last = readLastUser();
      if (last) {
        ownerId = last.ownerId;
        mode = 'user';
        fuelUpUserId = last.ownerId;
      }
    } else {
      writeLastUser(null); // a real sign-out
    }

    // Legacy localStorage → this owner's namespace (markers make it a no-op rerun).
    try {
      await migrateLegacyStorageToIdb(ownerId);
    } catch (error) {
      logger.error('Legacy migration failed (non-fatal)', {});
      void error;
    }

    // Signed in with data on this device → it joins the account and uploads.
    if (mode === 'user' && !isDeviceOwner(ownerId)) {
      try {
        await carryOverDeviceDataToUser(deviceOwner, ownerId);
      } catch (error) {
        logger.error('Carryover failed (non-fatal)', {});
        void error;
      }
    }

    useSessionStore.getState().setSession({
      ownerId,
      mode,
      fuelUpUserId,
      clerkUserId: params.clerkUserId,
    });

    await loadAllStores(ownerId);
    // Someone with data on this device goes straight in, before any network.
    if (useProfileStore.getState().isOnboarded) useSessionStore.getState().setBooted();

    // Sync triggers + initial cycle (user namespaces only; device-local
    // never uploads — enforced inside the controller).
    setupSyncTriggers();
    startTabSync();
    if (mode === 'user') {
      try {
        await syncNow();
        if (!params.authUnavailable && (await seedPlanSync(ownerId))) await syncNow();
        if (!params.authUnavailable && (await mergeDuplicateHabits(ownerId)) > 0) {
          await useHabitStore.getState().load(ownerId);
          await syncNow();
        }
      } catch (error) {
        logger.error('Initial sync failed (non-fatal; local data intact)', {});
        void error;
      }
    }
    useHabitStore.getState().initDefaultHabits();
    useSessionStore.getState().setBooted();
    initializedFor = cacheKey;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

/** Current owner for imperative store actions (null until bootstrap runs). */
export function currentOwnerId(): string | null {
  return useSessionStore.getState().ownerId;
}
