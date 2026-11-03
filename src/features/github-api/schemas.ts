import { z } from 'zod';
import type { GitHubRepoFields, IsoDateTime } from '@/shared/db/types';

export interface RestRepo {
  readonly id: number;
  readonly node_id: string | null;
  readonly full_name: string;
  readonly owner: { readonly login: string };
  readonly html_url: string;
  readonly description: string | null;
  readonly topics: readonly string[];
  readonly language: string | null;
  readonly stargazers_count: number;
  readonly fork: boolean;
  readonly archived: boolean;
  readonly private: boolean;
  readonly created_at: string;
  readonly pushed_at: string | null;
}

export const restRepoSchema: z.ZodType<RestRepo> = z.never();
export const restStarredItemSchema: z.ZodType<{
  readonly starred_at: string;
  readonly repo: RestRepo;
}> = z.never();
export const restUserSchema: z.ZodType<{ readonly login: string; readonly id: number }> = z.never();
export const restErrorBodySchema: z.ZodType<{ readonly message: string }> = z.never();
export const restListSchema: z.ZodType<readonly unknown[]> = z.never();

export interface StarredRepo {
  readonly starredAt: IsoDateTime;
  readonly repo: GitHubRepoFields;
}

export const repoFieldsSchema: z.ZodType<GitHubRepoFields> = z.never();
export const starredRepoSchema: z.ZodType<StarredRepo> = z.never();

export interface InvalidItem {
  readonly index: number;
  readonly paths: readonly string[];
}

export interface ParsedItems<T> {
  readonly valid: readonly T[];
  readonly invalid: readonly InvalidItem[];
}

export function issuePaths(error: z.ZodError): readonly string[] {
  throw new Error(`not implemented: ${error.message}`);
}

export function parseEach<T>(schema: z.ZodType<T>, items: readonly unknown[]): ParsedItems<T> {
  throw new Error(`not implemented: ${String(items.length)} ${typeof schema}`);
}
