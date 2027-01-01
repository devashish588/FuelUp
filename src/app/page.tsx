'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Mark } from '@/components/layout/mark';
import { useOnboardingGate } from '@/lib/session/use-onboarding-gate';

export default function Home() {
  const router = useRouter();
  const gate = useOnboardingGate();
  useEffect(() => {
    if (gate !== 'wait') router.replace(gate === 'ready' ? '/dashboard' : '/onboarding');
  }, [gate, router]);
  return <div className="grid min-h-dvh place-items-center" role="status" aria-label="Opening FuelUp"><Mark className="h-16 w-16" /></div>;
}
