// Third fix round: the per-note decision by version vectors (note-vectors.ts), case by case. The
// own counter never reuses a number (R3-2), equal texts agree without a bump (R3-6), a dominating
// side wins whatever the stamps (R3-4), a concurrent pair has one winner on every device, by raw
// stamp, device, then text (R3-3), an edit beats a deletion, and a loser written by the winner's
// device is still kept (R3-7).
import { describe, expect, it } from 'vitest';
import { at, meta, note } from '../../../tests/support/sync-data';
import type { NoteBase } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import {
  compareVectors,
  decideNote,
  decideNotes,
  hashOf,
  localVector,
  type NoteSides,
} from './note-vectors';

const A = 'device-a';
const B = 'device-b';

const row = (body: Note, vv: Readonly<Record<string, number>>): NoteBase => ({
  repoId: body.repoId,
  vv,
  textHash: hashOf(body),
});

describe('compareVectors', () => {
  it('orders vectors, and names concurrent ones', () => {
    expect(compareVectors({ [A]: 1 }, { [A]: 1 })).toBe('equal');
    expect(compareVectors({ [A]: 1 }, { [A]: 1, [B]: 1 })).toBe('before');
    expect(compareVectors({ [A]: 2 }, { [A]: 1 })).toBe('after');
    expect(compareVectors({ [A]: 2 }, { [A]: 1, [B]: 1 })).toBe('concurrent');
  });
});

describe('localVector (R3-1, R3-2)', () => {
  const synced = note(1, 'Synced', meta(1, A));

  it('counts an edit once past the highest counter of this device, here or in the gist', () => {
    const edited = note(1, 'Edited', meta(2, A));
    const sides: NoteSides = { local: edited, row: row(synced, { [A]: 1 }), remoteVv: { [A]: 5 } };

    expect(localVector(sides, A)).toEqual({ [A]: 6 });
  });

  it('counts a note without a row as an edit, and a clean note as none', () => {
    expect(localVector({ local: synced, remoteVv: { [A]: 3, [B]: 1 } }, A)).toEqual({ [A]: 4 });
    expect(localVector({ local: synced, row: row(synced, { [A]: 1 }), remoteVv: {} }, A)).toEqual({
      [A]: 1,
    });
  });
});

describe('decideNote', () => {
  const base = note(1, 'Base', meta(1, A));

  it('takes the dominating side whatever the stamps (R3-4)', () => {
    const remote = note(1, 'B later, stamped earlier', meta(0, B));
    const decided = decideNote(
      { local: base, row: row(base, { [A]: 1 }), remote, remoteVv: { [A]: 1, [B]: 1 } },
      A,
    );

    expect(decided?.note).toBe(remote);
    expect(decided?.lost).toBeNull();
  });

  it('agrees on equal texts without a bump or a copy (R3-6)', () => {
    const local = note(1, 'Same', meta(3, A));
    const remote = note(1, 'Same', meta(2, B));
    const decided = decideNote({ local, remote, remoteVv: { [B]: 1 } }, A);

    expect(decided?.vv).toEqual({ [B]: 1 });
    expect(decided?.lost).toBeNull();
  });

  it('gives a concurrent pair one winner on both devices, by raw stamp (R3-3)', () => {
    const onA = note(1, 'A side', { ...meta(5, A), updatedAt: at(5) });
    const onB = note(1, 'B side', { ...meta(9, B), updatedAt: at(9) });
    const rawA = { updatedAt: '2099-01-01T00:00:00.000Z', deviceId: A };
    const fromA = decideNote(
      {
        local: onA,
        localRaw: rawA,
        row: row(base, { [A]: 1 }),
        remote: onB,
        remoteVv: { [A]: 1, [B]: 1 },
      },
      A,
    );
    const fromB = decideNote(
      {
        local: onB,
        row: row(base, { [A]: 1 }),
        remote: onA,
        remoteRaw: rawA,
        remoteVv: { [A]: 2 },
      },
      B,
    );

    expect(fromA?.note.body).toBe('A side');
    expect(fromB?.note.body).toBe('A side');
    expect(fromA?.lost?.body).toBe('B side');
    expect(fromB?.lost?.body).toBe('B side');
    expect(fromA?.vv).toEqual(fromB?.vv);
  });

  it('keeps an edit over a concurrent deletion, and deletes when the deletion dominates', () => {
    const edited = note(1, 'Edited', meta(5, A));
    const deleted = { ...note(1, '', meta(9, B, true)) };
    const concurrent = decideNote(
      { local: edited, row: row(base, { [A]: 1 }), remote: deleted, remoteVv: { [A]: 1, [B]: 1 } },
      A,
    );
    const dominated = decideNote(
      { local: base, row: row(base, { [A]: 1 }), remote: deleted, remoteVv: { [A]: 1, [B]: 1 } },
      A,
    );

    expect(concurrent?.note.body).toBe('Edited');
    expect(concurrent?.lost).toBeNull();
    expect(dominated?.note.deletedAt).not.toBeNull();
  });

  it('keeps a copy even when the winner came from the loser device (R3-7, L-5)', () => {
    const local = note(1, 'A edit', meta(5, A));
    const remote = note(1, 'A older text from a copied profile', meta(9, A));
    const decided = decideNote(
      { local, row: row(base, { [A]: 1 }), remote, remoteVv: { [A]: 1, [B]: 1 } },
      A,
    );

    expect(decided?.lost?.body).toBe('A edit');
  });
});

describe('decideNotes with a vector it cannot write (round 3 review, LOW c)', () => {
  it('lets the note wait, sends nothing for it, and keeps its row', () => {
    const others = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`d-${String(i)}`, 1]));
    const base = note(1, 'Base', meta(1, B));
    const decided = decideNotes({
      local: [note(1, 'Edited here', meta(5, A))],
      localRaw: [],
      rows: new Map([[1, row(base, others)]]),
      remote: [],
      remoteRaw: new Map(),
      remoteVectors: new Map(),
      deviceId: A,
    });

    expect(decided.waiting).toEqual([]);
    expect(decided.unwritable).toEqual([1]);
    expect(decided.notes).toEqual([]);
    expect(decided.rows).toEqual([]);
  });
});
