// T8.06 (PRD 3.7): the row of the sync's own state. Not built yet.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistState } from '@/shared/db/gist-types';

export const loadGistState: (db: RepoOrganizerDb) => Promise<GistState> = () =>
  Promise.reject(new Error('Not built yet.'));
