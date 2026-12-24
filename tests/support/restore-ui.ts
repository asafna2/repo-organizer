import type { BackupProbeView } from '../../src/shared/messaging/protocol-gist';

// The answers of `gist/findBackup` for the restore screen tests (D62).

type FoundBackup = NonNullable<BackupProbeView['backup']>;

/** A backup as the restore canvas shows it (A2-Backup.dc.html): 80 versions, the last saved. */
export const BACKUP: FoundBackup = {
  gistUrl: 'https://gist.github.com/example-user/abc123',
  savedAt: '2026-12-23T13:10:00.000Z',
  counts: { tags: 24, notes: 26, links: 16, savedRepos: 68, folders: 1 },
  revisions: 80,
};

/** The backup with some of its fields changed. */
export function backupWith(overrides: Partial<FoundBackup>): FoundBackup {
  return { ...BACKUP, ...overrides };
}

/** An answer of `gist/findBackup`: a backup this empty device can restore, by default. */
export function probeAnswer(overrides: Partial<BackupProbeView> = {}): BackupProbeView {
  return { backup: BACKUP, syncOn: false, localEmpty: true, ...overrides };
}
