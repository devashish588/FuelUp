'use client';
import { RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useSyncStore, type SyncStatus } from '@/lib/sync/sync-store';
import { requestManualSync } from '@/lib/sync/sync-triggers';
import { useSessionStore } from '@/lib/session/session-store';
import { useState } from 'react';

const STATUS_META: Record<SyncStatus, { dot: string; label: string }> = {
  synced: { dot: 'bg-carbs', label: 'Synced' },
  syncing: { dot: 'bg-hi', label: 'Syncing…' },
  offline: { dot: 'bg-carbs', label: 'Offline — saved locally' },
  pending: { dot: 'bg-hi', label: 'changes pending' },
  error: { dot: 'bg-flare', label: 'Sync error — retrying' },
};

/** Small sync health card (Settings → Data). Manual sync included. */
export function SyncStatusCard() {
  const { status, pendingCount, lastSyncedAt, lastError } = useSyncStore();
  const mode = useSessionStore((s) => s.mode);
  const [busy, setBusy] = useState(false);

  if (mode !== 'user') return null;

  const meta = STATUS_META[status];
  const subtitle =
    status === 'pending'
      ? `${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} pending`
      : status === 'synced' && lastSyncedAt
        ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
        : status === 'error' && lastError
          ? lastError
          : meta.label;

  const onSync = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await requestManualSync();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden />
        <div className="flex-1 min-w-0">
          <span className="text-[14px] font-medium text-ink block">
            {status === 'pending' || status === 'synced' ? `Sync · ${status === 'synced' ? 'Synced' : `${pendingCount} pending`}` : `Sync · ${meta.label}`}
          </span>
          <span className="text-[14px] text-ink-2 truncate block">{subtitle}</span>
        </div>
        <button
          onClick={onSync}
          disabled={busy || status === 'syncing'}
          className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-sunk border border-line text-[15px] font-medium text-ink-2 disabled:opacity-50"
          aria-label="Sync now"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          Sync now
        </button>
      </div>
    </Card>
  );
}
