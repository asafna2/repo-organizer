// T8.13 (FR-17, PRD 3.7, R21): links are records with their own tombstones. Parallel adds of
// different links to one repository on two devices both stay; a title edit against a removal is
// decided by last write wins; the same URL at the same owner from two devices keeps the smallest
// id and ends the other; both devices get the same order; and a merge never ends links because
// of the 50-link cap (only a local add is blocked past it).
import { describe, expect, it } from 'vitest';
import { data, folder, link, meta } from '../../../tests/support/sync-data';
import { mergeSyncData } from './merge';

describe('links in the merge', () => {
  it('keeps parallel adds of different links to one repository from both devices', () => {
    const a = data({ links: [link('l-a', { repoId: 1 }, 'https://docs.example.com/', meta(1))] });
    const b = data({
      links: [link('l-b', { repoId: 1 }, 'https://chat.example.com/', meta(1, 'device-b'))],
    });

    const merged = mergeSyncData(a, b).data;

    expect(merged.links.map((l) => [l.id, l.deletedAt])).toEqual([
      ['l-a', null],
      ['l-b', null],
    ]);
  });

  it('decides a title edit against a removal by last write wins', () => {
    const edited = link('l1', { repoId: 1 }, 'https://example.com/', meta(2), { title: 'New' });
    const removed = link('l1', { repoId: 1 }, 'https://example.com/', meta(3, 'device-b', true));
    const later = link('l1', { repoId: 1 }, 'https://example.com/', meta(4), { title: 'Later' });

    expect(mergeSyncData(data({ links: [edited] }), data({ links: [removed] })).data.links).toEqual(
      [removed],
    );
    expect(mergeSyncData(data({ links: [later] }), data({ links: [removed] })).data.links).toEqual([
      later,
    ]);
  });

  it('keeps the smallest id of one URL at one owner and ends the other', () => {
    const a = data({ links: [link('l-b', { repoId: 1 }, 'https://example.com/x', meta(1))] });
    const b = data({
      links: [link('l-a', { repoId: 1 }, 'https://example.com/x', meta(2, 'device-b'))],
    });

    const result = mergeSyncData(a, b);

    expect(result.data.links.map((l) => [l.id, l.deletedAt !== null])).toEqual([
      ['l-a', false],
      ['l-b', true],
    ]);
    expect(result.derived.links).toEqual(['l-b']);
  });

  it('keeps the same URL at two different owners', () => {
    const a = data({ links: [link('l1', { repoId: 1 }, 'https://example.com/x', meta(1))] });
    const b = data({
      folders: [folder('f1', 'Work')],
      links: [link('l2', { folderId: 'f1' }, 'https://example.com/x', meta(1))],
    });

    expect(mergeSyncData(a, b).data.links.map((l) => l.deletedAt)).toEqual([null, null]);
  });

  it('ends a live folder link whose folder is deleted, and leaves one whose folder is missing', () => {
    const a = data({
      folders: [folder('f1', 'Work', null, meta(3, 'device-a', true))],
      links: [
        link('l1', { folderId: 'f1' }, 'https://example.com/x', meta(4)),
        link('l2', { folderId: 'nowhere' }, 'https://example.com/y', meta(1)),
      ],
    });

    const result = mergeSyncData(a, data({}));

    expect(result.data.links.map((l) => l.deletedAt !== null)).toEqual([true, false]);
    expect(result.derived.links).toEqual(['l1']);
  });

  it('gives both devices the same links in the same order', () => {
    const a = data({
      links: [
        link('l3', { repoId: 1 }, 'https://c.example.com/', meta(1), { position: 2048 }),
        link('l1', { repoId: 1 }, 'https://a.example.com/', meta(1), { position: 1024 }),
      ],
    });
    const b = data({
      links: [link('l2', { repoId: 1 }, 'https://b.example.com/', meta(2), { position: 1024 })],
    });

    expect(mergeSyncData(a, b).data.links).toEqual(mergeSyncData(b, a).data.links);
  });

  it('never ends links because an owner passes the 50-link cap', () => {
    const many = (prefix: string, device: string) =>
      Array.from({ length: 30 }, (_, index) =>
        link(
          `${prefix}${String(index).padStart(2, '0')}`,
          { repoId: 1 },
          `https://example.com/${prefix}${String(index)}`,
          meta(1, device),
        ),
      );
    const merged = mergeSyncData(
      data({ links: many('a', 'device-a') }),
      data({ links: many('b', 'device-b') }),
    ).data;

    expect(merged.links.filter((l) => l.deletedAt === null)).toHaveLength(60);
  });
});
