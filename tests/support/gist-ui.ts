import type { GistStatusView, NoteConflictView } from '../../src/shared/messaging/protocol-gist';

// The answers of the Gist sync messages for the screen tests (Phase 8, T8.09).

const OFF: GistStatusView = {
  enabled: false,
  phase: 'off',
  gistUrl: null,
  lastSyncedAt: null,
  lastAttemptAt: null,
  lastError: null,
  nearLimit: false,
  repairNotice: null,
  skippedRecords: 0,
  clampedRecords: 0,
  waitingNotes: [],
  waitingNoteCount: 0,
  unwritableNotes: [],
  duplicateGists: 0,
  massDelete: null,
  conflicts: 0,
};

/** A status of `gist/status`: off by default, changed by `overrides`. */
export function gistStatus(overrides: Partial<GistStatusView> = {}): GistStatusView {
  return { ...OFF, ...overrides };
}

/** A status of a sync that is on and synced at `lastSyncedAt`. */
export function gistOn(overrides: Partial<GistStatusView> = {}): GistStatusView {
  return gistStatus({
    enabled: true,
    phase: 'idle',
    gistUrl: 'https://gist.github.com/example-user/abc123',
    lastSyncedAt: '2026-11-19T11:56:00.000Z',
    ...overrides,
  });
}

export const SYNCED_OUTCOME = {
  status: 'synced',
  pushed: true,
  written: 0,
  conflicts: 0,
  repairs: 0,
  attempts: 1,
} as const;

/** A conflict copy of note `repoId`, as `gist/conflicts` lists it. */
export function conflictView(
  id: string,
  repoId: number,
  body: string,
  currentBody: string | null,
): NoteConflictView {
  const stamp = { updatedAt: '2026-11-19T10:00:00.000Z', deviceId: 'device-b' };
  return {
    id,
    repoId,
    fullName: `example-org/repo-${String(repoId)}`,
    body,
    currentBody,
    lost: stamp,
    won: { ...stamp, deviceId: 'device-a' },
    detectedAt: '2026-11-19T10:05:00.000Z',
  };
}
