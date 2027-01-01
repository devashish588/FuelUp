'use client';
import { useEffect, useRef } from 'react';
import { animate } from 'motion/react';
import { prefersReducedMotion } from './reduced';
import { cn } from '@/lib/utils';

const STRIP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/**
 * A mechanical counter. The last drum turns freely; every other drum moves only
 * while all the drums to its right go from 9 to 0, as on a real pump.
 */
export function drumOffset(value: number, place: number): number {
  const size = 10 ** place;
  // Only the final unit before rolling over moves this drum.
  const carry = Math.max(0, (value % size) - (size - 1));
  return (Math.floor(value / size + 1e-9) % 10) + carry;
}

export function Counter({ value, digits = 1, decimals = 0, className, label, from }: {
  value: number;
  /** Minimum drums shown before the decimal point. */
  digits?: number;
  decimals?: 0 | 1;
  className?: string;
  /** Read out instead of the bare number, e.g. "1261 kilocalories eaten". */
  label?: string;
  /** Roll up from this value on first show. */
  from?: number;
}) {
  const factor = 10 ** decimals;
  const target = Math.max(0, Math.round((Number.isFinite(value) ? value : 0) * factor));
  const places = Math.max(digits + decimals, String(target).length);
  const strips = useRef<(HTMLSpanElement | null)[]>([]);
  const shown = useRef(from === undefined ? target : from * factor);

  useEffect(() => {
    const paint = (v: number) => {
      shown.current = v;
      strips.current.forEach((el, place) => {
        if (el) el.style.transform = `translateY(${-drumOffset(v, place) * (100 / STRIP.length)}%)`;
      });
    };
    if (prefersReducedMotion() || shown.current === target) {
      paint(target);
      return;
    }
    paint(shown.current);
    const controls = animate(shown.current, target, {
      duration: Math.min(1.1, 0.35 + Math.log10(Math.abs(target - shown.current) + 1) * 0.25),
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: paint,
    });
    return () => controls.stop();
  }, [target, places]);

  const drums = Array.from({ length: places }, (_, i) => places - 1 - i);
  return (
    <span className={cn('num inline-flex leading-none', className)}>
      <span className="sr-only">{label ?? (target / factor).toLocaleString()}</span>
      <span aria-hidden className="inline-flex">
        {drums.map((place) => {
          const number = place - decimals;
          return (
            <span key={place} className="inline-flex">
              {decimals > 0 && place === decimals - 1 && <span>.</span>}
              <span className="drum relative inline-block h-[1.1em] w-[0.56em] overflow-hidden text-center">
                {/* In the flow so the counter sits on the text baseline. */}
                <span className="invisible block leading-[1.1em]">0</span>
                <span
                  ref={(el) => { strips.current[place] = el; }}
                  className="absolute inset-x-0 top-0 block will-change-transform"
                  style={{ transform: `translateY(${-drumOffset(target, place) * (100 / STRIP.length)}%)` }}
                >
                  {STRIP.map((n, i) => <span key={i} className="block h-[1.1em] leading-[1.1em]">{n}</span>)}
                </span>
              </span>
              {number > 0 && number % 3 === 0 && <span className="w-[0.14em]" />}
            </span>
          );
        })}
      </span>
    </span>
  );
}
