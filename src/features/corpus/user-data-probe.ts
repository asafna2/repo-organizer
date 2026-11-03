import type { RepoOrganizerDb } from '@/shared/db/db';

export type UserDataProbe = (ids: readonly number[]) => Promise<ReadonlySet<number>>;

export function createUserDataProbe(db: RepoOrganizerDb): UserDataProbe {
  throw new Error(`not implemented: ${typeof db}`);
}

export function createSavedProbe(db: RepoOrganizerDb): UserDataProbe {
  throw new Error(`not implemented: ${typeof db}`);
}
