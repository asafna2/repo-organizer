// Phase 7 messages of an owner page (FR-19, PRD 3.2, T7.21, T7.23): the picker's list of the
// owner's repositories, a page of at most 100 rows per message, for an extension page only (UI
// security review L-5: the injected button only opens the dashboard); a row carries only what the
// picker shows, and whether the repository is already starred or saved in the extension. Then the
// import: a preview (nothing written) or the start of a batch of at most 500 chosen repositories,
// its status, and its undo. Security review M3: a compromised github.com renderer can send any
// content script message, so only extension pages may preview, start, follow or undo an import;
// the picker and the confirmation live in the dashboard route `#/owner-import/<login>`, which the
// injected button opens through `dashboard/open`.
import { z } from 'zod';
import { REPO_FIELD_CAPS } from '@/shared/db/schema';
import {
  USER_DATA_LIMITS,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
} from '@/shared/db/user-schema';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinition } from './protocol';

/** ASCII only, both cases spelled out: with `u`, an `i` flag lets U+017F and U+212A match [a-z]. */
const LOGIN = /^[A-Za-z\d](?:[A-Za-z\d-]{0,37}[A-Za-z\d])?$/u;
const loginSchema = z.string().max(39).regex(LOGIN);
const countSchema = z.number().int().min(0).max(USER_DATA_LIMITS.importItems);
/** Security review M3: never the content script. */
const EXTENSION_PAGES = ['extension-page'] as const;
/** folders/folder-name.ts FOLDER_NAME_MAX; shared code does not import feature code. */
const FOLDER_NAME_MAX = 100;

export const ownerRepoRowSchema = z.strictObject({
  id: repoIdSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(REPO_FIELD_CAPS.description).nullable(),
  isFork: z.boolean(),
  isArchived: z.boolean(),
  /** `starred` or `saved`: already in the library, shown marked and disabled. */
  state: z.enum(['new', 'starred', 'saved']),
});
export type OwnerRepoRow = z.output<typeof ownerRepoRowSchema>;

/** Where a chosen repository goes: the folder named after the owner (D47), a folder, or none. */
export const importTargetSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('owner-folder') }),
  z.strictObject({ kind: z.literal('folder'), folderId: recordIdSchema }),
  z.strictObject({ kind: z.literal('none') }),
]);

export const importChoiceSchema = z.strictObject({
  id: repoIdSchema,
  action: z.enum(['star', 'save']),
  target: importTargetSchema,
});
export type ImportChoiceInput = z.input<typeof importChoiceSchema>;

/** What the preview shows before anything is written (T7.23). */
export const importPreviewSchema = z.strictObject({
  counts: z.strictObject({
    star: countSchema,
    save: countSchema,
    /** Already in the library: nothing is written for them. */
    skipped: countSchema,
    /** Chosen to star, saved instead: the token cannot star (D45). */
    downgraded: countSchema,
  }),
  /** The folders the import creates: the owner's, unless a top-level one has that name. */
  createFolders: z.array(z.string().min(1).max(FOLDER_NAME_MAX)).max(1).readonly(),
  /** The owner's folder when a live top-level one of that name is reused instead (D47). */
  reuseFolder: z.string().min(1).max(FOLDER_NAME_MAX).nullable(),
  canWriteStars: z.boolean(),
  /** When the last star could start within the shared budget (PRD 3.8); null without stars. */
  estimatedDoneAt: isoDateTimeSchema.nullable(),
});
export type ImportPreviewView = z.output<typeof importPreviewSchema>;

const UNDO_BLOCKS = [
  'errors.ownerImport.pending',
  'errors.ownerImport.undone',
  'errors.ownerImport.otherDevice',
] as const satisfies readonly MessageKey[];

/** One import as the progress and undo controls show it. */
export const importStatusSchema = z.strictObject({
  batchId: recordIdSchema,
  ownerLogin: loginSchema,
  createdAt: isoDateTimeSchema,
  /** `waiting`: stars wait for the shared budget or a pause after a rate limit. */
  state: z.enum(['running', 'waiting', 'done', 'undoing', 'undone']),
  counts: z.strictObject({
    starPending: countSchema,
    starDone: countSchema,
    starFailed: countSchema,
    saveDone: countSchema,
    skipped: countSchema,
  }),
  createdFolders: z.number().int().min(0).max(10),
  /** While stars wait or an undo runs: when the next write may start. */
  nextWriteAt: isoDateTimeSchema.nullable(),
  /** While stars wait or an undo runs: when the last write could start. */
  estimatedDoneAt: isoDateTimeSchema.nullable(),
  canUndo: z.boolean(),
  undoBlockedBy: z.enum(UNDO_BLOCKS).nullable(),
  undoneAt: isoDateTimeSchema.nullable(),
});
export type ImportStatusView = z.output<typeof importStatusSchema>;

const uniqueIds = (items: readonly { readonly id: number }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;

export const ownerMessages = {
  'owner/listRepos': {
    request: z.strictObject({
      login: loginSchema,
      page: z.number().int().min(1).max(50),
    }),
    response: z.strictObject({
      ownerType: z.enum(['User', 'Organization']),
      rows: z.array(ownerRepoRowSchema).max(100).readonly(),
      hasNext: z.boolean(),
      /** Items GitHub sent that failed validation, skipped. */
      skipped: z.number().int().min(0).max(100),
      /** T7.23: without Starring write every row is saved only (D45, FR-19). */
      canWriteStars: z.boolean(),
    }),
    // The picker lives in the dashboard (T7.23); security review L-5: no github.com page lists.
    senders: EXTENSION_PAGES,
  },
  /** `preview`: the plan only, nothing written; `start`: the batch, and its stars begin. */
  'owner/import': {
    request: z.strictObject({
      login: loginSchema,
      mode: z.enum(['preview', 'start']),
      items: z
        .array(importChoiceSchema)
        .min(1)
        .max(USER_DATA_LIMITS.importItems)
        .readonly()
        .refine(uniqueIds),
    }),
    response: z.strictObject({
      preview: importPreviewSchema,
      /** The batch after `start`; null after `preview`. */
      status: importStatusSchema.nullable(),
    }),
    senders: EXTENSION_PAGES,
  },
  /** The batch `batchId` of that owner, else the owner's newest; null when there is none. */
  'owner/importStatus': {
    request: z.strictObject({ login: loginSchema, batchId: recordIdSchema.optional() }),
    response: z.strictObject({ status: importStatusSchema.nullable() }),
    senders: EXTENSION_PAGES,
  },
  /** Undoes the whole batch: its stars (through the shared bucket), saves and new folder. */
  'owner/undoImport': {
    request: z.strictObject({ login: loginSchema, batchId: recordIdSchema }),
    response: z.strictObject({ status: importStatusSchema }),
    senders: EXTENSION_PAGES,
  },
} as const satisfies Readonly<Record<string, MessageDefinition>>;
