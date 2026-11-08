import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { NOTE_MAX_LENGTH, createNoteStore } from './note-store';

const testDb = setupTestDb();

function setup() {
  const deps = testStoreDeps(testDb());
  return { ...deps, notes: createNoteStore(testDb(), deps) };
}

describe('note-store: save', () => {
  it('saves the body as typed, with SyncMeta', async () => {
    const { notes } = setup();
    const body = '  Try the parser on large files.\nשווה לבדוק את ה-CLI. ';

    const saved = await notes.save(1001, body);

    const note = { repoId: 1001, body, updatedAt: USER_NOW_ISO, deletedAt: null };
    expect(saved).toEqual({ success: true, data: { ...note, deviceId: TEST_DEVICE } });
    expect(await notes.get(1001)).toEqual({ ...note, deviceId: TEST_DEVICE });
  });

  it('does not write again when the body did not change (autosave)', async () => {
    const { notes, clock } = setup();
    const first = await notes.save(1001, 'same text');
    clock.advance(800);

    expect(await notes.save(1001, 'same text')).toEqual(first);
  });

  it('stamps an edit later than the version it replaces', async () => {
    const { notes, clock } = setup();
    await notes.save(1001, 'first');
    clock.advance(800);

    expect(await notes.save(1001, 'second')).toMatchObject({
      success: true,
      data: { body: 'second', updatedAt: stampAt(800) },
    });
  });

  it(`accepts ${String(NOTE_MAX_LENGTH)} characters and refuses one more without a change`, async () => {
    const { notes } = setup();
    await notes.save(1001, 'kept');

    expect(NOTE_MAX_LENGTH).toBe(20_000);
    expect((await notes.save(1002, 'א'.repeat(NOTE_MAX_LENGTH))).success).toBe(true);
    expect(await notes.save(1001, 'x'.repeat(NOTE_MAX_LENGTH + 1))).toEqual({
      success: false,
      error: { code: 'too-long', max: NOTE_MAX_LENGTH, messageKey: 'errors.notes.tooLong' },
    });
    expect((await notes.get(1001))?.body).toBe('kept');
  });
});

describe('note-store: empty bodies', () => {
  it('turns a note with an empty body into a tombstone without its text', async () => {
    const { notes, clock } = setup();
    await notes.save(1001, 'private thoughts');
    clock.advance(1000);

    expect(await notes.save(1001, '')).toEqual({ success: true, data: null });

    expect(await notes.get(1001)).toBeNull();
    expect(await notes.findAll()).toEqual([
      {
        repoId: 1001,
        body: '',
        updatedAt: stampAt(1000),
        deletedAt: stampAt(1000),
        deviceId: TEST_DEVICE,
      },
    ]);
  });

  it('treats a body of only spaces and line breaks as empty', async () => {
    const { notes } = setup();
    await notes.save(1001, 'text');

    expect(await notes.save(1001, ' \n\t ')).toEqual({ success: true, data: null });
    expect(await notes.listLive()).toEqual([]);
  });

  it('stores nothing for an empty body when there is no note', async () => {
    const { notes } = setup();

    expect(await notes.save(1001, '')).toEqual({ success: true, data: null });
    expect(await notes.findAll()).toEqual([]);
  });

  it('brings a deleted note back when text is typed again', async () => {
    const { notes, clock } = setup();
    await notes.save(1001, 'one');
    await notes.save(1001, '');
    clock.advance(5000);

    await notes.save(1001, 'two');

    expect(await notes.get(1001)).toMatchObject({
      body: 'two',
      deletedAt: null,
      updatedAt: stampAt(5000),
    });
  });

  it('lists the live notes only', async () => {
    const { notes } = setup();
    await notes.save(1, 'a');
    await notes.save(2, 'b');
    await notes.save(2, '');

    expect((await notes.listLive()).map((note) => note.repoId)).toEqual([1]);
  });
});
