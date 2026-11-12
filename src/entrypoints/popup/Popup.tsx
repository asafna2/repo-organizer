import type { ReactElement } from 'react';
import { PopupApp } from '@/features/links/PopupApp';
import type { PeekCapturedTab, ReadCapturedTab } from '@/features/links/use-captured-tab';

// The popup entrypoint stays thin: the capture and its parts live in src/features/links (covered by
// the unit tests and the coverage gate), like the dashboard's App.tsx. `readTab` gives the answer
// of the ask main.tsx sent before this part loaded, and `peekTab` that answer at once if it came.
export function Popup(props: {
  readonly readTab: ReadCapturedTab;
  readonly peekTab: PeekCapturedTab;
}): ReactElement {
  return <PopupApp readTab={props.readTab} peekTab={props.peekTab} />;
}
