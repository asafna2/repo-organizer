// Phase 8 messages of Gist sync (FR-13, PRD 3.2, 3.7; T8.06, T8.07, T8.05): the state the
// settings screen shows, enabling (the live check of the user's button, which must carry the
// acknowledgement of the "a secret gist is not private" warning), disabling, "Sync now", the
// conflict copies of notes with their resolution, the read-only look for the backup of the
// restore screens (D62), and their restore of it (review F1: no acknowledgement, since it only
// adopts an existing gist on a device without data). Extension pages only: a compromised github.com
// renderer must never turn the sync on or read the copies. No message carries the token or the
// gist's content; errors and states carry i18n keys only.
import { z } from 'zod';
import {
  USER_DATA_LIMITS,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
} from '@/shared/db/user-schema';
import { en, type MessageKey } from '@/shared/i18n/en';
import type { MessageDefinition } from './protocol';

const EXTENSION_PAGES = ['extension-page'] as const;
const countSchema = z.number().int().nonnegative();
/** Binds a confirmation to one stopped plan (mass-delete.ts). */
const MASS_DELETE_TOKEN = z.string().min(1).max(1000);
/** The most waiting repositories the state and the status list (round 3 review L3-1). */
export const MAX_WAITING_KEPT = 1000;

export const messageKeySchema = z.custom<MessageKey>(
  (value) => typeof value === 'string' && Object.hasOwn(en, value),
);

const gistErrorSchema = z.strictObject({
  code: z.string().max(64),
  messageKey: messageKeySchema,
  at: isoDateTimeSchema,
});

/** A gist page on github.com, nothing else. */
export const GIST_PAGE = /^https:\/\/gist\.github\.com\/(?:[\w.-]+\/)?[A-Za-z\d]{1,64}$/u;

/** What the settings screen shows of the sync (T8.09 builds the screen). */
export const gistStatusSchema = z.strictObject({
  enabled: z.boolean(),
  phase: z.enum(['off', 'idle', 'running', 'error']),
  /** The gist's page on github.com only (security review L4), to open it; null while off. */
  gistUrl: z.string().max(2048).regex(GIST_PAGE).nullable(),
  lastSyncedAt: isoDateTimeSchema.nullable(),
  lastAttemptAt: isoDateTimeSchema.nullable(),
  lastError: gistErrorSchema.nullable(),
  /** The size guard: the payload passed 80% of what the sync allows. */
  nearLimit: z.boolean(),
  /** Folders the merges repaired since the notice was last dismissed. */
  repairNotice: z
    .strictObject({ count: z.number().int().positive(), at: isoDateTimeSchema })
    .nullable(),
  skippedRecords: countSchema,
  /** Records whose far-future stamps were set to now at the last sync (a skew notice). */
  clampedRecords: countSchema,
  /** Repositories whose note waits: too many conflict copies (notice gist.notice.notesWaiting). */
  waitingNotes: z.array(repoIdSchema).max(MAX_WAITING_KEPT).readonly(),
  /** How many notes wait; the list holds the first 1000 (round 3 review L3-1). */
  waitingNoteCount: countSchema,
  /** Notes that wait because their vector cannot be written (notice gist.notice.notesUnwritable). */
  unwritableNotes: z.array(repoIdSchema).max(MAX_WAITING_KEPT).readonly(),
  /** Other sync gists on the account; this device syncs with the oldest. */
  duplicateGists: countSchema,
  /**
   * What the deletion guard stopped: live local records the run would end or delete, by entity.
   * Confirm with `gist/confirmMassDelete` (sync on) or `gist/enable` (sync off), naming `token`.
   */
  massDelete: z
    .strictObject({
      counts: z.record(z.string().max(32), countSchema),
      token: MASS_DELETE_TOKEN,
      at: isoDateTimeSchema,
    })
    .nullable(),
  /** Conflict copies of notes waiting for the user. */
  conflicts: countSchema,
});
export type GistStatusView = z.output<typeof gistStatusSchema>;

export const gistOutcomeSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('synced'),
    pushed: z.boolean(),
    written: countSchema,
    conflicts: countSchema,
    repairs: countSchema,
    attempts: z.number().int().min(1).max(10),
  }),
  z.strictObject({ status: z.literal('off') }),
  z.strictObject({ status: z.literal('busy') }),
  z.strictObject({ status: z.literal('failed'), error: gistErrorSchema, disabled: z.boolean() }),
]);

/** Why the restore did not run (gist-enable.ts): it never creates a gist. */
export const restoreRefusalSchema = z.enum(['sync-on', 'not-empty', 'no-gist']);

/** D62, review F1: the restore's answer: its first sync's outcome, or why it did not run. */
export const restoreOutcomeSchema = z.discriminatedUnion('status', [
  ...gistOutcomeSchema.options,
  z.strictObject({ status: z.literal('refused'), reason: restoreRefusalSchema }),
]);

const stampSchema = z.strictObject({
  updatedAt: isoDateTimeSchema,
  deviceId: z.string().min(1).max(64),
});

/** The most conflict copies one answer lists. */
export const CONFLICTS_PAGE_LIMIT = 200;

export const noteConflictViewSchema = z.strictObject({
  id: recordIdSchema,
  repoId: repoIdSchema,
  /** The repository's name when this device knows it. */
  fullName: z.string().max(140).nullable(),
  /** The text that lost the merge. */
  body: z.string().max(USER_DATA_LIMITS.noteBody),
  /** The note as it is now; null when there is none. */
  currentBody: z.string().max(USER_DATA_LIMITS.noteBody).nullable(),
  lost: stampSchema,
  won: stampSchema,
  detectedAt: isoDateTimeSchema,
});
export type NoteConflictView = z.output<typeof noteConflictViewSchema>;

export const conflictChoiceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('keep-current') }),
  z.strictObject({ kind: z.literal('use-copy') }),
  z.strictObject({ kind: z.literal('use-text'), body: z.string().max(USER_DATA_LIMITS.noteBody) }),
]);

const withStatus = z.strictObject({ status: gistStatusSchema });

export const syncBackupSummarySchema = z.strictObject({
  id: recordIdSchema,
  createdAt: isoDateTimeSchema,
  /** Taken when the sync was turned on. */
  pinned: z.boolean(),
  /** The data as it was before a restore (third fix round). */
  beforeRestore: z.boolean(),
});

/** D62: what the restore screens show of the backup gist; counts only, never its content. */
export const backupProbeSchema = z.strictObject({
  backup: z
    .strictObject({
      /** The gist's page on github.com only (security review L4); null otherwise. */
      gistUrl: z.string().max(2048).regex(GIST_PAGE).nullable(),
      savedAt: isoDateTimeSchema,
      counts: z.strictObject({
        tags: countSchema,
        notes: countSchema,
        links: countSchema,
        savedRepos: countSchema,
        folders: countSchema,
        /** Review round 2 L5: no tile shows these, but the restore brings them back. */
        repoTags: countSchema,
        followUps: countSchema,
      }),
      /** Revisions GitHub keeps, the current one included; null when it did not say. */
      revisions: z.number().int().positive().nullable(),
    })
    .nullable(),
  /** The sync is on on this device. */
  syncOn: z.boolean(),
  /**
   * This device holds no user-data record at all, tombstones included, or (review round 2 M1),
   * with the sync off, only those a restore of this backup saved before it stopped halfway.
   */
  localEmpty: z.boolean(),
});
export type BackupProbeView = z.output<typeof backupProbeSchema>;
export type RestoreRefusalView = z.output<typeof restoreRefusalSchema>;

export const gistMessages = {
  'gist/status': { request: z.strictObject({}), response: withStatus, senders: EXTENSION_PAGES },
  /** The live check: find or create the secret gist, write, read back. Never automatic. */
  'gist/enable': {
    request: z.strictObject({
      acknowledgedSecretNotPrivate: z.literal(true),
      /** Re-review N9: confirms the deletion a previous enable stopped on (its token). */
      confirmMassDelete: MASS_DELETE_TOKEN.optional(),
    }),
    response: z.strictObject({ outcome: gistOutcomeSchema, status: gistStatusSchema }),
    senders: EXTENSION_PAGES,
  },
  /** Turns the sync off; the gist stays on GitHub. */
  'gist/disable': { request: z.strictObject({}), response: withStatus, senders: EXTENSION_PAGES },
  'gist/syncNow': {
    request: z.strictObject({}),
    response: z.strictObject({ outcome: gistOutcomeSchema, status: gistStatusSchema }),
    senders: EXTENSION_PAGES,
  },
  /** Clears the one-time notice of repaired folders. */
  'gist/dismissNotice': {
    request: z.strictObject({}),
    response: withStatus,
    senders: EXTENSION_PAGES,
  },
  'gist/conflicts': {
    request: z.strictObject({}),
    response: z.strictObject({
      conflicts: z.array(noteConflictViewSchema).max(CONFLICTS_PAGE_LIMIT).readonly(),
      total: countSchema,
    }),
    senders: EXTENSION_PAGES,
  },
  'gist/resolveConflict': {
    request: z.strictObject({ id: recordIdSchema, choice: conflictChoiceSchema }),
    response: z.strictObject({ remaining: countSchema }),
    senders: EXTENSION_PAGES,
  },
  /** Fix round decision 4: lets one run end the records the mass-deletion guard stopped. */
  'gist/confirmMassDelete': {
    request: z.strictObject({ token: MASS_DELETE_TOKEN }),
    response: z.strictObject({ outcome: gistOutcomeSchema, status: gistStatusSchema }),
    senders: EXTENSION_PAGES,
  },
  /** Security review L5: deletes the sync gist on GitHub (its history too) and turns sync off. */
  'gist/deleteGist': {
    request: z.strictObject({ confirmed: z.literal(true) }),
    response: withStatus,
    senders: EXTENSION_PAGES,
  },
  /** The sync backups, newest first, without their files (gist-restore.ts). */
  'gist/listBackups': {
    request: z.strictObject({}),
    response: z.strictObject({ backups: z.array(syncBackupSummarySchema).max(20).readonly() }),
    senders: EXTENSION_PAGES,
  },
  /** Turns the sync off, then puts back the data of one sync backup. */
  'gist/restoreBackup': {
    request: z.strictObject({ id: recordIdSchema, confirmed: z.literal(true) }),
    response: withStatus,
    senders: EXTENSION_PAGES,
  },
  /** D62: finds the backup gist with the stored token and says what it holds; writes nothing. */
  'gist/findBackup': {
    request: z.strictObject({}),
    response: backupProbeSchema,
    senders: EXTENSION_PAGES,
  },
  /**
   * D62, review F1: "Restore everything". Joins the oldest sync gist on a device that does not
   * sync and holds no record, or only those a restore of that gist saved before it stopped halfway
   * (review round 2 M1); refuses otherwise, and never creates a gist.
   */
  'gist/restore': {
    request: z.strictObject({}),
    response: z.strictObject({ outcome: restoreOutcomeSchema, status: gistStatusSchema }),
    senders: EXTENSION_PAGES,
  },
} as const satisfies Readonly<Record<string, MessageDefinition>>;
