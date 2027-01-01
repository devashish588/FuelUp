'use client';
import { useSyncExternalStore } from 'react';
import { toDateString } from '.';

function subscribe(notify: () => void): () => void {
  // Midnight passes while the app sits open or in the background.
  const timer = setInterval(notify, 30_000);
  document.addEventListener('visibilitychange', notify);
  window.addEventListener('focus', notify);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', notify);
    window.removeEventListener('focus', notify);
  };
}

/** Today's date, kept right when the day changes under an open app. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => toDateString(), () => toDateString());
}
