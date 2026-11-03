// The library route (T3.09, T3.18, T3.19): the dashboard screen with the live Phase 3 user data.
// The data is read live and indexed once per write (use-live-user-data.ts), so the screen gets
// the same `userData` object until something changes, and rebuilds its views only then; while a
// sync runs it follows the sync's read rhythm (review M2). The services (stores, the vocabulary,
// whether the token may star, the GitHub clients) go to the parts through one context.
import { useMemo, type ReactElement } from 'react';
import { getDb } from '@/shared/db/db';
import { DashboardScreen, liveOptionsOf, type DashboardScreenProps } from './DashboardScreen';
import { LibraryServicesProvider, STORED_GITHUB, type LibraryServices } from './library-services';
import { useLiveUserData } from './use-live-user-data';
import { createUserStores } from './user-stores';

export interface LibraryRouteProps extends Omit<
  DashboardScreenProps,
  'userData' | 'hasUserData' | 'userDataFailed'
> {
  /** Whether the token may star repositories (`auth.profile.canWriteStars`). */
  readonly canWriteStars?: boolean;
}

export function LibraryRoute({ canWriteStars = false, ...props }: LibraryRouteProps): ReactElement {
  const live = useLiveUserData(liveOptionsOf(props.sync));
  const stores = useMemo(() => createUserStores(getDb()), []);
  const services = useMemo<LibraryServices>(
    () => ({ stores, vocabulary: live.tags, canWriteStars, github: STORED_GITHUB }),
    [stores, live.tags, canWriteStars],
  );
  return (
    <LibraryServicesProvider value={services}>
      <DashboardScreen
        {...props}
        userData={live.data}
        hasUserData={live.hasData}
        userDataFailed={live.failed}
      />
    </LibraryServicesProvider>
  );
}
