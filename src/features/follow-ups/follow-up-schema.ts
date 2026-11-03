// The Zod schema of a follow-up record (FR-08, PRD 3.3).
import { z } from 'zod';
import type { FollowUp } from '@/shared/db/types';

/** UTF-16 code units, as an input's `maxLength` counts them. */
export const FOLLOW_UP_REASON_MAX = 280;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const followUpRecordSchema: z.ZodType<FollowUp> = z.custom<FollowUp>(notImplemented);
