// The library route (T3.09, T3.18, T3.19): the dashboard screen with the live Phase 3 user data.
// The data is read live and indexed once per write (use-live-user-data.ts), so the screen gets
// the same `userData` object until something changes, and rebuilds its views only then; while a
// sync runs it follows the sync's read rhythm (review M2), and outside one it is read at most once
// per USER_DATA_READ_INTERVAL_MS (Phase 3 UI review M8: each read rebuilds the 10,000 views). The
// services (stores, the vocabulary, whether the token may star, the GitHub clients) go to the
// parts through one context.
import { useMemo, type ReactElement } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { getDb } from '@/shared/db/db';
import { DashboardScreen } from './DashboardScreen';
import { liveOptionsOf, type DashboardScreenProps } from './use-library-screen';
import { LibraryServicesProvider, STORED_GITHUB, type LibraryServices } from './library-services';
import { USER_DATA_READ_INTERVAL_MS } from './read-rhythm';
import { useLiveUserData } from './use-live-user-data';
import { createUserStores } from './user-stores';

export interface LibraryRouteProps extends Omit<
  DashboardScreenProps,
  'userData' | 'hasUserData' | 'userDataFailed'
> {
  /** Whether the token may star repositories (`auth.profile.canWriteStars`). */
  readonly canWriteStars?: boolean;
  /** D64: draws the screen (the new look's); today's DashboardScreen when left out. */
  readonly renderScreen?: (props: DashboardScreenProps) => ReactElement;
}

function DashboardScreenOf(props: DashboardScreenProps): ReactElement {
  return <DashboardScreen {...props} />;
}

/** The sync's read rhythm while one runs, and at most one read per interval outside one. */
function userDataOptions(sync: SyncStatusState) {
  const options = liveOptionsOf(sync);
  return { ...options, throttleMs: Math.max(options.throttleMs ?? 0, USER_DATA_READ_INTERVAL_MS) };
}

export function LibraryRoute({
  canWriteStars = false,
  renderScreen,
  ...props
}: LibraryRouteProps): ReactElement {
  const live = useLiveUserData(userDataOptions(props.sync));
  const stores = useMemo(() => createUserStores(getDb()), []);
  const services = useMemo<LibraryServices>(
    () => ({ stores, vocabulary: live.tags, canWriteStars, github: STORED_GITHUB }),
    [stores, live.tags, canWriteStars],
  );
  return (
    <LibraryServicesProvider value={services}>
      {(renderScreen ?? DashboardScreenOf)({
        ...props,
        userData: live.data,
        hasUserData: live.hasData,
        userDataFailed: live.failed,
      })}
    </LibraryServicesProvider>
  );
}
