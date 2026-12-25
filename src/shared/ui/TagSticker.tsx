import type { ReactElement, ReactNode } from 'react';
import type { StickerTone } from './theme/tokens';

export interface TagStickerProps {
  readonly tone: StickerTone;
  /** D63: a tag shown from elsewhere (an own fork's original) has a dashed border. */
  readonly dashed?: boolean;
  /** What a pointer shows over it; D63 says where a dashed tag comes from. */
  readonly title?: string;
  readonly children: ReactNode;
}

const STICKER =
  'inline-flex h-6 items-center rounded-sticker border-[1.5px] border-sticker-ink px-2 ' +
  'text-[12.5px] font-medium whitespace-nowrap text-sticker-ink';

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

/**
 * A tag sticker (D50): ink text and a 1.5px ink border on one of eight fills, radius 2px. D63:
 * the border is dashed for a tag an own fork shows from its original.
 */
export function TagSticker({
  tone,
  dashed = false,
  title,
  children,
}: TagStickerProps): ReactElement {
  return (
    <span
      data-tone={tone}
      title={title}
      className={`${STICKER} ${dashed ? 'border-dashed ' : ''}${TONE_FILL[tone]}`}
    >
      {children}
    </span>
  );
}
