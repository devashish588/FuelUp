'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface RestState {
  /** Clock times, so the countdown stays right while the phone is locked. */
  endsAt: number | null;
  total: number;
  /** Seconds of rest to start after each set. 0 turns the timer off. */
  preferred: number;
  start: () => void;
  adjust: (seconds: number) => void;
  stop: () => void;
  setPreferred: (seconds: number) => void;
}

export const useRest = create<RestState>()(
  persist(
    (set, get) => ({
      endsAt: null,
      total: 0,
      preferred: 90,
      start: () => {
        const { preferred } = get();
        if (preferred > 0) set({ endsAt: Date.now() + preferred * 1000, total: preferred });
      },
      adjust: (seconds) => {
        const { endsAt, total } = get();
        if (endsAt === null) return;
        const next = Math.max(Date.now(), endsAt + seconds * 1000);
        set({ endsAt: next, total: Math.max(total, (next - Date.now()) / 1000) });
      },
      stop: () => set({ endsAt: null }),
      setPreferred: (preferred) => set({ preferred }),
    }),
    { name: 'fuelup-rest' }
  )
);
