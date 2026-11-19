// T8.02 (PRD 3.7, 6.2; Gate G7 conservative branch, D61): the Gist endpoints. Not built yet.
import type { Result } from '@/shared/result';
import type { GitHubApiError } from './errors';
import type { GitHubClient, GitHubResponse } from './http-client';

export const GIST_DESCRIPTION = 'Repo Organizer for GitHub: sync data (secret gist)';

export interface GistFile {
  readonly filename: string;
  readonly size: number;
  readonly truncated: boolean;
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

export type GistFileWrites = Readonly<Record<string, { readonly content: string } | null>>;
export type GistResult = Result<GitHubResponse<Gist>, GitHubApiError>;

export interface RawReader {
  readonly read: (url: string) => Promise<Result<string, GitHubApiError>>;
}

export interface RawReaderOptions {
  readonly origins: readonly string[];
  readonly fetch?: typeof fetch;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
}

const notYet = (): Promise<never> => Promise.reject(new Error('Not built yet.'));

export const createRawReader: (options: RawReaderOptions) => RawReader = () => ({ read: notYet });

export const createGist: (
  client: GitHubClient,
  input: { readonly description: string; readonly files: Readonly<Record<string, string>> },
) => Promise<GistResult> = notYet;

export const getGist: (client: GitHubClient, id: string) => Promise<GistResult> = notYet;

export const updateGist: (
  client: GitHubClient,
  id: string,
  files: GistFileWrites,
) => Promise<GistResult> = notYet;

export const findGistByFile: (
  client: GitHubClient,
  fileName: string,
  description: string,
) => Promise<Result<Gist | null, GitHubApiError>> = notYet;

export const readGistFile: (
  file: GistFile,
  raw: RawReader,
) => Promise<Result<string, GitHubApiError>> = notYet;
