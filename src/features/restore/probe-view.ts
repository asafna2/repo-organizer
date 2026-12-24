// D62, R6, review F1: what step 2 shows. The found view only when the restore can take the
// backup whole (offersRestore: a backup that holds something, the sync off, no record on this
// device). Otherwise, in this order: a device that syncs already runs one sync and opens the
// library; one with data of its own is sent to the settings; and a missing or empty backup is
// "no backup". The background's refusals of the restore lead to the same views.
import type { MessageKey } from '@/shared/i18n/en';
import type { BackupProbeView, RestoreRefusalView } from '@/shared/messaging/protocol-gist';
import { offersRestore, type FoundBackupView } from './restore-offer';

export type ProbeState =
  | { readonly kind: 'searching' }
  | { readonly kind: 'found'; readonly backup: FoundBackupView }
  | { readonly kind: 'syncOn' }
  | { readonly kind: 'notEmpty' }
  | { readonly kind: 'none' }
  | { readonly kind: 'failed'; readonly error: MessageKey };

export const SEARCHING: ProbeState = { kind: 'searching' };
const SYNC_ON: ProbeState = { kind: 'syncOn' };
const NOT_EMPTY: ProbeState = { kind: 'notEmpty' };
const NONE: ProbeState = { kind: 'none' };

export function probeView(probe: BackupProbeView): ProbeState {
  const { backup } = probe;
  if (backup !== null && offersRestore(probe)) {
    return { kind: 'found', backup };
  }
  if (probe.syncOn) {
    return SYNC_ON;
  }
  return probe.localEmpty ? NONE : NOT_EMPTY;
}

const REFUSED: Readonly<Record<RestoreRefusalView, ProbeState>> = {
  'sync-on': SYNC_ON,
  'not-empty': NOT_EMPTY,
  'no-gist': NONE,
};

export function refusalView(reason: RestoreRefusalView): ProbeState {
  return REFUSED[reason];
}
