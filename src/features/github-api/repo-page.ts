import type { Logger } from '@/shared/logger';
import type { RateLimitInfo } from './rate-limit';
import type { InvalidItem } from './schemas';

export interface RepoPage<T> {
  readonly items: readonly T[];
  readonly invalid: readonly InvalidItem[];
  readonly nextUrl: string | null;
  readonly etag: string | null;
  readonly rateLimit: RateLimitInfo;
}

export interface PageRequestOptions {
  readonly signal?: AbortSignal;
  readonly logger?: Logger;
}
