'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useLogger } from '@/stores/logger-store';
import { cn } from '@/lib/utils';
import { NAV } from './nav-items';

export function BottomNav() {
  const pathname = usePathname();
  const menu = useLogger((s) => s.menu);
  const openMenu = useLogger((s) => s.openMenu);
  const item = ({ path, label, Icon }: (typeof NAV)[number]) => {
    const active = pathname.startsWith(path);
    return (
      <Link key={path} href={path} aria-current={active ? 'page' : undefined}
        className={cn('relative flex h-14 flex-col items-center justify-center gap-0.5 text-[0.75rem] transition-colors', active ? 'font-bold text-ink' : 'font-medium text-ink-2')}>
        {active && <motion.span layoutId="nav-mark" className="absolute top-0 h-[4px] w-9 rounded-b-full bg-hi" transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
        <Icon size={23} strokeWidth={active ? 2.3 : 1.8} />
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" style={{ viewTransitionName: 'nav' }} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2">
        {NAV.slice(0, 2).map(item)}
        <div className="flex justify-center">
          <button type="button" onClick={openMenu} aria-label="Log something" aria-haspopup="dialog" className="btn h-12 min-h-0 w-14 p-0">
            <Plus size={27} strokeWidth={2.6} className={cn('transition-[rotate] duration-200', menu && 'rotate-45')} />
          </button>
        </div>
        {NAV.slice(2).map(item)}
      </div>
    </nav>
  );
}
