'use client';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Letters } from '@/components/motion/letters';

export function PageHeader({ title, showBack, rightAction, subtitle }: {
  title: string;
  showBack?: boolean;
  rightAction?: React.ReactNode;
  subtitle?: string;
}) {
  const router = useRouter();
  return (
    <header className="flex min-h-16 items-end justify-between gap-3 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-4 lg:pt-10">
      <div className="flex min-w-0 items-center gap-1">
        {showBack && <button type="button" onClick={() => router.back()} aria-label="Back" className="btn-icon -ml-3"><ArrowLeft size={22} /></button>}
        <div className="min-w-0">
          <h1 className="title text-[32px]"><Letters text={title} /></h1>
          {subtitle && <p className="mt-1 text-[0.9375rem] text-ink-2">{subtitle}</p>}
        </div>
      </div>
      {rightAction}
    </header>
  );
}
