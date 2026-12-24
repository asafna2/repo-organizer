// T8.02 (PRD 3.7, 6.2; Gate G7 conservative branch, decision of 2026-11-19): the Gist endpoints of
// the sync. One secret gist holds the payload, split into files by entity (gist-sync/gist-files.ts).
// `GET /gists` finds the extension's gists by description and meta file (oldest first, so two
// devices that each made one agree on the same), `POST /gists` creates one secret, `GET /gists/{id}`
// reads it, `PATCH /gists/{id}` writes and deletes files, `DELETE /gists/{id}` removes it, and
// `GET /gists/{id}/commits` counts its revisions for the restore screen (D62). Every
// answer passes Zod. GitHub cuts a large file's `content` (`truncated: true`). Fix round decision:
// the raw URL is never read (the release CSP allows only the API host, and the writer keeps every
// file well under the limit), so a cut file is a clean failure of the caller (gist-pull.ts).
import { z } from 'zod';
import { err, ok, type Result } from '@/shared/result';
import { GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient, GitHubResponse, GitHubResult } from './http-client';

export const GIST_DESCRIPTION = 'Repo Organizer for GitHub: sync data (secret gist)';
/**
 * A gist answer carries every file's content (up to 1 MB each), and while a write is under way two
 * generations of parts: a larger cap than other calls (gist-files.ts derives the payload cap).
 */
export const GIST_MAX_BODY_BYTES = 40 * 1024 * 1024;
/** `GET /gists` pages of 100 that the search reads at most. */
export const GIST_SEARCH_PAGES = 10;
/** `GET /gists/{id}/commits` pages of 100 that the count reads at most: 500 revisions. */
export const GIST_REVISION_PAGES = 5;

export interface GistFile {
  readonly filename: string;
  readonly size: number;
  readonly truncated: boolean;
  /** null when GitHub sent none (a list answer, or a file too large to inline). */
  readonly content: string | null;
}

export interface Gist {
  readonly id: string;
  readonly htmlUrl: string;
  readonly description: string | null;
  readonly isPublic: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly files: ReadonlyMap<string, GistFile>;
}

/** Files to write: new content, or null to delete the file. */
export type GistFileWrites = Readonly<Record<string, { readonly content: string } | null>>;
export type GistResult = Result<GitHubResponse<Gist>, GitHubApiError>;

/** Gist ids are hex (older ones decimal): letters and digits only, so they stay one path part. */
export const gistIdSchema = z.string().regex(/^[A-Za-z\d]{1,64}$/u);

const gistFileSchema = z.object({
  filename: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  truncated: z.boolean().optional(),
  content: z.string().optional(),
});

type RawGistFile = z.output<typeof gistFileSchema>;

function toGistFile(file: RawGistFile): GistFile {
  return {
    filename: file.filename,
    size: file.size,
    truncated: file.truncated ?? false,
    content: file.content ?? null,
  };
}

const gistSchema = z
  .object({
    id: gistIdSchema,
    html_url: z.string().max(2048),
    description: z.string().max(1000).nullable(),
    public: z.boolean(),
    created_at: z.iso.datetime(),
    updated_at: z.iso.datetime(),
    files: z.record(z.string().max(255), gistFileSchema),
  })
  .transform((raw): Gist => ({
    id: raw.id,
    htmlUrl: raw.html_url,
    description: raw.description,
    isPublic: raw.public,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    files: new Map(Object.values(raw.files).map((file) => [file.filename, toGistFile(file)])),
  }));

const gistListSchema = z.array(gistSchema).max(100);
/** A page of revisions: only how many there are is read. */
const gistCommitsSchema = z.array(z.unknown()).max(100);

function badId<T>(): Promise<Result<T, GitHubApiError>> {
  return Promise.resolve(err(new GitHubValidationError(['id'])));
}

/** Creates a secret gist (`public: false`) with the files. */
export function createGist(
  client: GitHubClient,
  input: { readonly description: string; readonly files: Readonly<Record<string, string>> },
): Promise<GistResult> {
  const files = Object.fromEntries(
    Object.entries(input.files).map(([name, content]) => [name, { content }]),
  );
  const body = { description: input.description, public: false, files };
  return client.getJson('/gists', gistSchema, { method: 'POST', body });
}

export function getGist(client: GitHubClient, id: string): Promise<GistResult> {
  return gistIdSchema.safeParse(id).success ? client.getJson(`/gists/${id}`, gistSchema) : badId();
}

export function updateGist(
  client: GitHubClient,
  id: string,
  files: GistFileWrites,
): Promise<GistResult> {
  return gistIdSchema.safeParse(id).success
    ? client.getJson(`/gists/${id}`, gistSchema, { method: 'PATCH', body: { files } })
    : badId();
}

/** Deletes the gist (204). Its revisions go with it. */
export function deleteGist(client: GitHubClient, id: string): Promise<GitHubResult<number>> {
  return gistIdSchema.safeParse(id).success
    ? client.getStatus(`/gists/${id}`, [204], { method: 'DELETE' })
    : badId();
}

/**
 * How many revisions GitHub keeps of the gist. GitHub pages them by per_page and page, with
 * rel="next" while more remain and never rel="last" on this route (checked on the live API), so
 * the pages of 100 are read until one has no next page, and the count is the total of their
 * items. Past GIST_REVISION_PAGES pages with a next one still to come, the count is unknown: a
 * failure, never a partial count; so is any page that fails or is malformed (each is a list of at
 * most 100, and a next page must be on the API). `history` on the gist itself stops at 30.
 */
export async function countGistRevisions(
  client: GitHubClient,
  id: string,
): Promise<Result<number, GitHubApiError>> {
  if (!gistIdSchema.safeParse(id).success) {
    return badId();
  }
  const pages = client.paginate(`/gists/${id}/commits?per_page=100`, gistCommitsSchema, {
    maxPages: GIST_REVISION_PAGES,
  });
  let total = 0;
  for await (const page of pages) {
    if (!page.success) {
      return page;
    }
    total += page.data.data.length;
    if (page.data.nextUrl === null) {
      return ok(total);
    }
  }
  return err(new GitHubValidationError(['link']));
}

export interface SyncGistListing {
  /** The gists with the description and the file, oldest first. */
  readonly gists: readonly Gist[];
  /**
   * GitHub had no page past the last one read (review round 2 L5): only then does an empty list
   * say for certain that the account holds no such gist.
   */
  readonly complete: boolean;
}

/** The gists of the viewer with `description` and a file `fileName`, and whether all were read. */
export async function listSyncGists(
  client: GitHubClient,
  fileName: string,
  description: string,
): Promise<Result<SyncGistListing, GitHubApiError>> {
  const pages = client.paginate('/gists?per_page=100', gistListSchema, {
    maxPages: GIST_SEARCH_PAGES,
  });
  let found: readonly Gist[] = [];
  let more = false;
  for await (const page of pages) {
    if (!page.success) {
      return page;
    }
    const matches = page.data.data.filter(
      (gist) => gist.description === description && gist.files.has(fileName),
    );
    found = [...found, ...matches];
    more = page.data.nextUrl !== null;
  }
  const gists = found.toSorted(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : 1),
  );
  return ok({ gists, complete: !more });
}

/** Every gist of the viewer with `description` and a file `fileName`, oldest first. */
export async function findSyncGists(
  client: GitHubClient,
  fileName: string,
  description: string,
): Promise<Result<readonly Gist[], GitHubApiError>> {
  const listed = await listSyncGists(client, fileName, description);
  return listed.success ? ok(listed.data.gists) : listed;
}

/** The oldest such gist, or null when there is none. */
export async function findGistByFile(
  client: GitHubClient,
  fileName: string,
  description: string,
): Promise<Result<Gist | null, GitHubApiError>> {
  const all = await findSyncGists(client, fileName, description);
  return all.success ? ok(all.data[0] ?? null) : all;
}
