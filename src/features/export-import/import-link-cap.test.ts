import { describe, expect, it } from 'vitest';
import { exportFileFixture, linkFixture } from '../../../tests/fixtures/export-file';
import { folderFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { APP_VERSION, successOf } from '../../../tests/support/export-import';
import { USER_NOW, idSequence } from '../../../tests/support/user-data';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { fixedClock } from '@/shared/time/clock';
import { validateExportFile } from './export-file-schema';
import { exportUserData } from './export';
import { importUserData, undoImport } from './import';
import { previewImport } from './import-preview';

// Phase 4 review M5: a merge that joins two folders of one name may leave one folder with more
// than 50 live links (PRD 3.7 lets a merge pass the cap; only a local add is refused past it).
// The user's own data must then stay exportable, importable into a fresh profile, and undoable:
// a file is accepted with more than 50 links on an owner, and the preview says so.
const testDb = setupTestDb();

function options(prefix: string) {
  const clock = fixedClock(USER_NOW + 3_600_000);
  return { appVersion: APP_VERSION, clock, newId: idSequence(prefix) };
}

function folderLinks(folderId: string, prefix: string) {
  return Array.from({ length: 30 }, (_, index) =>
    linkFixture({
      id: `${prefix}-${String(index)}`,
      repoId: null,
      folderId,
      url: `https://example.com/${prefix}/${String(index)}`,
    }),
  );
}

/** "Research" with 30 links here, and a file with another "Research" holding 30 other links. */
async function twoResearchFolders() {
  await testDb().folders.put(folderFixture('local-research', { name: 'Research' }));
  await testDb().links.bulkPut(folderLinks('local-research', 'here'));
  const file = exportFileFixture({
    folders: [folderFixture('file-research', { name: 'Research' })],
    links: folderLinks('file-research', 'there'),
  });
  return successOf(validateExportFile(file));
}

async function liveLinksOf(folderId: string): Promise<number> {
  const links = await testDb().links.where('folderId').equals(folderId).toArray();
  return links.filter(isLive).length;
}

describe('import: more than 50 links on one owner (Phase 4 review M5)', () => {
  it('says so in the preview of the merge, and keeps all 60 links', async () => {
    const parsed = await twoResearchFolders();

    expect(await successOf(previewImport(testDb(), parsed, 'merge'))).toMatchObject({
      crowdedLinkOwners: 1,
    });
    await successOf(importUserData(testDb(), parsed, 'merge', options('merge')));
    expect(await liveLinksOf('local-research')).toBe(60);
  });

  it('exports the merged data as a file that imports into a fresh profile', async () => {
    await successOf(importUserData(testDb(), await twoResearchFolders(), 'merge', options('m')));
    const exported = await successOf(
      exportUserData(testDb(), { appVersion: APP_VERSION, clock: fixedClock(USER_NOW) }),
    );
    await testDb().delete();
    await testDb().open();

    const parsed = await successOf(validateExportFile(JSON.parse(JSON.stringify(exported))));
    expect(await successOf(previewImport(testDb(), parsed, 'replace'))).toMatchObject({
      crowdedLinkOwners: 1,
    });
    await successOf(importUserData(testDb(), parsed, 'replace', options('fresh')));
    expect(await liveLinksOf('local-research')).toBe(60);
  });

  it('undoes the next import, whose backup holds the 60 links', async () => {
    await successOf(importUserData(testDb(), await twoResearchFolders(), 'merge', options('m')));
    const other = await successOf(validateExportFile(exportFileFixture()));
    const next = await successOf(importUserData(testDb(), other, 'merge', options('next')));

    expect(await undoImport(testDb(), next.backupId)).toEqual({ success: true, data: undefined });
    expect(await liveLinksOf('local-research')).toBe(60);
  });
});
