// T3.26: what the user types to save a repository: `owner/name` or a link to it on github.com.
import { z } from 'zod';

export interface RepoName {
  readonly owner: string;
  readonly name: string;
  /** `owner/name`. */
  readonly fullName: string;
}

export const repoNameInputSchema: z.ZodType<RepoName, string> = z
  .string()
  .transform((value, ctx): RepoName => {
    ctx.addIssue({ code: 'custom', message: `not implemented: ${value}` });
    return z.NEVER;
  });
