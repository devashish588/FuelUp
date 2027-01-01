'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import { useSyncStore } from '@/lib/sync/sync-store';
import { requestManualSync } from '@/lib/sync/sync-triggers';
import { useSessionStore } from '@/lib/session/session-store';
import { cn } from '@/lib/utils';

/** Whether this device and the account agree, in a sentence. */
export function SyncStatusCard() {
  const { status, pendingCount, lastSyncedAt, lastError } = useSyncStore();
  const mode = useSessionStore((s) => s.mode);
  const [busy, setBusy] = useState(false);
  if (mode !== 'user') return null;
  const working = busy || status === 'syncing';
  const waiting = `${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} waiting to upload`;
  const message = working ? 'Backing up…'
    : status === 'offline' ? 'You’re offline. Everything is saved here and uploads when you’re back.'
    : status === 'error' ? lastError ?? 'The backup didn’t go through. FuelUp keeps trying.'
    : status === 'pending' ? waiting
    : lastSyncedAt ? `Everything is backed up. Last checked ${format(new Date(lastSyncedAt), 'h:mm a')}.` : 'Everything is backed up.';
  const sync = async () => {
    setBusy(true);
    try { await requestManualSync(); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-center gap-4 border-y border-line py-3">
      <p role="status" className={cn('flex-1', status === 'error' && !working && 'text-flare')}>{message}</p>
      <button type="button" className="btn-quiet shrink-0" disabled={working} onClick={() => void sync()}><RefreshCw size={17} className={cn(working && 'animate-spin')} /> Back up now</button>
    </div>
  );
}
