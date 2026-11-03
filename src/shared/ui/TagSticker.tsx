import type { ReactElement, ReactNode } from 'react';
import type { StickerTone } from './theme/tokens';

export interface TagStickerProps {
  readonly tone: StickerTone;
  readonly children: ReactNode;
}

export function TagSticker(props: TagStickerProps): ReactElement {
  throw new Error(`not implemented: ${props.tone}`);
}
