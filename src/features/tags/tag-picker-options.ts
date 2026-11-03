// The options of the tag picker (T3.09): the live tags that match the typed text and are not on
// the repository yet, those that start with it first, then "create the tag" when no tag has that
// name in any spelling. Pure, so the combobox only renders and handles keys.
import type { Tag } from '@/shared/db/types';
import { cleanTagName, normalizeTagName } from './tag-normalize';

export const MAX_TAG_OPTIONS = 8;

export type TagOption =
  { readonly kind: 'tag'; readonly tag: Tag } | { readonly kind: 'create'; readonly name: string };

function startsFirst(key: string) {
  return (a: Tag, b: Tag): number => {
    const aStarts = a.normalized.startsWith(key) ? 0 : 1;
    const bStarts = b.normalized.startsWith(key) ? 0 : 1;
    return aStarts - bStarts || (a.normalized < b.normalized ? -1 : 1);
  };
}

/** What the picker offers for `text`, given the repository's tags and every live tag. */
export function tagOptions(
  text: string,
  current: readonly Tag[],
  vocabulary: readonly Tag[],
): readonly TagOption[] {
  const key = normalizeTagName(text);
  const onRepo: ReadonlySet<string> = new Set(current.map((tag) => tag.id));
  const free = vocabulary.filter((tag) => !onRepo.has(tag.id));
  const matches = key === '' ? free : free.filter((tag) => tag.normalized.includes(key));
  const tags: readonly TagOption[] = matches
    .toSorted(startsFirst(key))
    .slice(0, MAX_TAG_OPTIONS)
    .map((tag) => ({ kind: 'tag', tag }));
  const named = [...current, ...vocabulary].some((tag) => tag.normalized === key);
  return key === '' || named ? tags : [...tags, { kind: 'create', name: cleanTagName(text) }];
}
