'use client';
import { useSyncExternalStore } from 'react';
import { THEME_KEY } from './theme-script';

export type Theme = 'system' | 'light' | 'dark';

function read(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  window.dispatchEvent(new Event('fuelup-theme'));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('fuelup-theme', onChange);
  return () => window.removeEventListener('fuelup-theme', onChange);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => 'system');
}
