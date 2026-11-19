// T8.05 (PRD 3.7, R7): when both sides changed the same note since the last sync, the newer
// version wins and the other one's text is kept as a conflict copy: text is never dropped
// quietly. A side that still has the version of the last sync (its base) did not change it, so
// the other side's edit simply wins. With no base (the first sync of a device) two different
// texts are a conflict. A deletion that wins over an edit keeps the edited text too.
import { describe, expect, it } from 'vitest';
import { meta, note } from '../../../tests/support/sync-data';
import type { VersionStamp } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import { mergeSyncData } from './merge';
import { findLostNotes } from './note-conflicts';
import { EMPTY_SYNC_DATA } from './sync-data';

const stampOf = (n: Note): VersionStamp => ({ updatedAt: n.updatedAt, deviceId: n.deviceId });

function lost(local: readonly Note[], remote: readonly Note[], bases: readonly Note[] = []) {
  const merged = mergeSyncData(
    { ...EMPTY_SYNC_DATA, notes: local },
    { ...EMPTY_SYNC_DATA, notes: remote },
  ).data.notes;
  return findLostNotes({
    local,
    remote,
    merged,
    bases: new Map(bases.map((n) => [n.repoId, stampOf(n)])),
  });
}

const BASE = note(1, 'Original', meta(1, 'device-a'));

describe('findLostNotes', () => {
  it('keeps the losing text when both sides edited the note since the last sync', () => {
    const mine = note(1, 'Edited here', meta(3, 'device-a'));
    const theirs = note(1, 'Edited there', meta(4, 'device-b'));

    expect(lost([mine], [theirs], [BASE])).toEqual([
      { repoId: 1, body: 'Edited here', lost: stampOf(mine), won: stampOf(theirs) },
    ]);
    expect(lost([theirs], [mine], [BASE])).toEqual([
      { repoId: 1, body: 'Edited here', lost: stampOf(mine), won: stampOf(theirs) },
    ]);
  });

  it('keeps nothing when only one side changed the note', () => {
    const theirs = note(1, 'Edited there', meta(4, 'device-b'));
    const mine = note(1, 'Edited here', meta(3, 'device-a'));

    expect(lost([BASE], [theirs], [BASE])).toEqual([]);
    expect(lost([mine], [BASE], [BASE])).toEqual([]);
  });

  it('keeps the losing text of two different notes when there is no base yet', () => {
    const mine = note(1, 'Mine', meta(2, 'device-a'));
    const theirs = note(1, 'Theirs', meta(1, 'device-b'));

    expect(lost([mine], [theirs]).map((entry) => entry.body)).toEqual(['Theirs']);
  });

  it('keeps an edited text that a newer deletion beat, and nothing for the same text', () => {
    const edited = note(1, 'Still needed', meta(2, 'device-a'));
    const deleted = note(1, '', meta(3, 'device-b', true));
    const same = note(1, 'Original', meta(5, 'device-b'));

    expect(lost([edited], [deleted], [BASE]).map((entry) => entry.body)).toEqual(['Still needed']);
    expect(lost([BASE], [same])).toEqual([]);
    expect(lost([edited], [])).toEqual([]);
  });
});
