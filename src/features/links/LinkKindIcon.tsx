// The kind of a link (D38) as a square icon on a sticker fill, and its name. The kind comes from
// the hostname alone (link-kind.ts); nothing is fetched. The icon is decorative: the kind's name
// is always written next to it.
import type { ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { StickerTone } from '@/shared/ui/theme/tokens';
import type { LinkKind } from './link-kind';

const CHAT =
  'M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z M8 10h8 M8 13h5';

interface KindLook {
  readonly label: MessageKey;
  readonly tone: StickerTone;
  readonly path: string;
}

const KINDS: Readonly<Record<LinkKind, KindLook>> = {
  drive: {
    label: 'links.kind.drive',
    tone: 'sky',
    path: 'M6.5 3.5h7.5l4.5 4.5v12.5h-12z M14 3.5V8h4.5 M9 12.5h6 M9 16h6',
  },
  claude: { label: 'links.kind.claude', tone: 'lilac', path: CHAT },
  chatgpt: { label: 'links.kind.chatgpt', tone: 'lilac', path: CHAT },
  gemini: { label: 'links.kind.gemini', tone: 'lilac', path: CHAT },
  perplexity: { label: 'links.kind.perplexity', tone: 'lilac', path: CHAT },
  github: {
    label: 'links.kind.github',
    tone: 'butter',
    path: 'M8.5 7.5 4 12l4.5 4.5 M15.5 7.5 20 12l-4.5 4.5 M13.5 5l-3 14',
  },
  notion: {
    label: 'links.kind.notion',
    tone: 'orchid',
    path: 'M6 3.5h12v17H6z M9 8h6 M9 11.5h6 M9 15h4',
  },
  video: {
    label: 'links.kind.video',
    tone: 'rose',
    path: 'M6.5 5.5h11a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z M10.5 9.3v5.4l4.3-2.7z',
  },
  site: {
    label: 'links.kind.site',
    tone: 'mint',
    path: 'M20.5 12a8.5 8.5 0 1 1-17 0a8.5 8.5 0 1 1 17 0z M3.5 12h17 M12 3.5c2.4 2.5 3.6 5.3 3.6 8.5s-1.2 6-3.6 8.5c-2.4-2.5-3.6-5.3-3.6-8.5s1.2-6 3.6-8.5z',
  },
};

// Full class names, so Tailwind finds every one of them in the source.
const FILL: Readonly<Record<StickerTone, string>> = {
  rose: 'bg-sticker-rose',
  lilac: 'bg-sticker-lilac',
  mint: 'bg-sticker-mint',
  butter: 'bg-sticker-butter',
  orchid: 'bg-sticker-orchid',
  peach: 'bg-sticker-peach',
  leaf: 'bg-sticker-leaf',
  sky: 'bg-sticker-sky',
};

/** The i18n key of a kind's name. */
export function linkKindLabel(kind: LinkKind): MessageKey {
  return KINDS[kind].label;
}

export interface LinkKindIconProps {
  readonly kind: LinkKind;
  /** `small` for the preview under the form. */
  readonly size?: 'small' | 'large';
}

export function LinkKindIcon({ kind, size = 'large' }: LinkKindIconProps): ReactElement {
  const { tone, path } = KINDS[kind];
  const box = size === 'large' ? 'size-[34px]' : 'size-[22px]';
  return (
    <span
      aria-hidden="true"
      data-kind={kind}
      className={`inline-flex flex-none items-center justify-center border-[1.5px] border-sticker-ink text-sticker-ink ${box} ${FILL[tone]}`}
    >
      <svg
        viewBox="0 0 24 24"
        focusable="false"
        strokeWidth={1.9}
        strokeLinecap="square"
        strokeLinejoin="miter"
        className={`fill-none stroke-current ${size === 'large' ? 'size-[18px]' : 'size-[13px]'}`}
      >
        <path d={path} />
      </svg>
    </span>
  );
}
