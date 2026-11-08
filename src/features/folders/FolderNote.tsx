// Try-out 2026-11-08, round 2: the note of a folder (red stub).
import type { ReactElement } from 'react';
import type { Clock } from '@/shared/time/clock';

export interface FolderNoteProps {
  readonly folderId: string;
  readonly delayMs?: number;
  readonly clock?: Clock;
}

export function FolderNote(props: FolderNoteProps): ReactElement | null {
  return props.folderId.length < 0 ? <span /> : null;
}
