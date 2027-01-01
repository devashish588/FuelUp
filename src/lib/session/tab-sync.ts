'use client';
import { STORAGE_KEYS } from '@/config/app';
import { useExerciseStore } from '@/stores/exercise-store';
import { onSaved } from '@/stores/write-through';
import { loadAllStores } from './load-stores';
import { useSessionStore } from './session-store';

let started = false;

/** Two open tabs share one database: when one saves, the other re-reads. */
export function startTabSync(): void {
  if (started || typeof BroadcastChannel === 'undefined') return;
  started = true;
  const channel = new BroadcastChannel('fuelup');
  onSaved(() => channel.postMessage('saved'));
  let timer: ReturnType<typeof setTimeout> | undefined;
  channel.onmessage = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const { ownerId } = useSessionStore.getState();
      if (ownerId) void loadAllStores(ownerId);
    }, 150);
  };
  // The workout in progress lives in localStorage.
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEYS.exercise) void useExerciseStore.persist.rehydrate();
  });
}
