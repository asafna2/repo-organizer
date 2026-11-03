import { describe, expect, it } from 'vitest';
import { exportFileFixture, fileFollowUp } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  APP_VERSION,
  seedExportableData,
  successOf,
  userTables,
} from '../../../tests/support/export-import';
import { USER_NOW, idSequence } from '../../../tests/support/user-data';
import { createDb } from '@/shared/db/db';
import { fixedClock } from '@/shared/time/clock';
import { parseExportFile, validateExportFile } from './export-file-schema';
import { exportUserData, serializeExportFile } from './export';
import { importUserData, undoImport } from './import';

const testDb = setupTestDb();

function options() {
  return {
    appVersion: APP_VERSION,
    clock: fixedClock(USER_NOW + 3_600_000),
    newId: idSequence('backup'),
  };
}

describe('follow-ups in export and import (T5.08)', () => {
  it('round-trips follow-ups, snoozed, done and deleted ones included', async () => {
    await seedExportableData(testDb());
    const before = (await userTables(testDb())).followUps;
    const exported = await successOf(exportUserData(testDb(), { appVersion: APP_VERSION }));
    const target = createDb(`test-${crypto.randomUUID()}`);

    try {
      const parsed = await successOf(parseExportFile(serializeExportFile(exported)));
      await successOf(importUserData(target, parsed, 'replace', options()));

      expect(before).toHaveLength(4);
      expect(await target.followUps.toArray()).toEqual(before);
      expect(await target.followUps.orderBy('nextFireAt').primaryKeys()).toEqual([101, 102]);
    } finally {
      await target.delete();
    }
  });

  it('merges by last write wins: a newer local follow-up stays, an older one is replaced', async () => {
    const newer = { updatedAt: '2026-11-02T10:00:00.000Z' };
    await testDb().followUps.bulkPut([
      fileFollowUp({ ...newer, reason: 'local and newer' }),
      fileFollowUp({ repoId: 102, updatedAt: '2026-10-01T10:00:00.000Z', reason: 'older' }),
    ]);
    const file = exportFileFixture({
      followUps: [fileFollowUp(), fileFollowUp({ repoId: 102, reason: 'from the file' })],
    });
    const parsed = await successOf(validateExportFile(file));

    const outcome = await successOf(importUserData(testDb(), parsed, 'merge', options()));

    expect(outcome.preview.collections).toMatchObject({
      followUps: { added: 0, updated: 1, unchanged: 1, removed: 0 },
    });
    expect((await testDb().followUps.toArray()).map((item) => item.reason)).toEqual([
      'local and newer',
      'from the file',
    ]);
  });

  it.each(['merge', 'replace'] as const)(
    '%s writes a notification mark after the import time as none: it is bookkeeping (review M1)',
    async (mode) => {
      const due = { snoozedUntil: null, nextFireAt: '2026-11-02T07:00:00.000Z' };
      const file = exportFileFixture({
        followUps: [
          fileFollowUp({ ...due, lastNotifiedAt: '2099-01-01T00:00:00.000Z' }),
          fileFollowUp({ ...due, repoId: 102, lastNotifiedAt: '2026-11-02T07:00:00.000Z' }),
          fileFollowUp({ ...due, repoId: 103, lastNotifiedAt: '2026-11-03T11:00:00.001Z' }),
        ],
      });
      const parsed = await successOf(validateExportFile(file));

      const outcome = await successOf(importUserData(testDb(), parsed, mode, options()));

      expect(outcome.preview.collections).toMatchObject({ followUps: { added: 3 } });
      expect(
        (await testDb().followUps.toArray()).map(({ repoId, lastNotifiedAt }) => ({
          repoId,
          lastNotifiedAt,
        })),
      ).toEqual([
        { repoId: 101, lastNotifiedAt: null },
        { repoId: 102, lastNotifiedAt: '2026-11-02T07:00:00.000Z' },
        { repoId: 103, lastNotifiedAt: null },
      ]);
    },
  );

  it('replace removes the local follow-ups the file lacks, and undo brings them back', async () => {
    await testDb().followUps.put(fileFollowUp({ repoId: 555 }));
    const before = await testDb().followUps.toArray();
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    const outcome = await successOf(importUserData(testDb(), parsed, 'replace', options()));
    expect((await testDb().followUps.toArray()).map((item) => item.repoId)).toEqual([101]);
    expect(outcome.preview.collections).toMatchObject({ followUps: { added: 1, removed: 1 } });

    await successOf(undoImport(testDb(), outcome.backupId));
    expect(await testDb().followUps.toArray()).toEqual(before);
  });
});
