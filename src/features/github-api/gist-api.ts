// T8.02 (PRD 3.7, 6.2; Gate G7 conservative branch, decision of 2026-11-19): the Gist endpoints of
// the sync. One secret gist holds the payload, split into files by entity (gist-sync/gist-files.ts).
// `GET /gists` finds the extension's gist by its description and meta file, `POST /gists` creates
// it secret, `GET /gists/{id}` reads it, `PATCH /gists/{id}` writes and deletes files. Every answer
// passes Zod. GitHub cuts a large file's `content` (`truncated: true`); such a file, or one without
// content, is read whole through its `raw_url` and never from the cut text. The raw read goes only
// to an allowed raw host (gist.githubusercontent.com), never carries the token (a secret gist's
// raw URL needs none: secret is not private, R12), sends no cookies, follows no redirect, and its
// body is capped like every other body.
import { z } from 'zod';
import { err, ok, type Result } from '@/shared/result';
import { readCappedText } from './body-reader';
import {
  GitHubHttpError,
  GitHubNetworkError,
  GitHubValidationError,
  type GitHubApiError,
} from './errors';
import { DEFAULT_REQUEST_TIMEOUT_MS, type GitHubClient, type GitHubResponse } from './http-client';

export const GIST_DESCRIPTION = 'Repo Organizer for GitHub: sync data (secret gist)';
/** The raw host of gist files; a build for a mock API base adds the mock's origin. */
export const RAW_GIST_ORIGIN = 'https://gist.githubusercontent.com';
/** A gist answer carries every file's content (up to 1 MB each): a larger cap than other calls. */
export const GIST_MAX_BODY_BYTES = 24 * 1024 * 1024;
/** One raw file: well above the size guard of gist-sync/gist-files.ts. */
export const RAW_MAX_BYTES = 12 * 1024 * 1024;
/** `GET /gists` pages of 100 that the search reads at most. */
export const GIST_SEARCH_PAGES = 10;

export interface GistFile {
  readonly filename: string;
  readonly size: number;
  readonly truncated: boolean;
  /** null when GitHub sent none (a list answer, or a file too large to inline). */
  readonly content: string | null;
  readonly rawUrl: string;
}

export interface Gist {
  readonly id: string;
  readonly htmlUrl: string;
  readonly description: string | null;
  readonly isPublic: boolean;
  readonly updatedAt: string;
  readonly files: ReadonlyMap<string, GistFile>;
}

/** Files to write: new content, or null to delete the file. */
export type GistFileWrites = Readonly<Record<string, { readonly content: string } | null>>;
export type GistResult = Result<GitHubResponse<Gist>, GitHubApiError>;

export interface RawReader {
  readonly read: (url: string) => Promise<Result<string, GitHubApiError>>;
}

export interface RawReaderOptions {
  /** The origins a raw URL may be on. */
  readonly origins: readonly string[];
  readonly fetch?: typeof fetch;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
}

/** Gist ids are hex (older ones decimal): letters and digits only, so they stay one path part. */
export const gistIdSchema = z.string().regex(/^[A-Za-z\d]{1,64}$/u);

const gistFileSchema = z.object({
  filename: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  truncated: z.boolean().optional(),
  content: z.string().optional(),
  raw_url: z.string().max(2048),
});

type RawGistFile = z.output<typeof gistFileSchema>;

function toGistFile(file: RawGistFile): GistFile {
  return {
    filename: file.filename,
    size: file.size,
    truncated: file.truncated ?? false,
    content: file.content ?? null,
    rawUrl: file.raw_url,
  };
}

const gistSchema = z
  .object({
    id: gistIdSchema,
    html_url: z.string().max(2048),
    description: z.string().max(1000).nullable(),
    public: z.boolean(),
    updated_at: z.iso.datetime(),
    files: z.record(z.string().max(255), gistFileSchema),
  })
  .transform((raw): Gist => ({
    id: raw.id,
    htmlUrl: raw.html_url,
    description: raw.description,
    isPublic: raw.public,
    updatedAt: raw.updated_at,
    files: new Map(Object.values(raw.files).map((file) => [file.filename, toGistFile(file)])),
  }));

const gistListSchema = z.array(gistSchema).max(100);

function badId(): Promise<GistResult> {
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

/** The viewer's gist with `description` and a file `fileName`, or null when there is none. */
export async function findGistByFile(
  client: GitHubClient,
  fileName: string,
  description: string,
): Promise<Result<Gist | null, GitHubApiError>> {
  const pages = client.paginate('/gists?per_page=100', gistListSchema, {
    maxPages: GIST_SEARCH_PAGES,
  });
  for await (const page of pages) {
    if (!page.success) {
      return page;
    }
    const found = page.data.data.find(
      (gist) => gist.description === description && gist.files.has(fileName),
    );
    if (found !== undefined) {
      return ok(found);
    }
  }
  return ok(null);
}

function allowedUrl(url: string, origins: readonly string[]): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const parsed = new URL(url);
  return (
    origins.includes(parsed.origin) &&
    parsed.username === '' &&
    parsed.password === '' &&
    (parsed.protocol === 'https:' || parsed.hostname === 'localhost')
  );
}

async function fetchRaw(
  options: RawReaderOptions,
  url: string,
): Promise<Result<Response, GitHubApiError>> {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  try {
    return ok(
      await doFetch(url, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS),
      }),
    );
  } catch {
    return err(new GitHubNetworkError(false));
  }
}

async function readRaw(
  options: RawReaderOptions,
  url: string,
): Promise<Result<string, GitHubApiError>> {
  if (!allowedUrl(url, options.origins)) {
    return err(new GitHubValidationError(['raw_url']));
  }
  const response = await fetchRaw(options, url);
  if (!response.success) {
    return response;
  }
  if (!response.data.ok) {
    return err(new GitHubHttpError(response.data.status));
  }
  const maxBytes = options.maxBytes ?? RAW_MAX_BYTES;
  const text = await readCappedText(response.data, maxBytes).catch(() => null);
  return text === null ? err(new GitHubValidationError(['(body)'])) : ok(text);
}

/** A reader of raw gist files on `origins` only, without the token. */
export function createRawReader(options: RawReaderOptions): RawReader {
  return { read: (url) => readRaw(options, url) };
}

/** The whole text of a file: its content when GitHub sent it whole, else through its raw URL. */
export function readGistFile(
  file: GistFile,
  raw: RawReader,
): Promise<Result<string, GitHubApiError>> {
  return !file.truncated && file.content !== null
    ? Promise.resolve(ok(file.content))
    : raw.read(file.rawUrl);
}
