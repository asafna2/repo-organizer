// D64 (review B): the library's screen in either look, from one state (use-library-screen.ts):
// the new look's library, or today's screen, in the original look and for the triage queue and
// the follow-up list in the new look. The state outlives a change of drawing, so a trip to the
// triage queue and back, or a switch of the look, reads nothing again and starts no sync, and
// the details and the selection stay as they were.
import type { ReactElement } from 'react';
import { DashboardScreenBody } from '@/features/dashboard-ui/DashboardScreen';
import {
  useLibraryScreen,
  type DashboardScreenProps,
} from '@/features/dashboard-ui/use-library-screen';
import type { LookMenuProps } from './LookMenu';
import { NewLibraryScreen } from './NewLibraryScreen';

export interface LookScreenProps extends DashboardScreenProps {
  /** The new look's menu when the route is drawn in the new look; null draws today's screen. */
  readonly menu: LookMenuProps | null;
}

export function LookScreen({ menu, ...props }: LookScreenProps): ReactElement {
  const screen = useLibraryScreen(props);
  return menu === null ? (
    <DashboardScreenBody props={props} screen={screen} />
  ) : (
    <NewLibraryScreen {...props} menu={menu} screen={screen} />
  );
}
