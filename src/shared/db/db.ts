// The Dexie database "repo-organizer" (PRD 3.4). Dexie opens it lazily on the first query, so
// creating an instance is cheap. Stores take a `RepoOrganizerDb` parameter so tests can pass a
// database with a unique name; production code uses `getDb()`.
import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME, DB_VERSIONS, type DbVersion } from './schema';
import type { MetaEntry, Repo, SyncState } from './types';

export class RepoOrganizerDb extends Dexie {
  // Dexie creates the table properties itself; `declare` keeps class fields from shadowing them.
  declare readonly repos: EntityTable<Repo, 'id'>;
  declare readonly syncState: EntityTable<SyncState, 'key'>;
  declare readonly meta: EntityTable<MetaEntry, 'key'>;

  constructor(name: string = DB_NAME, versions: readonly DbVersion[] = DB_VERSIONS) {
    super(name);
    versions.forEach(({ version, stores, upgrade }) => {
      const declared = this.version(version).stores(stores);
      if (upgrade !== undefined) {
        declared.upgrade(upgrade);
      }
    });
  }
}

export function createDb(name: string = DB_NAME): RepoOrganizerDb {
  return new RepoOrganizerDb(name);
}

let shared: RepoOrganizerDb | null = null;

/** The one database instance of this extension context. */
export function getDb(): RepoOrganizerDb {
  shared ??= createDb();
  return shared;
}
