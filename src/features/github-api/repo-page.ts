// One page of a repository list, validated item by item (PRD 3.5: a bad record is skipped and
// logged for diagnostics instead of failing the page). Shared by the starred and owned lists.
import type { z } from 'zod';
import type { Logger } from '@/shared/logger';
import type { GitHubResponse, RequestOptions } from './http-client';
import type { RateLimitInfo } from './rate-limit';
import { parseEach, type InvalidItem } from './schemas';

export interface RepoPage<T> {
  readonly items: readonly T[];
  /** Items that failed validation, by index and field path, never with their values. */
  readonly invalid: readonly InvalidItem[];
  /** Link `rel="next"`: the checkpoint to resume from, or null on the last page. */
  readonly nextUrl: string | null;
  readonly etag: string | null;
  readonly rateLimit: RateLimitInfo;
}

export interface PageRequestOptions {
  readonly signal?: AbortSignal;
  /** Receives the diagnostics of skipped items; the shared logger by default. */
  readonly logger?: Logger;
}

export function signalOnly(options: PageRequestOptions): RequestOptions {
  return options.signal === undefined ? {} : { signal: options.signal };
}

export function toRepoPage<T>(
  response: GitHubResponse<readonly unknown[]>,
  schema: z.ZodType<T>,
  log: Logger,
  source: string,
): RepoPage<T> {
  const { valid, invalid } = parseEach(schema, response.data);
  if (invalid.length > 0) {
    log.warn('Skipped GitHub items that failed validation.', {
      source,
      count: invalid.length,
      items: invalid,
    });
  }
  return {
    items: valid,
    invalid,
    nextUrl: response.nextUrl,
    etag: response.etag,
    rateLimit: response.rateLimit,
  };
}
