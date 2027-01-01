'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus, Repeat, Settings } from 'lucide-react';
import { useLogger } from '@/stores/logger-store';
import { cn } from '@/lib/utils';
import { NAV } from './nav-items';
import { Wordmark } from './mark';

export function Sidebar() {
  const pathname = usePathname();
  const openMenu = useLogger((s) => s.openMenu);
  return (
    <aside style={{ viewTransitionName: 'nav' }} className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-4 py-6 lg:flex">
      <Wordmark className="px-2" />
      <button type="button" onClick={openMenu} className="btn mt-8"><Plus size={20} strokeWidth={2.6} /> Log</button>
      <nav aria-label="Main" className="mt-5 grid gap-1">
        {[...NAV, { path: '/habits', label: 'Habits', Icon: Repeat }, { path: '/settings', label: 'Settings', Icon: Settings }].map(({ path, label, Icon }) => {
          const active = pathname.startsWith(path);
          return (
            <Link key={path} href={path} aria-current={active ? 'page' : undefined}
              className={cn('flex h-11 items-center gap-3 rounded-[10px] px-3 transition-colors', active ? 'bg-brand font-bold text-on-brand' : 'font-medium hover:bg-ink/5')}>
              <Icon size={20} /> {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
