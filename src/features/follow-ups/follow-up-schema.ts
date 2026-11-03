// The Zod schema of a follow-up record (FR-08, PRD 3.3). The store validates every record with it
// before it writes (PRD 3.4), and the export and import reuse it at their boundary. Every instant
// is turned into the canonical `toISOString()` form: the `nextFireAt` index compares strings, and
// `...:00Z` sorts after `...:00.500Z`, so a mixed form would let the reminder scan miss an item.
// The fire time must agree with the state: `snoozedUntil ?? dueAt` while open, else null.
import { z } from 'zod';
import type { FollowUp } from '@/shared/db/types';
import { isoDateTimeSchema, repoIdSchema, syncMetaShape } from '@/shared/db/user-schema';
import { nextFireAtOf } from './snooze';

/** UTF-16 code units, as an input's `maxLength` counts them. */
export const FOLLOW_UP_REASON_MAX = 280;

/** An ISO 8601 UTC instant, written back in the canonical `toISOString()` form. */
export const instantSchema = isoDateTimeSchema.transform((value) => new Date(value).toISOString());

export const followUpRecordSchema: z.ZodType<FollowUp> = z
  .object({
    repoId: repoIdSchema,
    dueAt: instantSchema,
    snoozedUntil: instantSchema.nullable(),
    nextFireAt: instantSchema.nullable(),
    reason: z.string().max(FOLLOW_UP_REASON_MAX).nullable(),
    status: z.enum(['open', 'done']),
    lastNotifiedAt: instantSchema.nullable(),
    ...syncMetaShape,
  })
  .refine((record) => record.nextFireAt === nextFireAtOf(record), {
    path: ['nextFireAt'],
    message: 'An open follow-up fires at snoozedUntil ?? dueAt; a done or deleted one never.',
  })
  .readonly();
