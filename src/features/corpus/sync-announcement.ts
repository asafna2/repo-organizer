// Review M4: what the live region of the sync status says. The visible line changes with every
// synced page and every minute ("Synced 4 minutes ago"); the live region speaks only when the
// phase changes: a sync starts or ends, fails, or a start or stop is refused.
import { useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { syncStatusText, type StatusTextInput } from './sync-status-text';

/** The phase the announcement follows; null before anything is known. */
export function phaseKeyOf(input: Pick<StatusTextInput, 'progress' | 'error'>): string | null {
  const { progress, error } = input;
  if (error !== null) {
    return `refused:${error}`;
  }
  if (progress === null) {
    return null;
  }
  return progress.phase === 'error' ? `error:${progress.error ?? ''}` : progress.phase;
}

const STARTED: MessageKey = 'sync.announce.running';
const ENDED: MessageKey = 'sync.announce.ended';

/** The words for a change of phase, or '' to stay quiet (the first state seen on page load). */
export function announcementFor(
  previous: string | null,
  next: string | null,
  input: StatusTextInput,
): string {
  if (next === null) {
    return '';
  }
  if (next === 'running') {
    return input.t(STARTED);
  }
  if (next === 'idle') {
    return previous === 'running' ? input.t(ENDED) : '';
  }
  return syncStatusText(input);
}

interface Announced {
  readonly key: string | null;
  readonly text: string;
}

/** The text of the live region: set when the phase changes, kept while it does not. */
export function useSyncAnnouncement(input: StatusTextInput): string {
  const key = phaseKeyOf(input);
  const [announced, setAnnounced] = useState<Announced>({ key, text: '' });
  if (announced.key !== key) {
    setAnnounced({ key, text: announcementFor(announced.key, key, input) });
  }
  return announced.text;
}
