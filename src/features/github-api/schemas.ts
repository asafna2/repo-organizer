// Zod schemas for the GitHub REST responses the extension reads (PRD 3.3, 6.2). Objects keep only
// the fields 3.3 stores and strip every other key (`permissions`, `*_url`, ...; A30). A missing
// `has_downloads` is fine: API version 2026-03-10 removed it, and nothing here reads it.
import { z } from 'zod';
import { REPO_FIELD_CAPS, githubHtmlUrlSchema } from '@/shared/db/schema';
import type { GitHubRepoFields, IsoDateTime } from '@/shared/db/types';

const isoDateTime = z.iso.datetime();

// The caps of security review L4 are the record schema's, so a valid item is never refused there.
export const restRepoSchema = z.object({
  id: z.number().int().positive(),
  // Gate G6 interim default (spike not run yet): list responses may lack `node_id` and `topics`.
  node_id: z.string().min(1).max(REPO_FIELD_CAPS.nodeId).nullable().default(null),
  full_name: z
    .string()
    .max(REPO_FIELD_CAPS.fullName)
    .regex(/^[^/\s]+\/[^/\s]+$/),
  owner: z.object({ login: z.string().min(1).max(REPO_FIELD_CAPS.login) }),
  html_url: githubHtmlUrlSchema,
  description: z.string().max(REPO_FIELD_CAPS.description).nullable(),
  topics: z
    .array(z.string().max(REPO_FIELD_CAPS.topic))
    .max(REPO_FIELD_CAPS.topics)
    .default(() => []),
  language: z.string().max(REPO_FIELD_CAPS.language).nullable(),
  stargazers_count: z.number().int().nonnegative(),
  fork: z.boolean(),
  archived: z.boolean(),
  private: z.boolean(),
  created_at: isoDateTime,
  pushed_at: isoDateTime.nullable(),
});
export type RestRepo = z.output<typeof restRepoSchema>;

/** An item of `GET /user/starred` with `Accept: application/vnd.github.star+json`. */
export const restStarredItemSchema = z.object({
  starred_at: isoDateTime,
  repo: restRepoSchema,
});

/** `GET /user`: only the login is used (to find the user's own pages, and as the account name). */
export const restUserSchema = z.object({
  login: z.string().min(1).max(100),
  id: z.number().int().positive(),
});

/** The body of a GitHub error response; only `message` is read (to spot secondary limits). */
export const restErrorBodySchema = z.object({ message: z.string() });

/**
 * A list page before item validation: each item is checked on its own (PRD 3.5). Requests ask for
 * 100 per page, so a longer page is refused (security review L4).
 */
export const restListSchema = z.array(z.unknown()).max(100).readonly();

export function toRepoFields(repo: RestRepo): GitHubRepoFields {
  return {
    id: repo.id,
    nodeId: repo.node_id,
    fullName: repo.full_name,
    ownerLogin: repo.owner.login,
    htmlUrl: repo.html_url,
    description: repo.description,
    topics: repo.topics,
    language: repo.language,
    stargazersCount: repo.stargazers_count,
    isFork: repo.fork,
    isArchived: repo.archived,
    isPrivate: repo.private,
    createdAt: repo.created_at,
    pushedAt: repo.pushed_at,
  };
}

export interface StarredRepo {
  readonly starredAt: IsoDateTime;
  readonly repo: GitHubRepoFields;
}

/** A REST repository, mapped to the GitHub fields of a `Repo` record. */
export const repoFieldsSchema = restRepoSchema.transform(toRepoFields);

/** A starred item, mapped to its `starred_at` and the GitHub fields of a `Repo` record. */
export const starredRepoSchema = restStarredItemSchema.transform((item): StarredRepo => ({
  starredAt: item.starred_at,
  repo: toRepoFields(item.repo),
}));

/**
 * Only the id of a list item that failed full validation: the run still saw that repository, so
 * reconcile must not count it as missing (review H1). Its stored fields are left as they are.
 */
export const restRepoIdSchema = z
  .object({ id: restRepoSchema.shape.id })
  .transform((item) => item.id);
export const restStarredIdSchema = z
  .object({ repo: restRepoIdSchema })
  .transform((item) => item.repo);

/** An item that failed validation: where it was and which fields failed, never its values. */
export interface InvalidItem {
  readonly index: number;
  readonly paths: readonly string[];
}

export interface ParsedItems<T> {
  readonly valid: readonly T[];
  readonly invalid: readonly InvalidItem[];
}

/** The field paths of the failed checks, each once. Values are left out: they may be private. */
export function issuePaths(error: z.ZodError): readonly string[] {
  const paths = error.issues.map((issue) =>
    issue.path.length === 0 ? '(root)' : issue.path.map(String).join('.'),
  );
  return [...new Set(paths)];
}

/**
 * Validates each item on its own, so one bad record is skipped (and reported for diagnostics)
 * instead of failing the whole page (PRD 3.5).
 */
export function parseEach<T>(schema: z.ZodType<T>, items: readonly unknown[]): ParsedItems<T> {
  const results = items.map((item, index) => ({ index, result: schema.safeParse(item) }));
  return {
    valid: results.flatMap(({ result }) => (result.success ? [result.data] : [])),
    invalid: results.flatMap(({ index, result }) =>
      result.success ? [] : [{ index, paths: issuePaths(result.error) }],
    ),
  };
}
