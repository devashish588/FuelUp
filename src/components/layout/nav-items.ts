import { Activity, Dumbbell, Gauge, UtensilsCrossed } from 'lucide-react';

export const NAV = [
  { path: '/dashboard', label: 'Today', Icon: Gauge },
  { path: '/calories', label: 'Food', Icon: UtensilsCrossed },
  { path: '/exercise', label: 'Train', Icon: Dumbbell },
  { path: '/metrics', label: 'Progress', Icon: Activity },
] as const;
