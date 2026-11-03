import type { Result } from '@/shared/result';

export const TAG_NAME_MAX = 40;

export type TagNameIssue = 'empty' | 'too-long';

export interface TagName {
  readonly name: string;
  readonly normalized: string;
}

export function cleanTagName(input: string): string {
  throw new Error(`not implemented: ${input}`);
}

export function normalizeTagName(input: string): string {
  throw new Error(`not implemented: ${input}`);
}

export function parseTagName(input: string): Result<TagName, TagNameIssue> {
  throw new Error(`not implemented: ${input}`);
}
