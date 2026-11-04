import type { ReactElement } from 'react';
import { PopupApp } from '@/features/links/PopupApp';

// The popup entrypoint stays thin: the capture and its parts live in src/features/links (covered by
// the unit tests and the coverage gate), like the dashboard's App.tsx.
export function Popup(): ReactElement {
  return <PopupApp />;
}
