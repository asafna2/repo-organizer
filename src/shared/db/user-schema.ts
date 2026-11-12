// Zod schemas of the Phase 3 user data records (PRD 3.3) and their limits. The stores validate
// every record with these before they write it (PRD 3.4), and the export, import and Gist sync of
// later tasks reuse them at their boundaries. The link record schema lives in
// features/links/link-schema.ts, next to the URL rules it depends on.
import { z } from 'zod';
import { STICKER_TONES } from '@/shared/ui/theme/tokens';
import { TAG_NAME_LIMIT, isStoredTagName } from './tag-name';
import type { ImportBatch, Note, RepoTag, SavedRepo, SyncMeta, Tag } from './types';

/** Limits of PRD 3.2, 3.3 and 3.10, in UTF-16 code units (what `maxLength` and Zod count). */
export const USER_DATA_LIMITS = {
  tagName: TAG_NAME_LIMIT,
  /** The longest folder name (FR-18): folders/folder-name.ts and the content messages share it. */
  folderName: 100,
  noteBody: 20_000,
  linkUrl: 2048,
  linkTitle: 200,
  linksPerOwner: 50,
  importItems: 500,
} as const;

export const isoDateTimeSchema = z.iso.datetime();

/** Ids made by `crypto.randomUUID()` (D30), or by older devices: short, URL-safe strings. */
export const recordIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[\w-]+$/u);

export const repoIdSchema = z.number().int().positive();

export const syncMetaShape = {
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable(),
  deviceId: z.string().min(1).max(64),
} as const;

export const syncMetaSchema: z.ZodType<SyncMeta> = z.object(syncMetaShape).readonly();

export const tagColorSchema = z.enum(STICKER_TONES);

/**
 * A tag as the tag store writes it (review M6): its name is clean (tag-name.ts) and at most 40
 * characters, and `normalized` is the lower-case name. One rule for the stores, import and Gist
 * sync, so no file can bring two spellings of one name or names that only look alike.
 */
export const tagRecordSchema: z.ZodType<Tag> = z
  .object({
    id: recordIdSchema,
    name: z.string().min(1).max(USER_DATA_LIMITS.tagName),
    // Lower-casing can lengthen a few letters (U+0130 becomes two code units).
    normalized: z
      .string()
      .min(1)
      .max(USER_DATA_LIMITS.tagName * 2),
    color: tagColorSchema.nullable(),
    ...syncMetaShape,
  })
  .refine((tag) => isStoredTagName(tag.name, tag.normalized), {
    message: 'The name is not clean, or normalized is not the lower-case name.',
    path: ['name'],
  })
  .readonly();

export const repoTagRecordSchema: z.ZodType<RepoTag> = z
  .object({
    repoId: repoIdSchema,
    tagId: recordIdSchema,
    origin: z.enum(['manual', 'suggested']),
    ...syncMetaShape,
  })
  .readonly();

export const noteRecordSchema: z.ZodType<Note> = z
  .object({
    repoId: repoIdSchema,
    body: z.string().max(USER_DATA_LIMITS.noteBody),
    ...syncMetaShape,
  })
  .readonly();

/** `owner/name` as GitHub spells it: no slash or space inside either part. */
export const fullNameSchema = z
  .string()
  .max(140)
  .regex(/^[^/\s]+\/[^/\s]+$/u);

export const savedRepoRecordSchema: z.ZodType<SavedRepo> = z
  .object({
    repoId: repoIdSchema,
    nodeId: z.string().min(1).max(100).nullable(),
    fullName: fullNameSchema,
    savedAt: isoDateTimeSchema,
    importBatchId: recordIdSchema.nullable(),
    ...syncMetaShape,
  })
  .readonly();

export const importBatchRecordSchema: z.ZodType<ImportBatch> = z
  .object({
    id: recordIdSchema,
    ownerLogin: z.string().min(1).max(39),
    originDeviceId: z.string().min(1).max(64),
    createdAt: isoDateTimeSchema,
    createdFolderIds: z.array(recordIdSchema).readonly(),
    items: z
      .array(
        z
          .object({
            repoId: repoIdSchema,
            action: z.enum(['star', 'save']),
            folderId: recordIdSchema.nullable(),
            status: z.enum(['pending', 'done', 'failed', 'skipped']),
          })
          .readonly(),
      )
      .max(USER_DATA_LIMITS.importItems)
      .readonly(),
    undoneAt: isoDateTimeSchema.nullable(),
    ...syncMetaShape,
  })
  .readonly();
