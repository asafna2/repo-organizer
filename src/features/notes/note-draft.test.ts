import { describe, expect, it } from 'vitest';
import {
  firstDraft,
  forgetUnsaved,
  receiveSnapshot,
  rememberUnsaved,
  unsavedNote,
  type DraftState,
} from './note-draft';

// Review H1: the rules by which the note editor's draft follows the stored note.

const T1 = '2026-11-03T10:00:01.000Z';
const T2 = '2026-11-03T10:00:02.000Z';
const CLEAN: DraftState = { typed: 'mine', stored: 'mine', stamp: T2, saving: 0 };

describe('receiveSnapshot', () => {
  it('replaces a clean field with a change made elsewhere, even an older one', () => {
    expect(receiveSnapshot(CLEAN, { body: 'restored', stamp: T1 }, false)).toEqual({
      ...CLEAN,
      typed: 'restored',
      stored: 'restored',
      stamp: T1,
    });
  });

  it('ignores the echo of its own stamp', () => {
    expect(receiveSnapshot(CLEAN, { body: 'other', stamp: T2 }, false)).toBe(CLEAN);
  });

  it('keeps a draft that is not saved yet', () => {
    const dirty = { ...CLEAN, typed: 'typing' };

    expect(
      receiveSnapshot(dirty, { body: 'theirs', stamp: '2027-01-01T00:00:00.000Z' }, false),
    ).toBe(dirty);
  });

  it('takes only a newer stamp while a save is in flight, since an older read may predate it', () => {
    const saving = { ...CLEAN, saving: 1 };

    expect(receiveSnapshot(saving, { body: 'before the save', stamp: T1 }, true)).toBe(saving);
    expect(
      receiveSnapshot(CLEAN, { body: 'later', stamp: '2026-11-03T10:00:03.000Z' }, true),
    ).toEqual({ ...CLEAN, typed: 'later', stored: 'later', stamp: '2026-11-03T10:00:03.000Z' });
  });

  it('becomes clean when the stored body is what is typed', () => {
    const dirty = { ...CLEAN, typed: 'same', stored: 'old' };

    expect(receiveSnapshot(dirty, { body: 'same', stamp: T1 }, true)).toEqual({
      ...dirty,
      stored: 'same',
      stamp: T1,
    });
  });
});

describe('the text a closed editor is still saving', () => {
  it('starts the next editor from it until it is saved', () => {
    rememberUnsaved(9, 'first');
    rememberUnsaved(9, 'second');
    forgetUnsaved(9, 'first');
    expect(unsavedNote(9)).toBe('second');
    expect(firstDraft({ body: 'stored', stamp: T1 }, unsavedNote(9))).toEqual({
      typed: 'second',
      stored: 'stored',
      stamp: T1,
      saving: 0,
    });

    forgetUnsaved(9, 'second');
    expect(unsavedNote(9)).toBeNull();
  });
});
