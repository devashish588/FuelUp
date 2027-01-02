'use client';
import { useState } from 'react';

/** "72,5" and "72.5" are the same number. Anything unreadable is null. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  return /^\d*\.?\d*$/.test(text) && /\d/.test(text) ? parseFloat(text) : null;
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | null;
  onValue: (value: number | null) => void;
  /** Whole numbers only. */
  whole?: boolean;
  max?: number;
};

/**
 * A number box that takes a comma or a point on any phone. Browsers' own number inputs
 * silently drop the comma, turning 72,5 into 725.
 */
export function NumberField({ value, onValue, whole, max, ...rest }: Props) {
  const [text, setText] = useState(value === null ? '' : String(value));
  // Changed from outside (a stepper, a suggestion): show that. Otherwise keep what's typed, like "72."
  if (parseDecimal(text) !== value) setText(value === null ? '' : String(value));
  return (
    <input type="text" inputMode={whole ? 'numeric' : 'decimal'} autoComplete="off" onFocus={(e) => e.target.select()} {...rest} value={text}
      onChange={(e) => {
        const raw = e.target.value.replace(whole ? /[^\d]/g : /[^\d.,]/g, '').slice(0, 9);
        const parsed = parseDecimal(raw);
        if (raw !== '' && parsed === null) return;
        if (parsed !== null && max !== undefined && parsed > max) return;
        setText(raw);
        onValue(parsed);
      }} />
  );
}
