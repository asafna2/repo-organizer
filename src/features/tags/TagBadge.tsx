// A tag as a sticker (D50): ink text on one of the eight fills, its own color or, when it has
// none, a fill picked from its id, so a tag looks the same on every card and after a reload. The
// name sits in a bdi, so a Hebrew tag in an English page (or the reverse) keeps its order. D63: a
// tag an own fork shows from its original is the same sticker with a dashed border, whose title
// and hidden prefix say where it comes from.
import type { ReactElement } from 'react';
import type { Tag } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { TagSticker } from '@/shared/ui/TagSticker';
import { STICKER_TONES, type StickerTone } from '@/shared/ui/theme/tokens';

export type TagLook = Pick<Tag, 'id' | 'name' | 'color'>;

function hashOf(text: string): number {
  return Array.from(text).reduce((hash, char) => (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7);
}

/** The sticker fill of a tag: its color, or one of the eight picked by its id. */
export function tagTone(tag: Pick<Tag, 'id' | 'color'>): StickerTone {
  return tag.color ?? STICKER_TONES[hashOf(tag.id) % STICKER_TONES.length] ?? 'sky';
}

export interface TagBadgeProps {
  readonly tag: TagLook;
}

export function TagBadge({ tag }: TagBadgeProps): ReactElement {
  return (
    <TagSticker tone={tagTone(tag)}>
      <bdi className="truncate">{tag.name}</bdi>
    </TagSticker>
  );
}

export interface InheritedTagBadgeProps {
  readonly tag: TagLook;
  /** The original's `owner/name`. */
  readonly from: string;
}

/** D63: a tag of the original on its own fork: dashed, and it says where it comes from. */
export function InheritedTagBadge({ tag, from }: InheritedTagBadgeProps): ReactElement {
  const { t } = useT();
  return (
    <TagSticker tone={tagTone(tag)} dashed title={t('tags.fromOriginal.title', { parent: from })}>
      <span className="sr-only">{t('tags.fromOriginal.prefix')} </span>
      <bdi className="truncate">{tag.name}</bdi>
    </TagSticker>
  );
}
