import Link from 'next/link';
import { Wordmark } from '@/components/layout/mark';

// Prerendered at build so the service worker can precache it. Shown only for
// a page this device has never opened; everything else works offline.
export const dynamic = 'force-static';

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <Wordmark />
      <div>
        <h1 className="title text-[32px]">You&apos;re offline</h1>
        <p className="mt-3 text-ink-2">This page hasn&apos;t been saved on your device yet. Your log is here, and anything you add will sync when you&apos;re back online.</p>
      </div>
      <Link href="/dashboard" className="btn">Open today</Link>
    </div>
  );
}
