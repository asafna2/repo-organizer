// Zod schemas of the sync payload (PRD 3.7, T8.03): every record passes the schema its store
// writes with, so the payload holds no field outside them (no token, settings or GitHub metadata
// can ride along), and a link passes the one link schema of every boundary (R21: http and https
// only). Repository references and saved repositories have their own schemas: their `fullName`
// may be null, for a private repository. The devices map is capped.
import { z } from 'zod';
import { folderItemRecordSchema, folderRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { linkRecordSchema } from '@/features/links/link-schema';
import {
  fullNameSchema,
  importBatchRecordSchema,
  USER_DATA_LIMITS,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
  repoTagRecordSchema,
  syncMetaShape,
  tagRecordSchema,
} from '@/shared/db/user-schema';
import type { VersionVector } from '@/shared/db/gist-types';
import type { Note, SyncMeta } from '@/shared/db/types';
import type { PayloadPart } from './gist-payload';
import type { DeviceSeen, GistRepoRef, GistSavedRepo } from './sync-data';

export const gistRepoRefSchema: z.ZodType<GistRepoRef> = z
  .object({
    id: repoIdSchema,
    nodeId: z.string().min(1).max(100).nullable(),
    fullName: fullNameSchema.nullable(),
  })
  .readonly();

export const gistSavedRepoSchema: z.ZodType<GistSavedRepo> = z
  .object({
    repoId: repoIdSchema,
    nodeId: z.string().min(1).max(100).nullable(),
    fullName: fullNameSchema.nullable(),
    savedAt: isoDateTimeSchema,
    importBatchId: recordIdSchema.nullable(),
    ...syncMetaShape,
  })
  .readonly();

/** The most devices the map keeps; more than any one user syncs. */
export const MAX_DEVICES = 100;

export const deviceSeenSchema = z.object({ lastSyncedAt: isoDateTimeSchema }).readonly();

/**
 * The devices map as read: at most ten times MAX_DEVICES entries (more is not a sync gist); the
 * reader and the writer keep the newest MAX_DEVICES (gist-payload.ts `cappedDevices`).
 */
export const devicesSchema: z.ZodType<Readonly<Record<string, DeviceSeen>>> = z
  .record(z.string().min(1).max(64), deviceSeenSchema)
  .refine((devices) => Object.keys(devices).length <= MAX_DEVICES * 10)
  .readonly();

/** The highest counter a version vector holds. */
export const MAX_VECTOR_COUNT = 2 ** 31 - 1;

/** A note's version vector (third fix round, R3-5): one counter per device, capped. */
export const vectorSchema: z.ZodType<VersionVector> = z
  .record(z.string().min(1).max(64), z.number().int().min(0).max(MAX_VECTOR_COUNT))
  .refine((vv) => Object.keys(vv).length <= MAX_DEVICES)
  .readonly();

/** A note as the gist carries it: the stored note and its vector. */
export interface GistNote extends Note {
  readonly vv: VersionVector;
}

export const gistNoteSchema: z.ZodType<GistNote> = z
  .object({
    repoId: repoIdSchema,
    body: z.string().max(USER_DATA_LIMITS.noteBody),
    ...syncMetaShape,
    vv: vectorSchema.default({}),
  })
  .readonly();

/**
 * A link a device knows to point at a private repository, as the gist carries it in the link's
 * place (third fix round, R3-8 to R3-10): an explicit flag, the device that filters it, and the
 * stamp of the version it masks. No address, title, owner or name; never stored as a link.
 */
export interface LinkMarker extends SyncMeta {
  readonly id: string;
  readonly privateMarker: true;
  readonly markedBy: string;
}

export const linkMarkerSchema: z.ZodType<LinkMarker> = z
  .strictObject({
    id: recordIdSchema,
    privateMarker: z.literal(true),
    markedBy: z.string().min(1).max(64),
    ...syncMetaShape,
  })
  .readonly();

/** The schema of each part as the gist carries it; notes add their vector (R3-5). */
export const PART_SCHEMAS: Readonly<Record<PayloadPart, z.ZodType>> = {
  repoRefs: gistRepoRefSchema,
  tags: tagRecordSchema,
  repoTags: repoTagRecordSchema,
  notes: gistNoteSchema,
  followUps: followUpRecordSchema,
  folders: folderRecordSchema,
  folderItems: folderItemRecordSchema,
  links: z.union([linkMarkerSchema, linkRecordSchema]),
  savedRepos: gistSavedRepoSchema,
  importBatches: importBatchRecordSchema,
};
