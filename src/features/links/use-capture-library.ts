// The library of a capture (T7.17, T7.18): the library repositories (capture-targets.ts
// libraryReposOf) and the folder tree, live from IndexedDB, read directly like the dashboard does
// (same origin). Null until both the repositories and the user data were read once. Perf
// (2026-11-12): `enabled` false reads nothing; the popup on a repository page reads the whole
// library only once its link form unfolds. D63: the views follow the fork tags setting, as the
// dashboard's do.
import { useMemo } from 'react';
import { useLiveRepos } from '@/features/dashboard-ui/use-live-repos';
import { useLiveUserData } from '@/features/dashboard-ui/use-live-user-data';
import { folderInfoOf, type FolderInfo } from '@/features/folders/folder-context';
import { EMPTY_USER_DATA, buildRepoViews, type RepoView } from '@/features/search/repo-view';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { libraryReposOf } from './capture-targets';

export interface CaptureLibrary {
  readonly library: readonly RepoView[] | null;
  readonly folders: FolderInfo;
  readonly failed: boolean;
}

export interface CaptureLibraryOptions {
  /** False reads nothing; true by default. */
  readonly enabled?: boolean;
  /** D63: own forks show their original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

export function useCaptureLibrary(
  db: RepoOrganizerDb,
  options: CaptureLibraryOptions = {},
): CaptureLibrary {
  const { enabled = true, forkTags = false } = options;
  const { repos, failed } = useLiveRepos({ db, enabled });
  const live = useLiveUserData({ db, enabled });
  const read = live.data !== EMPTY_USER_DATA || live.failed;
  const library = useMemo(
    () => (repos === null ? null : libraryReposOf(buildRepoViews(repos, live.data, { forkTags }))),
    [repos, live.data, forkTags],
  );
  const folders = useMemo(() => folderInfoOf(live.data.folderTree), [live.data.folderTree]);
  return { library: read ? library : null, folders, failed: failed || live.failed };
}
