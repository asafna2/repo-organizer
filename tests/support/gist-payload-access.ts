import {
  buildPayload,
  META_FILE,
  type Passthrough,
} from '../../src/features/gist-sync/gist-payload';
import { parsePayload } from '../../src/features/gist-sync/gist-payload-read';
import { NO_PRIVACY_FACTS } from '../../src/features/gist-sync/gist-privacy';
import type { SyncData } from '../../src/features/gist-sync/sync-data';
import type { GistServer } from './gist-server';

// Reads and writes the sync data of a mock gist as another device would (Phase 8 tests): the
// files are named after each write, so tests go through the payload code, never through names.

/** The sync data of the gist as its meta file names it. */
export function gistData(server: GistServer, id: string): SyncData {
  const parsed = parsePayload(server.files(id) ?? new Map());
  if (!parsed.success) {
    throw new Error(`The gist is not readable: ${parsed.error.code}`);
  }
  return parsed.data.data;
}

/** Every text of the gist's named files, joined: for `toContain` checks. */
export function gistText(server: GistServer, id: string): string {
  const files = server.files(id) ?? new Map<string, string>();
  return [...files.values()].join('\n');
}

let writes = 0;

/** Writes `change(data)` as another device, with a write id of its own. */
export function writeAsOtherDevice(
  server: GistServer,
  id: string,
  change: (data: SyncData) => SyncData,
  unreadable: Passthrough = {},
): void {
  writes += 1;
  const header = {
    writeId: `other-${String(writes)}`,
    deviceId: 'device-other',
    writtenAt: new Date(Date.parse('2026-11-19T09:00:00.000Z') + writes).toISOString(),
    appVersion: '0.1.0',
  };
  const built = buildPayload(change(gistData(server, id)), header, NO_PRIVACY_FACTS, unreadable);
  if (!built.success) {
    throw new Error(`The other device's payload failed: ${built.error.code}`);
  }
  const old = [...(server.files(id)?.keys() ?? [])].filter((name) => name !== META_FILE);
  server.write(id, {
    ...Object.fromEntries(old.map((name) => [name, null])),
    ...built.data.files,
  });
}
