import type { z } from 'zod';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { GitHubApiError } from './errors';
import type { LinkRelations } from './link-header';
import type { RateLimitInfo } from './rate-limit';

export const DEFAULT_API_BASE = 'https://api.github.com';
export const GITHUB_API_VERSION = '2026-03-10';
export const GITHUB_JSON = 'application/vnd.github+json';

export interface SecondaryRetryPolicy {
  readonly maxRetries: number;
  readonly maxWaitMs: number;
}

export interface GitHubClientOptions {
  readonly token: string;
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly wait?: (ms: number) => Promise<void>;
  readonly clock?: Clock;
  readonly secondaryRetry?: SecondaryRetryPolicy;
}

export interface RequestOptions {
  readonly accept?: string;
  readonly etag?: string;
  readonly signal?: AbortSignal;
}

export interface PaginateOptions extends RequestOptions {
  readonly maxPages?: number;
}

export interface GitHubResponse<T> {
  readonly data: T;
  readonly status: number;
  readonly etag: string | null;
  readonly links: LinkRelations;
  readonly nextUrl: string | null;
  readonly rateLimit: RateLimitInfo;
  readonly oauthScopes: readonly string[] | null;
}

export type GitHubResult<T> = Result<GitHubResponse<T>, GitHubApiError>;

export interface GitHubClient {
  readonly baseUrl: string;
  readonly getJson: <T>(
    pathOrUrl: string,
    schema: z.ZodType<T>,
    options?: RequestOptions,
  ) => Promise<GitHubResult<T>>;
  readonly getStatus: (
    pathOrUrl: string,
    accepted: readonly number[],
    options?: RequestOptions,
  ) => Promise<GitHubResult<number>>;
  readonly paginate: <T>(
    pathOrUrl: string,
    schema: z.ZodType<T>,
    options?: PaginateOptions,
  ) => AsyncGenerator<GitHubResult<T>, void, undefined>;
}

export function resolveApiBase(raw: unknown): string {
  throw new Error(`not implemented: ${typeof raw}`);
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  throw new Error(`not implemented: ${typeof options}`);
}
