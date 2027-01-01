'use client';
import { useEffect } from 'react';
import { create } from 'zustand';
import { AnimatePresence, motion } from 'motion/react';

interface Toast { id: number; message: string; action?: { label: string; run: () => void } }
const useToast = create<{ toast: Toast | null }>()(() => ({ toast: null }));
let next = 0;

export function toast(message: string, action?: Toast['action']): void {
  useToast.setState({ toast: { id: ++next, message, action } });
}

export function Toaster() {
  const current = useToast((s) => s.toast);
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => useToast.setState({ toast: null }), current.action ? 6000 : 2600);
    return () => clearTimeout(timer);
  }, [current]);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-[70] flex justify-center px-5 lg:bottom-8">
      <AnimatePresence mode="popLayout">
        {current && (
          <motion.div key={current.id} className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-xl bg-face pr-2 pl-4 text-[15px] font-medium text-on-petrol shadow-xl"
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 34 }}>
            <span className="py-2 pr-2">{current.message}</span>
            {current.action && (
              <button type="button" className="min-h-11 rounded-lg px-3 font-bold text-hi" onClick={() => { current.action?.run(); useToast.setState({ toast: null }); }}>{current.action.label}</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
