import { describe, expect, it } from 'vitest';
import {
  batch,
  folder,
  followUp,
  item,
  link,
  meta,
  note,
  saved,
  tag,
  tagging,
} from '../../../tests/support/sync-data';
import { EMPTY_SNAPSHOT } from '@/features/export-import/user-data-snapshot';
import type { SavedRepo } from '@/shared/db/types';
import { hasLiveUserData, liveCount } from './live-user-data';

const gone = meta(1, 'device-a', true);
const savedRepo = (stamp = meta(0)): SavedRepo => ({
  ...saved(7, 'example-org/tool', stamp),
  fullName: 'example-org/tool',
});

describe('hasLiveUserData (D62)', () => {
  it('finds no user data on an empty device, nor in tombstones', () => {
    expect(hasLiveUserData(EMPTY_SNAPSHOT)).toBe(false);
    expect(
      hasLiveUserData({
        ...EMPTY_SNAPSHOT,
        tags: [tag('t-1', 'Gone', gone)],
        notes: [note(1, '', gone)],
        savedRepos: [savedRepo(gone)],
      }),
    ).toBe(false);
  });

  it.each([
    ['a tag', { tags: [tag('t-1', 'Kept')] }],
    ['a tagging', { repoTags: [tagging(1, 't-1')] }],
    ['a note', { notes: [note(1, 'Kept')] }],
    ['a follow-up', { followUps: [followUp(1)] }],
    ['a folder', { folders: [folder('f-1', 'Kept')] }],
    ['a link', { links: [link('l-1', { repoId: 1 }, 'https://example.com/a')] }],
    ['a saved repository', { savedRepos: [savedRepo()] }],
  ])('finds %s', (_label, parts) => {
    expect(hasLiveUserData({ ...EMPTY_SNAPSHOT, ...parts })).toBe(true);
  });

  it('leaves out what only comes with other data: memberships and import batches', () => {
    expect(
      hasLiveUserData({
        ...EMPTY_SNAPSHOT,
        folderItems: [item('f-1', 1)],
        importBatches: [batch('b-1', 'device-a')],
      }),
    ).toBe(false);
  });
});

describe('liveCount', () => {
  it('counts the records that are not tombstones', () => {
    expect(liveCount([tag('t-1', 'A'), tag('t-2', 'B', gone), tag('t-3', 'C')])).toBe(2);
    expect(liveCount([])).toBe(0);
  });
});
