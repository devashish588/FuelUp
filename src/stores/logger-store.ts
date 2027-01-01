'use client';
import { create } from 'zustand';
import { toDateString } from '@/lib/utils';
import type { FoodLog, MealType } from '@/lib/types';

export type FoodStart = 'find' | 'scan' | 'photo' | 'create' | 'recipes';

export interface FoodRequest {
  date: string;
  meal: MealType;
  start: FoodStart;
  /** Editing an existing entry. */
  log?: FoodLog;
}

interface LoggerState {
  menu: boolean;
  weight: boolean;
  food: FoodRequest | null;
  openMenu: () => void;
  openWeight: () => void;
  openFood: (request?: Partial<FoodRequest>) => void;
  close: () => void;
}

/** The meal someone is most likely logging right now. */
export function mealForHour(hour: number): MealType {
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 16) return 'lunch';
  if (hour >= 18 && hour < 23) return 'dinner';
  return 'snack';
}

/** Which logging sheet is open. They live in the app shell, so any screen can open one. */
export const useLogger = create<LoggerState>()((set) => ({
  menu: false,
  weight: false,
  food: null,
  openMenu: () => set({ menu: true }),
  openWeight: () => set({ menu: false, weight: true }),
  openFood: (request) =>
    set({
      menu: false,
      food: {
        date: request?.log?.date ?? request?.date ?? toDateString(),
        meal: request?.log?.meal_type ?? request?.meal ?? mealForHour(new Date().getHours()),
        start: request?.start ?? 'find',
        log: request?.log,
      },
    }),
  close: () => set({ menu: false, weight: false, food: null }),
}));
