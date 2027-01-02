'use client';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHydrated } from '@/lib/session/use-onboarding-gate';

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled),select,textarea,[tabindex]:not([tabindex="-1"])';

/** Bottom sheet on a phone, dialog on a desktop. Drag it down, tap outside, or press Escape to close. */
export function Sheet({ open, onClose, title, children, footer, tall, flush }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Keep full height so content can change without the sheet jumping. */
  tall?: boolean;
  /** Content manages its own padding. */
  flush?: boolean;
}) {
  const hydrated = useHydrated();
  const drag = useDragControls();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const titleId = useId();
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      // Only the top sheet answers.
      const sheets = document.querySelectorAll('[data-sheet]');
      if (sheets[sheets.length - 1] !== panel.current) return;
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((n) => n.offsetParent);
      const first = items[0], last = items[items.length - 1];
      if (!first) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center">
          <motion.div
            className="absolute inset-0 bg-(--scrim)" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
          />
          <motion.div
            ref={panel} data-sheet role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            className={cn('relative flex w-full max-w-xl flex-col rounded-t-[22px] bg-ground text-ink outline-none lg:rounded-[22px]',
              tall ? 'h-[92dvh] lg:h-[80dvh]' : 'max-h-[92dvh] lg:max-h-[80dvh]')}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '105%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 40, mass: 0.9 }}
            drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.02, bottom: 0.7 }}
            onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 600) onClose(); }}
          >
            <div className="shrink-0 touch-none select-none px-5 pt-2.5" onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto h-1 w-10 rounded-full bg-line lg:hidden" />
              <div className="flex min-h-14 items-center justify-between gap-3">
                <h2 id={titleId} className="heading text-[1.25rem]">{title}</h2>
                <button type="button" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label="Close" className="btn-icon -mr-2.5"><X size={22} /></button>
              </div>
            </div>
            <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', !flush && 'px-5 pb-6', !footer && 'pb-[max(1.5rem,env(safe-area-inset-bottom))]')}>{children}</div>
            {footer && <div className="shrink-0 border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
