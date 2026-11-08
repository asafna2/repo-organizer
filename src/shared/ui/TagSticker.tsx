import type { ReactElement, ReactNode } from 'react';
import type { StickerTone } from './theme/tokens';

export interface TagStickerProps {
  readonly tone: StickerTone;
  readonly children: ReactNode;
}

// Full class names, so Tailwind finds every one of them in the source.
const TONE_FILL: Readonly<Record<StickerTone, string>> = {
  rose: 'bg-sticker-rose',
  lilac: 'bg-sticker-lilac',
  mint: 'bg-sticker-mint',
  butter: 'bg-sticker-butter',
  orchid: 'bg-sticker-orchid',
  peach: 'bg-sticker-peach',
  leaf: 'bg-sticker-leaf',
  sky: 'bg-sticker-sky',
};

/** A tag sticker (D50): ink text and a 1.5px ink border on one of eight fills, radius 2px. */
export function TagSticker({ tone, children }: TagStickerProps): ReactElement {
  return (
    <span
      data-tone={tone}
      className={`inline-flex h-6 items-center rounded-sticker border-[1.5px] border-sticker-ink px-2 text-[12.5px] font-medium whitespace-nowrap text-sticker-ink ${TONE_FILL[tone]}`}
    >
      {children}
    </span>
  );
}
