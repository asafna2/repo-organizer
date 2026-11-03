import { z } from 'zod';
import type { Link } from '@/shared/db/types';
import type { Result } from '@/shared/result';

export const LINK_URL_MAX = 2048;
export const LINK_TITLE_MAX = 200;

export type LinkUrlIssue = 'empty' | 'invalid' | 'scheme' | 'credentials' | 'too-long';

export function normalizeLinkUrl(input: string): Result<string, LinkUrlIssue> {
  throw new Error(`not implemented: ${input}`);
}

export function normalizeLinkTitle(
  title: string | undefined,
  url: string,
): Result<string, 'title-too-long'> {
  throw new Error(`not implemented: ${String(title)} ${url}`);
}

export function linkHost(url: string): string {
  throw new Error(`not implemented: ${url}`);
}

export const linkInputSchema = z.object({ url: z.string(), title: z.string() });

export const linkRecordSchema: z.ZodType<Link> = z.never();
