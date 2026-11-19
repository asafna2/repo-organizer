// Records of the Gist sync tables (Phase 8, version 8; PRD 3.3, 3.4, 3.7). All four are device
// state: never exported and never synced. `noteConflicts` keeps the text of a note that lost a
// merge, for manual merging (T8.05); `gistNoteBases` remembers which version of each note this
// device and the gist agreed on at the last sync, so a merge can tell an edit on both sides from
// an edit on one; `gistBackups` holds the user data as it was before a sync wrote merged data
// (the newest three, apart from the import's backups); `gistState` is the one row of the sync's
// own state.
import type { MessageKey } from '@/shared/i18n/en';
import type { ExportFile, IsoDateTime } from './types';

/** A version of a record, by its stamp. */
export interface VersionStamp {
  readonly updatedAt: IsoDateTime;
  readonly deviceId: string;
}

/** A row of `noteConflicts` (key `id`; indexes `repoId`, `detectedAt`). */
export interface NoteConflict {
  readonly id: string;
  readonly repoId: number;
  /** The text that lost the merge. */
  readonly body: string;
  readonly lost: VersionStamp;
  /** The version that won, as the note had it then. */
  readonly won: VersionStamp;
  readonly detectedAt: IsoDateTime;
}

/** A row of `gistNoteBases` (key `repoId`): the note version both sides had after a sync. */
export interface NoteBase extends VersionStamp {
  readonly repoId: number;
}

/** A row of `gistBackups` (key `id`; index `createdAt`): the user data before a sync wrote. */
export interface GistBackup {
  readonly id: string;
  readonly createdAt: IsoDateTime;
  readonly file: ExportFile;
  /** Taken when the sync was turned on; rolling backups never push it out. */
  readonly pinned?: boolean;
}

export type GistPhase = 'off' | 'idle' | 'running' | 'error';

export interface GistSyncError {
  readonly code: string;
  /** The i18n key the screen shows, never text from GitHub. */
  readonly messageKey: MessageKey;
  readonly at: IsoDateTime;
}

/** The one row of `gistState` (key `key`). */
export interface GistState {
  readonly key: 'gist';
  /** Turned on by the user only, through the live check of the enable button. */
  readonly enabled: boolean;
  readonly phase: GistPhase;
  readonly gistId: string | null;
  readonly htmlUrl: string | null;
  readonly lastSyncedAt: IsoDateTime | null;
  readonly lastAttemptAt: IsoDateTime | null;
  readonly lastError: GistSyncError | null;
  /** `meta.lastStamp` when the last sync ended: a later stamp means local edits to send. */
  readonly syncedStamp: IsoDateTime | null;
  /** The size guard: the last payload passed 80% of the limit. */
  readonly nearLimit: boolean;
  /** Folders the last merges repaired, shown once and then cleared by the screen. */
  readonly repairNotice: { readonly count: number; readonly at: IsoDateTime } | null;
  /** Records of the gist that failed their schema at the last sync, skipped. */
  readonly skippedRecords: number;
  /** Records of the gist whose far-future stamps were set to now at the last sync. */
  readonly clampedRecords: number;
  /** Other sync gists on the account (this device syncs with the oldest). */
  readonly duplicateGists: number;
  /** What the deletion guard stopped (mass-delete.ts); null when nothing waits. */
  readonly massDelete: {
    /** Live local records the run would end or delete, by entity. */
    readonly counts: Readonly<Record<string, number>>;
    /** What a confirmation must name: this pulled write and these counts. */
    readonly token: string;
    readonly at: IsoDateTime;
  } | null;
  /** The token the user confirmed; the next run uses it up, and only that plan may pass. */
  readonly allowMassDeleteToken: string | null;
}
