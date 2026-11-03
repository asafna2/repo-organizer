// T5.07: the follow-up date picker (stub until the implementation).
import type { ReactElement } from 'react';
import type { FollowUp } from '@/shared/db/types';

export interface FollowUpPickerProps {
  readonly repoId: number;
  readonly now: number;
  /** The reason the field starts with: the open follow-up's, if any. */
  readonly reason?: string | null;
  /** After a date was written. */
  readonly onSet?: (followUp: FollowUp) => void;
}

export function FollowUpPicker(props: FollowUpPickerProps): ReactElement {
  throw new Error(`not implemented: ${String(props.repoId)}`);
}
