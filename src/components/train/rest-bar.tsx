'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { buzz } from '@/components/motion/reduced';
import { useExerciseStore } from '@/stores/exercise-store';
import { useRest } from '@/stores/rest-store';

let audio: AudioContext | null = null;
/** Browsers only allow sound after a tap, so the set tick opens the channel. */
export function armChime(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // No sound here; the vibration and the bar still tell you.
  }
}
function chime(): void {
  if (!audio || audio.state !== 'running') return;
  for (const [i, pitch] of [660, 880].entries()) {
    const tone = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * 0.16;
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.32);
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Rest between sets: a full bar that drains. Follows you to every screen while you train. */
export function RestBar() {
  const { endsAt, total, adjust, stop } = useRest();
  const training = useExerciseStore((s) => !!s.activeWorkout);
  const [left, setLeft] = useState(0);
  const fill = useRef<HTMLDivElement>(null);
  const running = endsAt !== null && training;

  useEffect(() => {
    if (endsAt === null || !training) return;
    const tick = () => {
      const ms = endsAt - Date.now();
      if (fill.current) fill.current.style.transform = `scaleX(${Math.max(0, Math.min(1, ms / 1000 / total))})`;
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms > 0) return;
      // Coming back long after it ended shouldn't ring.
      if (ms > -3000) { chime(); buzz([60, 80, 60, 80, 160]); }
      stop();
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [endsAt, total, training, stop]);

  return (
    <AnimatePresence>
      {running && (
        <motion.div role="timer" aria-label={`Rest, ${clock(left)} left`} className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+3.55rem)] z-30 overflow-hidden bg-petrol-deep text-on-petrol lg:inset-x-auto lg:right-8 lg:bottom-8 lg:w-96 lg:rounded-2xl"
          initial={{ y: '110%' }} animate={{ y: 0 }} exit={{ y: '110%' }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
          <div ref={fill} aria-hidden className="absolute inset-0 origin-left bg-petrol transition-transform duration-200 ease-linear" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-hi/25" />
          <div className="relative mx-auto flex h-16 max-w-lg items-center gap-1 px-4">
            <span className="text-[15px] font-medium text-on-petrol-2">Rest</span>
            <span className="num ml-2 flex-1 text-[34px] leading-none">{clock(left)}</span>
            <button type="button" onClick={() => adjust(-15)} className="min-h-11 rounded-lg px-3 font-bold">−15</button>
            <button type="button" onClick={() => adjust(15)} className="min-h-11 rounded-lg px-3 font-bold">+15</button>
            <button type="button" onClick={stop} aria-label="Skip rest" className="btn-icon text-on-petrol"><X size={22} /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
