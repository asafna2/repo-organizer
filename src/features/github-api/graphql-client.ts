import type { z } from 'zod';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { GitHubApiError } from './errors';
import type { RateLimitInfo } from './rate-limit';

export interface GraphQLClientOptions {
  readonly token: string;
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly clock?: Clock;
  readonly timeoutMs?: number;
  readonly maxBodyChars?: number;
}

export interface GraphQLErrorItem {
  readonly type: string | null;
  readonly path: readonly (string | number)[] | null;
}

export interface GraphQLResponse<T> {
  readonly data: T;
  readonly errors: readonly GraphQLErrorItem[];
  readonly rateLimit: RateLimitInfo;
}

export type GraphQLVariables = Readonly<Record<string, unknown>>;

export interface GraphQLRequestOptions {
  readonly signal?: AbortSignal;
}

export type GraphQLResult<T> = Result<GraphQLResponse<T>, GitHubApiError>;

export interface GraphQLClient {
  readonly endpoint: string;
  readonly query: <T>(
    document: string,
    variables: GraphQLVariables,
    schema: z.ZodType<T>,
    options?: GraphQLRequestOptions,
  ) => Promise<GraphQLResult<T>>;
}

export function createGraphQLClient(options: GraphQLClientOptions): GraphQLClient {
  throw new Error(`not implemented: ${typeof options}`);
}
