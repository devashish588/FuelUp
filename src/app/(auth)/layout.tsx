import Link from 'next/link';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';
import { Wordmark } from '@/components/layout/mark';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-5 py-10">
      <Wordmark />
      {children}
      {ACCOUNTS_ENABLED && (
      <p className="text-[0.9375rem] text-ink-2">
        An account backs up your log and syncs it between devices.{' '}
        <Link href="/" className="font-semibold text-ink underline underline-offset-4">Use FuelUp without one</Link>
      </p>
      )}
    </div>
  );
}
