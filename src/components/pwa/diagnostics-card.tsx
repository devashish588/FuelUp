'use client';
import { useEffect, useState } from 'react';
import { APP_VERSION } from '@/config/app';
import { collectLiveDiagnostics, type DeviceDiagnostics } from '@/lib/pwa/diagnostics';
import { useSyncStore } from '@/lib/sync/sync-store';

/** What to quote when something is wrong. */
export function DiagnosticsCard() {
  const pending = useSyncStore((s) => s.pendingCount);
  const [now, setNow] = useState<DeviceDiagnostics>(() => collectLiveDiagnostics());
  useEffect(() => {
    const refresh = () => setNow(collectLiveDiagnostics());
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => { window.removeEventListener('online', refresh); window.removeEventListener('offline', refresh); };
  }, []);
  const rows: [string, string][] = [
    ['Version', APP_VERSION],
    ['Connection', now.online ? 'Online' : 'Offline'],
    ['Works offline', now.serviceWorker === 'controlled' ? 'Yes' : 'After the next reload'],
    ['Storage on this device', now.indexedDb ? 'Working' : 'Blocked by this browser'],
    ['Camera', now.camera ? 'Available' : 'Not available'],
    ...(pending > 0 ? [['Waiting to upload', String(pending)] as [string, string]] : []),
  ];
  return (
    <details className="border-y border-line">
      <summary className="flex min-h-13 items-center font-semibold">About this app</summary>
      <dl className="ledger pb-2">{rows.map(([label, value]) => <div key={label} className="flex min-h-11 items-center justify-between gap-4"><dt className="text-ink-2">{label}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl>
    </details>
  );
}
