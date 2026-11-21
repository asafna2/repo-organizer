import {
  buildPayload,
  META_FILE,
  type Passthrough,
} from '../../src/features/gist-sync/gist-payload';
import { parsePayload, type ParsedPayload } from '../../src/features/gist-sync/gist-payload-read';
import { NO_PRIVACY_FACTS } from '../../src/features/gist-sync/gist-privacy';
import { noteContent, type NoteVectors } from '../../src/features/gist-sync/note-vectors';
import type { SyncData } from '../../src/features/gist-sync/sync-data';
import type { GistServer } from './gist-server';

// Reads and writes the sync data of a mock gist as another device would (Phase 8 tests): the
// files are named after each write, so tests go through the payload code, never through names.

const OTHER = 'device-other';

function parsed(server: GistServer, id: string): ParsedPayload {
  const result = parsePayload(server.files(id) ?? new Map());
  if (!result.success) {
    throw new Error(`The gist is not readable: ${result.error.code}`);
  }
  return result.data;
}

/** The sync data of the gist as its meta file names it. */
export function gistData(server: GistServer, id: string): SyncData {
  return parsed(server, id).data;
}

/** The version vector of each note in the gist (third fix round). */
export function gistVectors(server: GistServer, id: string): NoteVectors {
  return parsed(server, id).vectors;
}

/** Every text of the gist's named files, joined: for `toContain` checks. */
export function gistText(server: GistServer, id: string): string {
  const files = server.files(id) ?? new Map<string, string>();
  return [...files.values()].join('\n');
}

/** The vectors after an edit of the other device: one more for each note it changed or added. */
function editedVectors(before: ParsedPayload, after: SyncData): NoteVectors {
  const old = new Map(before.data.notes.map((note) => [note.repoId, note]));
  return new Map(
    after.notes.map((note) => {
      const vv = before.vectors.get(note.repoId) ?? {};
      const was = old.get(note.repoId);
      const changed = was === undefined || noteContent(was) !== noteContent(note);
      return [note.repoId, changed ? { ...vv, [OTHER]: (vv[OTHER] ?? 0) + 1 } : vv];
    }),
  );
}

let writes = 0;

/**
 * Writes `change(data)` as another device, with a write id of its own. A note it changes counts
 * as its edit in the note's vector, unless the test gives the vectors itself.
 */
export function writeAsOtherDevice(
  server: GistServer,
  id: string,
  change: (data: SyncData) => SyncData,
  unreadable: Passthrough = {},
  vectors?: NoteVectors,
): void {
  writes += 1;
  const header = {
    writeId: `other-${String(writes)}`,
    deviceId: OTHER,
    writtenAt: new Date(Date.parse('2026-11-19T09:00:00.000Z') + writes).toISOString(),
    appVersion: '0.1.0',
  };
  const before = parsed(server, id);
  const after = change(before.data);
  const built = buildPayload(
    after,
    header,
    NO_PRIVACY_FACTS,
    vectors ?? editedVectors(before, after),
    unreadable,
  );
  if (!built.success) {
    throw new Error(`The other device's payload failed: ${built.error.code}`);
  }
  const old = [...(server.files(id)?.keys() ?? [])].filter((name) => name !== META_FILE);
  server.write(id, {
    ...Object.fromEntries(old.map((name) => [name, null])),
    ...built.data.files,
  });
}
