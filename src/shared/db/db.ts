import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME, DB_VERSIONS, type DbVersion } from './schema';
import type { MetaEntry, Repo, SyncState } from './types';

export class RepoOrganizerDb extends Dexie {
  declare readonly repos: EntityTable<Repo, 'id'>;
  declare readonly syncState: EntityTable<SyncState, 'key'>;
  declare readonly meta: EntityTable<MetaEntry, 'key'>;

  constructor(name: string = DB_NAME, versions: readonly DbVersion[] = DB_VERSIONS) {
    super(name);
    throw new Error(`not implemented: ${String(versions.length)}`);
  }
}

export function createDb(name: string = DB_NAME): RepoOrganizerDb {
  return new RepoOrganizerDb(name);
}

export function getDb(): RepoOrganizerDb {
  throw new Error('not implemented');
}
