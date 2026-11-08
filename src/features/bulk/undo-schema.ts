// The Zod schemas of an undo entry (D21, PRD 3.3 "UndoEntry"): its header and its item rows
// (review M4). The undo log validates every header and item with them before it writes (PRD 3.4).
// A patch's `before` record uses the record schema of its table, so an undo can only ever write
// back a record that its store would have written.
import { z } from 'zod';
import { folderItemRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import type { UndoAction, UndoEntry, UndoItem } from '@/shared/db/undo-types';
import {
  fullNameSchema,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
  repoTagRecordSchema,
  savedRepoRecordSchema,
  tagRecordSchema,
} from '@/shared/db/user-schema';

const UNDO_ACTIONS = [
  'addTag',
  'removeTag',
  'addFolder',
  'removeFolder',
  'setFollowUp',
  'clearFollowUp',
  'save',
  'unsave',
  'unstar',
  'autoTag',
  'deleteTag',
  'mergeTag',
] as const satisfies readonly UndoAction[];

/** A label shows a tag or folder name: at most 200 characters (the longest name is shorter). */
const LABEL_NAME_MAX = 200;
/** A sync run id, or a reconcile mark on one (`missed:` and the id). */
const RUN_ID_MAX = 120;

const stampSchema = z.object({
  updatedAt: isoDateTimeSchema,
  deviceId: z.string().min(1).max(64),
});

export const repoCorpusStateSchema = z
  .object({
    sources: z.object({ starred: z.boolean(), owned: z.boolean() }).readonly(),
    starredAt: isoDateTimeSchema.nullable(),
    status: z.enum(['active', 'gone']),
    goneAt: isoDateTimeSchema.nullable(),
    starredRunId: z.string().max(RUN_ID_MAX).nullable(),
  })
  .readonly();

const patchSchema = z.discriminatedUnion('table', [
  z.object({
    table: z.literal('tags'),
    key: recordIdSchema,
    before: tagRecordSchema.nullable(),
    after: stampSchema,
  }),
  z.object({
    table: z.literal('repoTags'),
    key: z.tuple([repoIdSchema, recordIdSchema]).readonly(),
    before: repoTagRecordSchema.nullable(),
    after: stampSchema,
  }),
  z.object({
    table: z.literal('folderItems'),
    key: z.tuple([recordIdSchema, repoIdSchema]).readonly(),
    before: folderItemRecordSchema.nullable(),
    after: stampSchema,
  }),
  z.object({
    table: z.literal('followUps'),
    key: repoIdSchema,
    before: followUpRecordSchema.nullable(),
    after: stampSchema,
  }),
  z.object({
    table: z.literal('savedRepos'),
    key: repoIdSchema,
    before: savedRepoRecordSchema.nullable(),
    after: stampSchema,
  }),
  z.object({
    table: z.literal('repos'),
    key: repoIdSchema,
    before: repoCorpusStateSchema,
    after: repoCorpusStateSchema,
  }),
]);

const restarSchema = z.object({ repoId: repoIdSchema, fullName: fullNameSchema }).readonly();

export const undoItemSchema: z.ZodType<UndoItem> = z
  .object({
    entryId: recordIdSchema,
    seq: z.number().int().nonnegative(),
    repoId: repoIdSchema.nullable(),
    patches: z.array(patchSchema).readonly(),
    restar: restarSchema.nullable(),
  })
  .readonly();

export const undoEntrySchema: z.ZodType<UndoEntry> = z
  .object({
    id: recordIdSchema,
    createdAt: isoDateTimeSchema,
    label: z
      .object({
        action: z.enum(UNDO_ACTIONS),
        count: z.number().int().nonnegative(),
        name: z.string().max(LABEL_NAME_MAX).nullable(),
        target: z.string().max(LABEL_NAME_MAX).nullable(),
      })
      .readonly(),
  })
  .readonly();
