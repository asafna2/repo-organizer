// D62, R8: what `gist/findBackup` found, and whether a new device offers it as a restore. Only a
// backup the device can take whole is offered: one exists and holds something (review F4), the
// sync is off, and this device holds no record of its own, so turning the sync on only brings the
// backup in. Anything else (or a look that failed) goes on to the first sync as before, where the
// settings can still turn it on. Review round 2 L5: "holds something" counts every kind the
// restore brings back, taggings and follow-ups too (backup-counts.ts).
import { holdsAnything } from '@/features/gist-sync/backup-counts';
import { sendMessage } from '@/shared/messaging/client';
import type { BackupProbeView } from '@/shared/messaging/protocol-gist';

export type FoundBackupView = NonNullable<BackupProbeView['backup']>;
export type BackupCountsView = FoundBackupView['counts'];

export function offersRestore(
  probe: BackupProbeView,
): probe is BackupProbeView & { readonly backup: FoundBackupView } {
  return (
    probe.backup !== null && holdsAnything(probe.backup.counts) && !probe.syncOn && probe.localEmpty
  );
}

/** The backup this device could restore whole, or null. */
export async function findRestorableBackup(): Promise<FoundBackupView | null> {
  const probe = await sendMessage('gist/findBackup', {});
  return probe.success && offersRestore(probe.data) ? probe.data.backup : null;
}
