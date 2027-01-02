import { cn } from '@/lib/utils';

/** A raised surface. Use for a real object, not to box every section. */
export function Card({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  if (onClick) return <button type="button" onClick={onClick} className={cn('card block w-full p-4 text-left', className)}>{children}</button>;
  return <div className={cn('card p-4', className)}>{children}</div>;
}

export function Section({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('settle', className)}>
      <div className="mb-1 flex min-h-11 items-center justify-between gap-3">
        <h2 className="heading text-[1.1875rem]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ message, action, onAction }: { message: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-line py-6">
      <p className="max-w-[38ch] text-ink-2">{message}</p>
      {action && onAction && <button type="button" onClick={onAction} className="btn-quiet">{action}</button>}
    </div>
  );
}
