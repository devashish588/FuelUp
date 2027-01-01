'use client';
import { useEffect, ViewTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BottomNav } from '@/components/layout/bottom-nav';
import { Sidebar } from '@/components/layout/sidebar';
import { Mark } from '@/components/layout/mark';
import { LogSheets } from '@/components/layout/log-sheets';
import { RestBar } from '@/components/train/rest-bar';
import { useOnboardingGate } from '@/lib/session/use-onboarding-gate';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const gate = useOnboardingGate();
  useEffect(() => {
    if (gate === 'onboard') router.replace('/onboarding');
  }, [gate, router]);

  if (gate !== 'ready') {
    return <div className="grid min-h-dvh place-items-center" role="status" aria-label="Opening FuelUp"><Mark className="h-16 w-16" /></div>;
  }
  return (
    <div className="lg:flex">
      <Sidebar />
      <main className="mx-auto w-full max-w-xl px-5 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] lg:max-w-5xl lg:px-10 lg:pb-16">
        <ViewTransition>{children}</ViewTransition>
      </main>
      <RestBar />
      <BottomNav />
      <LogSheets />
    </div>
  );
}
