// The library route: the dashboard screen with the live Phase 3 user data and its services.
import type { ReactElement } from 'react';
import type { DashboardScreenProps } from './DashboardScreen';

export interface LibraryRouteProps extends Omit<DashboardScreenProps, 'userData'> {
  /** Whether the token may star repositories (`auth.profile.canWriteStars`). */
  readonly canWriteStars?: boolean;
}

export function LibraryRoute(props: LibraryRouteProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
