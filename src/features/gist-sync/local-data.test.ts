// T8.03 (PRD 3.7, R12): the sync data read from this device's database holds every user record,
// tombstones included, and the references of their repositories; a private repository's name,
// and the name of a saved repository whose privacy this device does not know, are left out. No
// device state goes in: not the undo log, note versions, the Lists snapshot or fork status.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { at, meta, note, saved, tag, tagging } from '../../../tests/support/sync-data';
import { buildPayload } from './gist-payload';
import { readPrivacyFacts } from './gist-privacy';
import { readLocalSyncData } from './local-data';

const testDb = setupTestDb();

async function seed(): Promise<void> {
  const db = testDb();
  await db.repos.bulkPut([
    sampleRepo({ id: 1, fullName: 'example-user/secret-plans', isPrivate: true }),
    sampleRepo({ id: 2, fullName: 'example-org/open-tool', isPrivate: false }),
    sampleRepo({ id: 3, fullName: 'example-org/kept', isPrivate: false }),
  ]);
  await db.tags.put(tag('t1', 'React', meta(1)));
  await db.repoTags.bulkPut([tagging(1, 't1', meta(1)), tagging(2, 't1', meta(1))]);
  await db.notes.put(note(1, 'About the plans.', meta(2)));
  await db.savedRepos.bulkPut([
    { ...saved(3, 'example-org/kept', meta(3)), fullName: 'example-org/kept' },
    { ...saved(4, 'example-user/hidden-thing', meta(3)), fullName: 'example-user/hidden-thing' },
  ]);
  await db.noteVersions.put({
    repoId: 1,
    body: 'An older private body.',
    savedAt: at(0),
    noteUpdatedAt: at(1),
  });
}

describe('readLocalSyncData', () => {
  it('reads every record and the devices given', async () => {
    await seed();

    const local = await readLocalSyncData(testDb(), { 'device-a': { lastSyncedAt: at(9) } });

    expect(local.tags.map((t) => t.id)).toEqual(['t1']);
    expect(local.repoTags).toHaveLength(2);
    expect(local.notes.map((n) => n.body)).toEqual(['About the plans.']);
    expect(local.devices).toEqual({ 'device-a': { lastSyncedAt: at(9) } });
  });

  it('leaves out the names of private repositories and of saved ones of unknown privacy', async () => {
    await seed();

    const local = await readLocalSyncData(testDb(), {});

    expect(local.repoRefs.map((ref) => [ref.id, ref.fullName])).toEqual([
      [1, null],
      [2, 'example-org/open-tool'],
      [3, 'example-org/kept'],
      [4, null],
    ]);
    expect(local.savedRepos.map((s) => [s.repoId, s.fullName])).toEqual([
      [3, 'example-org/kept'],
      [4, null],
    ]);
  });

  it('gives a payload without private names, GitHub metadata or device state', async () => {
    await seed();
    const local = await readLocalSyncData(testDb(), {});

    const built = buildPayload(
      local,
      {
        writeId: 'w',
        deviceId: 'device-a',
        writtenAt: at(10),
        appVersion: '0.1.0',
      },
      await readPrivacyFacts(testDb()),
      new Map(),
    );
    const text = built.success ? Object.values(built.data.files).join('\n') : '';

    expect(text).toContain('About the plans.');
    expect(text).not.toContain('secret-plans');
    expect(text).not.toContain('hidden-thing');
    expect(text).not.toContain('An older private body.');
    expect(text).not.toMatch(/stargazersCount|htmlUrl|"language"/u);
  });
});
