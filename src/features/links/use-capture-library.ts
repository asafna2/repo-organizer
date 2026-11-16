// The library of a capture (T7.17, T7.18): the library repositories (capture-targets.ts
// libraryReposOf) and the folder tree, live from IndexedDB, read directly like the dashboard does
// (same origin). Null until both the repositories and the user data were read once. Perf
// (2026-11-12): `enabled` false reads nothing; the popup on a repository page reads the whole
// library only once its link form unfolds.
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

export function useCaptureLibrary(db: RepoOrganizerDb, enabled = true): CaptureLibrary {
  const { repos, failed } = useLiveRepos({ db, enabled });
  const live = useLiveUserData({ db, enabled });
  const read = live.data !== EMPTY_USER_DATA || live.failed;
  const library = useMemo(
    () => (repos === null ? null : libraryReposOf(buildRepoViews(repos, live.data))),
    [repos, live.data],
  );
  const folders = useMemo(() => folderInfoOf(live.data.folderTree), [live.data.folderTree]);
  return { library: read ? library : null, folders, failed: failed || live.failed };
}
