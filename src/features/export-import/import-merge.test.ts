import { describe, expect, it } from 'vitest';
import type { Note, Tag } from '@/shared/db/types';
import { compareMeta, mergeByKey } from './import-merge';
import { unifyTags } from './import-tags';

function note(repoId: number, updatedAt: string, deviceId = 'device-a', body = 'text'): Note {
  return { repoId, body, updatedAt, deletedAt: null, deviceId };
}

function tag(id: string, normalized: string, updatedAt = '2026-11-01T10:00:00.000Z'): Tag {
  return {
    id,
    name: normalized,
    normalized,
    color: null,
    updatedAt,
    deletedAt: null,
    deviceId: 'd',
  };
}

const byRepo = (record: Note) => String(record.repoId);

describe('import-merge: last write wins (PRD 3.7)', () => {
  it('orders by update time, then by device id', () => {
    const early = note(1, '2026-11-01T10:00:00.000Z', 'device-b');
    const late = note(1, '2026-11-01T10:00:00.001Z', 'device-a');
    const sameTimeOtherDevice = note(1, '2026-11-01T10:00:00.000Z', 'device-c');

    expect(compareMeta(late, early)).toBeGreaterThan(0);
    expect(compareMeta(early, late)).toBeLessThan(0);
    expect(compareMeta(sameTimeOtherDevice, early)).toBeGreaterThan(0);
    expect(compareMeta(early, { ...early })).toBe(0);
  });

  it('compares instants, not text, when files write time with another precision', () => {
    const withoutMs = note(1, '2026-11-01T10:00:00Z');
    const halfSecondLater = note(1, '2026-11-01T10:00:00.500Z');

    expect(compareMeta(halfSecondLater, withoutMs)).toBeGreaterThan(0);
    expect(compareMeta(note(1, '2026-11-01T10:00:00.000Z'), withoutMs)).toBe(0);
  });

  it('adds new keys, takes newer records and keeps local ones that are newer or the same', () => {
    const local = [note(1, '2026-11-01T10:00:00.000Z'), note(2, '2026-11-02T10:00:00.000Z')];
    const incoming = [
      note(1, '2026-11-03T10:00:00.000Z', 'device-b', 'newer'),
      note(2, '2026-11-01T10:00:00.000Z', 'device-b', 'older'),
      note(3, '2026-11-01T10:00:00.000Z', 'device-b', 'new'),
      local[1] ?? note(9, '2026-11-01T10:00:00.000Z'),
    ];

    const merged = mergeByKey(local, incoming, byRepo);

    expect(merged.writes.map((record) => record.body)).toEqual(['newer', 'new']);
    expect(merged).toMatchObject({ added: 1, updated: 1, unchanged: 1 });
  });

  it('takes the newest of several incoming records with one key', () => {
    const incoming = [
      note(4, '2026-11-02T10:00:00.000Z', 'device-b', 'middle'),
      note(4, '2026-11-03T10:00:00.000Z', 'device-b', 'newest'),
      note(4, '2026-11-01T10:00:00.000Z', 'device-b', 'oldest'),
    ];

    const merged = mergeByKey([], incoming, byRepo);

    expect(merged.writes.map((record) => record.body)).toEqual(['newest']);
    expect(merged).toMatchObject({ added: 1, updated: 0, unchanged: 0 });
  });
});

describe('import-merge: tags are the same tag by name', () => {
  it('moves an incoming tag onto the local tag with its name, whatever its id', () => {
    const local = [tag('local-1', 'research'), tag('local-2', 'tools')];
    const incoming = [tag('other-9', 'research'), tag('local-2', 'tools'), tag('other-7', 'new')];

    const unified = unifyTags(local, incoming);

    expect(unified.tags.map((record) => record.id)).toEqual(['local-1', 'local-2', 'other-7']);
    expect([...unified.idMap]).toEqual([
      ['other-9', 'local-1'],
      ['local-2', 'local-2'],
      ['other-7', 'other-7'],
    ]);
  });

  it('matches a deleted local tag by name too, since the name index includes tombstones', () => {
    const deleted = { ...tag('local-1', 'research'), deletedAt: '2026-11-01T10:00:00.000Z' };

    const unified = unifyTags([deleted], [tag('other-9', 'research')]);

    expect(unified.tags.map((record) => record.id)).toEqual(['local-1']);
  });
});
