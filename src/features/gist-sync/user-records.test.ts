import { describe, expect, it } from 'vitest';
import { testDevice } from '../../../tests/support/gist-sync';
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
import type { RepoOrganizerDb } from '@/shared/db/db';
import { hasUserRecords } from './user-records';

// D62, review F5b: "empty" for the restore means no user-data record at all. A tombstone counts:
// it is this device's own history, which a restore must not run over. So do the memberships and
// import batches that only come with other data.

const gone = meta(1, 'device-a', true);

type Put = (db: RepoOrganizerDb) => Promise<unknown>;

describe('hasUserRecords', () => {
  it('finds none on a new device', async () => {
    expect(await hasUserRecords(testDevice('device-a').db)).toBe(false);
  });

  it.each<[string, Put]>([
    ['a tag', (db) => db.tags.put(tag('t-1', 'Kept'))],
    ['a deleted tag', (db) => db.tags.put(tag('t-1', 'Gone', gone))],
    ['a tagging', (db) => db.repoTags.put(tagging(1, 't-1'))],
    ['a deleted note', (db) => db.notes.put(note(1, '', gone))],
    ['a follow-up', (db) => db.followUps.put(followUp(1))],
    ['a folder', (db) => db.folders.put(folder('f-1', 'Kept'))],
    ['a folder membership', (db) => db.folderItems.put(item('f-1', 1))],
    ['a link', (db) => db.links.put(link('l-1', { repoId: 1 }, 'https://example.com/a'))],
    [
      'a saved repository',
      (db) => db.savedRepos.put({ ...saved(7, 'example-org/tool'), fullName: 'example-org/tool' }),
    ],
    ['an import batch', (db) => db.importBatches.put(batch('b-1', 'device-a'))],
  ])('finds %s', async (_label, put) => {
    const { db } = testDevice('device-a');
    await put(db);

    expect(await hasUserRecords(db)).toBe(true);
  });
});
