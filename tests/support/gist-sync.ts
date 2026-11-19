import { afterEach } from 'vitest';
import { createRawReader } from '../../src/features/github-api/gist-api';
import type { GistSyncDeps } from '../../src/features/gist-sync/gist-sync';
import { createDb, type RepoOrganizerDb } from '../../src/shared/db/db';
import { createLogger, type Logger } from '../../src/shared/logger';
import { createSyncMetaSource } from '../../src/shared/sync-meta/sync-meta';
import { manualClock, type ManualClock } from '../../src/shared/time/clock';
import { TEST_RAW_ORIGIN } from './gist-server';
import { testClient } from './github-client';
import { T0 } from './sync-data';

// One simulated device of the Gist sync tests (Phase 8): its own database, device id, clock and
// clients on the synthetic hosts of the mock gist server (gist-server.ts).

export interface TestDevice {
  readonly id: string;
  readonly db: RepoOrganizerDb;
  readonly clock: ManualClock;
  readonly deps: GistSyncDeps;
  readonly logger: Logger;
}

let opened: readonly RepoOrganizerDb[] = [];

afterEach(async () => {
  const dbs = opened;
  opened = [];
  await Promise.all(dbs.map((db) => db.delete()));
});

let ids = 0;

/** A device `deviceId` whose clock starts `startMinutes` after T0. */
export function testDevice(deviceId: string, startMinutes = 10): TestDevice {
  const db = createDb(`test-gist-${deviceId}-${crypto.randomUUID()}`);
  opened = [...opened, db];
  const clock = manualClock(T0 + startMinutes * 60_000);
  const logger = createLogger({ dev: false, clock });
  const deps: GistSyncDeps = {
    db,
    client: testClient({ clock }),
    raw: createRawReader({ origins: [TEST_RAW_ORIGIN] }),
    meta: createSyncMetaSource(db, { clock, newId: () => deviceId }),
    clock,
    appVersion: '0.1.0',
    newId: () => {
      ids += 1;
      return `${deviceId}-id-${String(ids)}`;
    },
    logger,
  };
  return { id: deviceId, db, clock, deps, logger };
}
