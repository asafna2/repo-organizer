import { describe, expect, it } from 'vitest';
import { emptyExportFile, exportFileFixture } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { USER_NOW, stampAt } from '../../../tests/support/user-data';
import { manualClock } from '@/shared/time/clock';
import { MAX_BACKUPS, createBackupStore, putBackup } from './backup-store';

const testDb = setupTestDb();

describe('backup-store (T3.12)', () => {
  it('stores a whole export file with its reason and the time it was taken', async () => {
    const clock = manualClock(USER_NOW);
    const file = exportFileFixture();

    const backup = await putBackup(testDb(), { id: 'backup-1', reason: 'import', file }, clock);

    expect(backup).toEqual({ id: 'backup-1', createdAt: stampAt(0), reason: 'import', file });
    expect(await createBackupStore(testDb()).get('backup-1')).toEqual(backup);
  });

  it('keeps the newest three backups only (PRD 3.4)', async () => {
    const clock = manualClock(USER_NOW);
    for (const index of [1, 2, 3, 4, 5]) {
      clock.advance(1000);
      await putBackup(
        testDb(),
        { id: `backup-${String(index)}`, reason: 'import', file: emptyExportFile() },
        clock,
      );
    }

    const backups = await createBackupStore(testDb()).list();

    expect(MAX_BACKUPS).toBe(3);
    expect(backups.map((backup) => backup.id)).toEqual(['backup-5', 'backup-4', 'backup-3']);
  });

  it('orders backups taken in the same millisecond by when they were taken', async () => {
    const clock = manualClock(USER_NOW);
    const ids = ['z-first', 'a-second', 'm-third', 'b-fourth'];
    for (const id of ids) {
      await putBackup(testDb(), { id, reason: 'import', file: emptyExportFile() }, clock);
    }

    const store = createBackupStore(testDb());

    expect((await store.list()).map((backup) => backup.id)).toEqual([
      'b-fourth',
      'm-third',
      'a-second',
    ]);
    expect((await store.latest())?.createdAt).toBe(stampAt(3));
  });

  it('gives null for a backup that does not exist, and when there is none', async () => {
    const store = createBackupStore(testDb());

    expect(await store.get('missing')).toBeNull();
    expect(await store.latest()).toBeNull();
    expect(await store.list()).toEqual([]);
  });

  it('refuses a backup whose id is not a plain id', async () => {
    const clock = manualClock(USER_NOW);

    await expect(
      putBackup(
        testDb(),
        { id: 'not a plain id', reason: 'import', file: emptyExportFile() },
        clock,
      ),
    ).rejects.toThrow();
    expect(await createBackupStore(testDb()).list()).toEqual([]);
  });
});

describe('backup-store: metadata without the files (review L7)', () => {
  it('lists the kept backups newest first, by id and time only', async () => {
    const clock = manualClock(USER_NOW);
    for (const id of ['backup-1', 'backup-2']) {
      clock.advance(1000);
      await putBackup(testDb(), { id, reason: 'import', file: exportFileFixture() }, clock);
    }

    expect(await createBackupStore(testDb()).summaries()).toEqual([
      { id: 'backup-2', createdAt: stampAt(2000) },
      { id: 'backup-1', createdAt: stampAt(1000) },
    ]);
  });
});
