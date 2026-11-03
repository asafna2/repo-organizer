// D21, T6.08: the undo history at `#/history`; stub until the implementation.
import type { ReactElement } from 'react';

export interface UndoHistoryRouteProps {
  /** `auth.profile.canWriteStars`: the undo of an unstar stars again on GitHub. */
  readonly canWriteStars: boolean;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
}

export function UndoHistoryRoute(props: UndoHistoryRouteProps): ReactElement {
  throw new Error(`not implemented: ${String(props.canWriteStars)}`);
}
