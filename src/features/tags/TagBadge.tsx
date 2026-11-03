// A tag as a sticker (D50): its own color, or a stable one from its id when it has none.
import type { ReactElement } from 'react';
import type { Tag } from '@/shared/db/types';
import type { StickerTone } from '@/shared/ui/theme/tokens';

export type TagLook = Pick<Tag, 'id' | 'name' | 'color'>;

/** The sticker fill of a tag: its color, or one of the eight picked by its id. */
export function tagTone(tag: Pick<Tag, 'id' | 'color'>): StickerTone {
  throw new Error(`not implemented: ${typeof tag}`);
}

export interface TagBadgeProps {
  readonly tag: TagLook;
}

export function TagBadge({ tag }: TagBadgeProps): ReactElement {
  throw new Error(`not implemented: ${typeof tag}`);
}
