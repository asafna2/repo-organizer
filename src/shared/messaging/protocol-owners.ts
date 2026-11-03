// Phase 7 messages of an owner page (FR-19, PRD 3.2, T7.21): the picker's list of the owner's
// repositories, a page of at most 100 rows per message, only for the owner of the sender's page.
// A row carries only what the picker shows, and whether the repository is already starred or
// already saved in the extension.
import { z } from 'zod';
import { REPO_FIELD_CAPS } from '@/shared/db/schema';
import { repoIdSchema } from '@/shared/db/user-schema';
import type { MessageDefinition } from './protocol';

const LOGIN = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/iu;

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

export const ownerMessages = {
  'owner/listRepos': {
    request: z.strictObject({
      login: z.string().max(39).regex(LOGIN),
      page: z.number().int().min(1).max(50),
    }),
    response: z.strictObject({
      ownerType: z.enum(['User', 'Organization']),
      rows: z.array(ownerRepoRowSchema).max(100).readonly(),
      hasNext: z.boolean(),
      /** Items GitHub sent that failed validation, skipped. */
      skipped: z.number().int().min(0).max(100),
    }),
    senders: ['github-content'],
  },
} as const satisfies Readonly<Record<string, MessageDefinition>>;
