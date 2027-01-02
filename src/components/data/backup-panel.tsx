'use client';
import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { BACKUP_MAX_BYTES, backupFileName, buildBackupSnapshot, getBackupMeta, parseBackupFile, previewBackup, restoreBackup, setBackupMeta, type BackupPreview } from '@/lib/backup/backup';
import { loadAllStores } from '@/lib/session/load-stores';
import { useSessionStore } from '@/lib/session/session-store';
import type { BackupEnvelope } from '@/lib/validation/backup';
import { formatDate } from '@/lib/utils';

/** Save a copy of everything to a file, or put one back. The file never goes through a server. */
export function BackupPanel() {
  const ownerId = useSessionStore((s) => s.ownerId);
  const signedIn = useSessionStore((s) => s.mode === 'user');
  const [found, setFound] = useState<{ envelope: BackupEnvelope; summary: BackupPreview; dropped: number } | null>(null);
  const [busy, setBusy] = useState<'export' | 'read' | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<string | null>(() => getBackupMeta().lastExportAt);
  const file = useRef<HTMLInputElement>(null);

  const save = async () => {
    if (busy || !ownerId) return;
    setBusy('export');
    setError(null);
    try {
      const envelope = await buildBackupSnapshot(ownerId);
      const url = URL.createObjectURL(new Blob([JSON.stringify(envelope)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = backupFileName(envelope.exportedAt);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const at = new Date().toISOString();
      setBackupMeta({ lastExportAt: at });
      setLastExport(at);
      toast('Backup saved to your downloads');
    } catch {
      setError("The backup couldn't be made. Your data is still here; please try again.");
    } finally {
      setBusy(null);
    }
  };

  const read = async (chosen: File | undefined) => {
    if (!chosen || busy) return;
    setBusy('read');
    setError(null);
    try {
      if (chosen.size > BACKUP_MAX_BYTES) return setError('That file is over 10 MB, too large to be a FuelUp backup.');
      const parsed = parseBackupFile(await chosen.text());
      if (!parsed.ok) return setError(parsed.error);
      setFound({ envelope: parsed.envelope, summary: previewBackup(parsed.envelope), dropped: parsed.dropped });
    } catch {
      setError("That file couldn't be read.");
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!found || busy || !ownerId) return;
    setBusy('restore');
    try {
      const { counts } = await restoreBackup(ownerId, found.envelope);
      await loadAllStores(ownerId);
      setBackupMeta({ lastImportAt: new Date().toISOString(), lastImportCounts: counts });
      toast('Backup restored');
    } catch {
      // One transaction: it all went in, or nothing did.
      setError("The backup couldn't be restored. Nothing was changed.");
    } finally {
      setFound(null);
      setBusy(null);
    }
  };

  return (
    <div>
      <p className="text-ink-2">Keep a copy of your log in a file. {lastExport ? `You last saved one ${formatDate(lastExport).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}.` : 'You haven’t saved one yet.'}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn-quiet" disabled={!!busy} onClick={() => void save()}><Download size={18} /> {busy === 'export' ? 'Saving…' : 'Save a backup'}</button>
        <button type="button" className="btn-quiet" disabled={!!busy} onClick={() => file.current?.click()}><Upload size={18} /> {busy === 'read' ? 'Reading…' : 'Restore one'}</button>
      </div>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Choose a FuelUp backup file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
      {error && <p role="alert" className="mt-3 text-[0.9375rem] text-flare">{error}</p>}
      <Sheet open={!!found} onClose={() => { if (busy !== 'restore') setFound(null); }} title="Restore this backup?">
        {found && (
          <div className="grid gap-5">
            <p>Saved {formatDate(found.summary.exportedAt).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}. It holds:</p>
            <ul className="ledger border-y border-line">
              {found.summary.counts.map((c) => <li key={c.label} className="ledger-row min-h-11 py-0"><span className="flex-1">{c.label[0].toUpperCase() + c.label.slice(1)}</span><span className="num text-[1.125rem]">{c.count.toLocaleString()}</span></li>)}
              {found.summary.counts.length === 0 && <li className="py-3 text-ink-2">Nothing. This backup is empty.</li>}
            </ul>
            {found.dropped > 0 && <p className="text-[0.9375rem] text-ink-2">{found.dropped} damaged {found.dropped === 1 ? 'entry' : 'entries'} can’t be read and will be left out.</p>}
            <p className="text-flare">It replaces everything logged on this device{signedIn ? ' and in your account' : ''}. You can’t undo that.</p>
            <div className="grid gap-3">
              <button type="button" className="btn" disabled={!!busy} onClick={() => void restore()}>{busy === 'restore' ? 'Restoring…' : 'Replace my data'}</button>
              <button type="button" className="btn-quiet" disabled={!!busy} onClick={() => setFound(null)}>Cancel</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
