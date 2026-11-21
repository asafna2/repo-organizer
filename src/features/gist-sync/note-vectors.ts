// Note conflicts by per-note version vectors (third fix round; re-review 2 H-1, H-2, N4, L-3, L-5;
// R3-1 to R3-4, R3-6, R3-7). Each note in the gist carries `vv`: how many edits of the note each
// device made. This device keeps, per note, the vector and the hash of the text it last synced
// (`gistNoteBases`). A pure decision per note, before the merge:
// - a local text that no longer matches its row is an edit of this device: its own counter moves
//   to one past the highest it has anywhere (here or in the gist), so a counter is never reused,
//   not after a mid-run edit, a lost row or a hostile gist (R3-2);
// - equal texts (or two tombstones) agree: the pointwise maximum, no copy (R3-6);
// - one vector above the other: that side's version, whatever the stamps (R3-4);
// - equal vectors with different texts, or concurrent vectors: an edit beats a deletion; otherwise
//   the later raw stamp, then the device id, then the text, the same answer on every device
//   (R3-3); the losing text becomes a conflict copy here and the result carries the maximum.
// There is no same-device rule any more (R3-7): the vectors decide.
import type { NoteBase, NoteConflict, VersionStamp, VersionVector } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import { MAX_DEVICES, MAX_VECTOR_COUNT } from './gist-schemas';
import { MAX_CONFLICTS, MAX_CONFLICTS_PER_REPO } from './note-conflicts-store';
import { compareText } from './sync-data';

export interface LostNote {
  readonly repoId: number;
  /** The text that lost. */
  readonly body: string;
  readonly lost: VersionStamp;
  readonly won: VersionStamp;
}

export type VectorOrder = 'equal' | 'before' | 'after' | 'concurrent';

/** How `a` stands to `b`: `before` when `b` holds every edit of `a` and more. */
export function compareVectors(a: VersionVector, b: VersionVector): VectorOrder {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  const less = [...ids].some((id) => (a[id] ?? 0) < (b[id] ?? 0));
  const more = [...ids].some((id) => (a[id] ?? 0) > (b[id] ?? 0));
  return less && more ? 'concurrent' : less ? 'before' : more ? 'after' : 'equal';
}

export function maxVectors(a: VersionVector, b: VersionVector): VersionVector {
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])].toSorted(compareText);
  return Object.fromEntries(ids.map((id) => [id, Math.max(a[id] ?? 0, b[id] ?? 0)]));
}

/** What a note says: its text, or that it is deleted (every tombstone the same). */
export function noteContent(note: Note): string {
  return note.deletedAt === null ? `T${note.body}` : 'D';
}

/** A short hash of a note's content (cyrb53), for the rows of `gistNoteBases`. */
export function contentHash(content: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < content.length; i += 1) {
    const code = content.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export const hashOf = (note: Note): string => contentHash(noteContent(note));

const stampOf = (note: Note): VersionStamp => ({
  updatedAt: note.updatedAt,
  deviceId: note.deviceId,
});

/** One note on both sides, as the decision reads it. */
export interface NoteSides {
  readonly local?: Note | undefined;
  /** The local note's stamp as stored (not clamped). */
  readonly localRaw?: VersionStamp | undefined;
  readonly row?: NoteBase | undefined;
  readonly remote?: Note | undefined;
  /** The gist note's stamp as written (not clamped). */
  readonly remoteRaw?: VersionStamp | undefined;
  readonly remoteVv: VersionVector;
}

export interface NoteDecision {
  /** The note both sides hold after the merge. */
  readonly note: Note;
  readonly vv: VersionVector;
  /** This device's vector after its own edit, before the remote side counted. */
  readonly localVv: VersionVector;
  /** The text that lost, kept as a copy here; null when nothing was lost. */
  readonly lost: LostNote | null;
  /**
   * What goes out and is kept when the note waits (R3-14): the gist's version (none when the gist
   * has no note), and the row to keep (none: the row stays as it is).
   */
  readonly waiting?: {
    readonly note: Note | null;
    readonly vv: VersionVector;
    readonly row: NoteBase | null;
  };
  /** The note waits whatever the copies: its vector cannot be written (round 3 review LOW c). */
  readonly mustWait?: boolean;
}

/** Whether the gist schema can carry the vector (gist-schemas.ts vectorSchema). */
function writable(vv: VersionVector): boolean {
  return (
    Object.keys(vv).length <= MAX_DEVICES &&
    Object.values(vv).every((count) => count <= MAX_VECTOR_COUNT)
  );
}

/**
 * Round 3 review LOW c: a vector this device cannot write (a counter past the maximum, or too
 * many devices, which only a hostile or broken writer makes) leaves that note waiting, alone:
 * the gist's version goes back out, this device keeps its text and its row, and the rest syncs.
 */
function guarded(decision: NoteDecision | null, sides: NoteSides): NoteDecision | null {
  if (decision === null || writable(decision.vv)) {
    return decision;
  }
  return {
    ...decision,
    lost: null,
    mustWait: true,
    waiting: { note: sides.remote ?? null, vv: sides.remoteVv, row: null },
  };
}

/** This device's vector for its note, with its own edit counted (R3-1, R3-2). */
export function localVector(sides: NoteSides, deviceId: string): VersionVector {
  const base = sides.row?.vv ?? {};
  const dirty =
    sides.local !== undefined &&
    (sides.row === undefined || hashOf(sides.local) !== sides.row.textHash);
  if (!dirty) {
    return base;
  }
  const own = Math.max(base[deviceId] ?? 0, sides.remoteVv[deviceId] ?? 0) + 1;
  return { ...base, [deviceId]: own };
}

/** The order of two versions every device agrees on (R3-3): raw stamp, device, then text. */
function laterOf(a: Note, aRaw: VersionStamp, b: Note, bRaw: VersionStamp): 'a' | 'b' {
  const time = Date.parse(aRaw.updatedAt) - Date.parse(bRaw.updatedAt);
  if (time !== 0) {
    return time > 0 ? 'a' : 'b';
  }
  const device = compareText(aRaw.deviceId, bRaw.deviceId);
  if (device !== 0) {
    return device > 0 ? 'a' : 'b';
  }
  return compareText(noteContent(a), noteContent(b)) >= 0 ? 'a' : 'b';
}

function concurrent(local: Note, remote: Note, sides: NoteSides): { winner: Note; loser: Note } {
  if ((local.deletedAt === null) !== (remote.deletedAt === null)) {
    // Round 3 review LOW b: a text this device never synced (no row) yields to a deletion made
    // after it elsewhere; the text stays here as a copy. Otherwise an edit beats a deletion.
    const remoteRaw = sides.remoteRaw ?? stampOf(remote);
    const localRaw = sides.localRaw ?? stampOf(local);
    const laterDeletion =
      sides.row === undefined &&
      remote.deletedAt !== null &&
      Date.parse(remoteRaw.updatedAt) > Date.parse(localRaw.updatedAt);
    return local.deletedAt === null && !laterDeletion
      ? { winner: local, loser: remote }
      : { winner: remote, loser: local };
  }
  const later = laterOf(
    local,
    sides.localRaw ?? stampOf(local),
    remote,
    sides.remoteRaw ?? stampOf(remote),
  );
  return later === 'a' ? { winner: local, loser: remote } : { winner: remote, loser: local };
}

function lostOf(winner: Note, loser: Note): LostNote | null {
  return loser.deletedAt === null && loser.body.trim() !== '' && loser.body !== winner.body
    ? { repoId: loser.repoId, body: loser.body, lost: stampOf(loser), won: stampOf(winner) }
    : null;
}

export type NoteVectors = ReadonlyMap<number, VersionVector>;

export interface NotesInput {
  readonly local: readonly Note[];
  /** The local notes as stored, for their raw stamps. */
  readonly localRaw: readonly Note[];
  readonly rows: ReadonlyMap<number, NoteBase>;
  readonly remote: readonly Note[];
  /** The gist notes' raw stamps, by repository. */
  readonly remoteRaw: ReadonlyMap<number, VersionStamp>;
  readonly remoteVectors: NoteVectors;
  readonly deviceId: string;
  /** The conflict copies this device keeps, for the caps (note-conflicts-store.ts). */
  readonly copies?: readonly NoteConflict[];
}

export interface NotesDecided {
  /** The notes both sides hold after the merge, by key order of the input. */
  readonly notes: readonly Note[];
  /** The vector each note goes out with. */
  readonly vectors: NoteVectors;
  /** The rows to keep for the notes this device stores as decided. */
  readonly rows: readonly NoteBase[];
  readonly lost: readonly LostNote[];
  /** Repositories whose note waits: its new copy would pass a cap (re-review 2 M-2, R3-14). */
  readonly waiting: readonly number[];
  /** Repositories whose note waits: its vector cannot be written (LOW c, follow-up review F-4). */
  readonly unwritable: readonly number[];
}

const sameLost = (kept: NoteConflict, lost: LostNote) =>
  kept.repoId === lost.repoId &&
  kept.lost.deviceId === lost.lost.deviceId &&
  Date.parse(kept.lost.updatedAt) === Date.parse(lost.lost.updatedAt);

interface Fitted {
  readonly decided: readonly (NoteDecision & { readonly waits: boolean })[];
  readonly perRepo: ReadonlyMap<number, number>;
  readonly total: number;
}

/** Marks the decisions whose new copy would pass a cap; a copy is never dropped (N11, M-2). */
function fitCopies(decided: readonly NoteDecision[], copies: readonly NoteConflict[]) {
  const start: Fitted = {
    decided: [],
    perRepo: new Map([...Map.groupBy(copies, (c) => c.repoId)].map(([id, g]) => [id, g.length])),
    total: copies.length,
  };
  return decided.reduce((acc, one): Fitted => {
    const { lost } = one;
    if (one.mustWait === true) {
      return { ...acc, decided: [...acc.decided, { ...one, waits: true }] };
    }
    if (lost === null || copies.some((kept) => sameLost(kept, lost))) {
      return { ...acc, decided: [...acc.decided, { ...one, waits: false }] };
    }
    const repo = (acc.perRepo.get(lost.repoId) ?? 0) + 1;
    if (repo > MAX_CONFLICTS_PER_REPO || acc.total + 1 > MAX_CONFLICTS) {
      return { ...acc, decided: [...acc.decided, { ...one, waits: true }] };
    }
    return {
      decided: [...acc.decided, { ...one, waits: false }],
      perRepo: new Map([...acc.perRepo, [lost.repoId, repo]]),
      total: acc.total + 1,
    };
  }, start).decided;
}

/** Every note decided; see the file comment. */
export function decideNotes(input: NotesInput): NotesDecided {
  const local = new Map(input.local.map((note) => [note.repoId, note]));
  const raw = new Map(input.localRaw.map((note) => [note.repoId, stampOf(note)]));
  const remote = new Map(input.remote.map((note) => [note.repoId, note]));
  const ids = [...new Set([...local.keys(), ...remote.keys()])].toSorted((a, b) => a - b);
  const decided = ids.flatMap((repoId) => {
    const sides: NoteSides = {
      local: local.get(repoId),
      localRaw: raw.get(repoId),
      row: input.rows.get(repoId),
      remote: remote.get(repoId),
      remoteRaw: input.remoteRaw.get(repoId),
      remoteVv: input.remoteVectors.get(repoId) ?? {},
    };
    const one = guarded(decideNote(sides, input.deviceId), sides);
    return one === null ? [] : [one];
  });
  const fitted = fitCopies(decided, input.copies ?? []).map((one) =>
    one.waits && one.waiting !== undefined
      ? {
          repoId: one.note.repoId,
          ...one.waiting,
          lost: null,
          waits: true,
          unwritable: one.mustWait === true,
        }
      : {
          repoId: one.note.repoId,
          note: one.note,
          vv: one.vv,
          row: { repoId: one.note.repoId, vv: one.vv, textHash: hashOf(one.note) },
          lost: one.lost,
          waits: false,
          unwritable: false,
        },
  );
  const sent = fitted.flatMap((one) => (one.note === null ? [] : [{ ...one, note: one.note }]));
  return {
    notes: sent.map((one) => one.note),
    vectors: new Map(sent.map((one) => [one.repoId, one.vv])),
    rows: fitted.flatMap((one) => (one.row === null ? [] : [one.row])),
    lost: fitted.flatMap((one) => (one.lost === null ? [] : [one.lost])),
    waiting: fitted.filter((one) => one.waits && !one.unwritable).map((one) => one.repoId),
    unwritable: fitted.filter((one) => one.unwritable).map((one) => one.repoId),
  };
}

/** The decision for one note; see the file comment. */
export function decideNote(sides: NoteSides, deviceId: string): NoteDecision | null {
  const { local, remote } = sides;
  const localVv = localVector(sides, deviceId);
  if (local === undefined) {
    return remote === undefined
      ? null
      : { note: remote, vv: sides.remoteVv, localVv: sides.remoteVv, lost: null };
  }
  if (remote === undefined) {
    return { note: local, vv: localVv, localVv, lost: null };
  }
  if (noteContent(local) === noteContent(remote)) {
    const base = sides.row?.vv ?? {};
    const note = laterOf(local, stampOf(local), remote, stampOf(remote)) === 'a' ? local : remote;
    return { note, vv: maxVectors(base, sides.remoteVv), localVv: base, lost: null };
  }
  const order = compareVectors(localVv, sides.remoteVv);
  if (order === 'before') {
    return { note: remote, vv: sides.remoteVv, localVv, lost: null };
  }
  if (order === 'after') {
    return { note: local, vv: localVv, localVv, lost: null };
  }
  const { winner, loser } = concurrent(local, remote, sides);
  return {
    note: winner,
    vv: maxVectors(localVv, sides.remoteVv),
    localVv,
    lost: lostOf(winner, loser),
    // R3-14: when the copy does not fit, the note waits: the gist keeps its version, this device
    // keeps its text and only its own edit counted.
    waiting: {
      note: remote,
      vv: sides.remoteVv,
      row: { repoId: local.repoId, vv: localVv, textHash: hashOf(local) },
    },
  };
}
