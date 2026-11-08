import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { err, ok } from '@/shared/result';
import { fixedClock } from '@/shared/time/clock';
import { formatClockTime } from '@/shared/time/clock-time';
import { NOTE_AUTOSAVE_MS, NoteEditor } from './NoteEditor';
import type { NoteStore } from './note-store';

// T3.09: the note autosaves 800 ms after the last change, saves a pending change when the field
// loses the focus, the editor closes or the page hides, and runs in its own direction
// (dir="auto"). These tests use a store without IndexedDB and fake timers; the live behavior
// against the database is in NoteEditor-live.test.tsx.

type EditorStore = Pick<NoteStore, 'get' | 'save'>;

function fakeStore(stored = '', fails = false) {
  const note = (repoId: number, body: string) =>
    body.trim() === ''
      ? null
      : { repoId, body, updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'd' };
  const get = vi.fn<EditorStore['get']>((repoId) => Promise.resolve(note(repoId, stored)));
  const save = vi.fn<EditorStore['save']>((repoId, body) =>
    Promise.resolve(
      fails
        ? err({ code: 'storage' as const, messageKey: 'errors.userData.storage' as const })
        : ok(note(repoId, body)),
    ),
  );
  return { get, save };
}

function field(name: string = en['details.note']): HTMLElement {
  return screen.getByRole('textbox', { name });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** When the saves in these tests finish, on the editor's clock. */
const SAVED_AT = Date.parse('2026-11-08T14:05:00Z');

/** Renders the editor and lets its first read land (liveQuery starts it on a timer). */
async function renderEditor(store: EditorStore, locale: 'en' | 'he' = 'en') {
  const view = renderIn(
    locale,
    <NoteEditor repoId={4} store={store} clock={fixedClock(SAVED_AT)} />,
  );
  await advance(0);
  return view;
}

/** The line next to the label that says how the note is saved. */
function saveState(): HTMLElement {
  const line = document.querySelector<HTMLElement>('[data-note-save]');
  expect(line).not.toBeNull();
  return line ?? document.body;
}

function saveLine(): string {
  return plain(saveState().textContent);
}

function setVisibility(state: DocumentVisibilityState): void {
  // eslint-disable-next-line functional/immutable-data -- jsdom keeps the page visible.
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  setVisibility('visible');
});

describe('NoteEditor', () => {
  it('shows the stored note in a labelled field that follows its own direction', async () => {
    await renderEditor(fakeStore('Check the license'));

    expect(field()).toHaveProperty('value', 'Check the license');
    // Round 2 (#14): the direction of its letters, not `auto` (its first letter).
    expect(field().getAttribute('dir')).toBe('ltr');
    expect(field().getAttribute('maxlength')).toBe('20000');
    expect(saveLine()).toBe(en['note.hint']);
  });

  // Try-out 2026-11-08: "Saved automatically" was also the line before any typing, so it read as
  // an explanation and the user looked for a save button. Before typing it is a hint; after each
  // save, a confirmation with a check and the time of the save.
  it('hints before typing, says saving while typing, and confirms each save with its time', async () => {
    await renderEditor(fakeStore());
    expect(saveLine()).toBe(en['note.hint']);
    expect(saveState().querySelector('svg')).toBeNull();

    fireEvent.change(field(), { target: { value: 'Check' } });
    expect(saveLine()).toBe(en['note.saving']);
    await advance(NOTE_AUTOSAVE_MS);

    expect(saveLine()).toBe(`Saved at ${formatClockTime(SAVED_AT, 'en')}`);
    expect(saveState().querySelector('svg')).not.toBeNull();

    fireEvent.change(field(), { target: { value: 'Check the docs' } });
    expect(saveLine()).toBe(en['note.saving']);
    await advance(NOTE_AUTOSAVE_MS);
    expect(saveLine()).toBe(`Saved at ${formatClockTime(SAVED_AT, 'en')}`);
  });

  it('saves 800 ms after the last change, once', async () => {
    const store = fakeStore();
    await renderEditor(store);

    fireEvent.change(field(), { target: { value: 'Check' } });
    await advance(NOTE_AUTOSAVE_MS - 100);
    fireEvent.change(field(), { target: { value: 'Check the docs' } });
    expect(screen.getByText(en['note.saving'])).toBeDefined();
    await advance(NOTE_AUTOSAVE_MS - 1);
    expect(store.save).not.toHaveBeenCalled();

    await advance(1);

    expect(store.save).toHaveBeenCalledTimes(1);
    expect(store.save).toHaveBeenCalledWith(4, 'Check the docs');
    expect(saveLine()).toBe(`Saved at ${formatClockTime(SAVED_AT, 'en')}`);
  });

  it('saves a pending change at once when the field loses the focus or closes', async () => {
    const store = fakeStore();
    const view = await renderEditor(store);
    fireEvent.change(field(), { target: { value: 'on blur' } });
    fireEvent.blur(field());
    await advance(0);
    expect(store.save).toHaveBeenLastCalledWith(4, 'on blur');

    fireEvent.change(field(), { target: { value: 'on close' } });
    view.unmount();
    await advance(0);

    expect(store.save).toHaveBeenLastCalledWith(4, 'on close');
    expect(store.save).toHaveBeenCalledTimes(2);
  });

  it('saves a pending change at once when the page is hidden or left', async () => {
    const store = fakeStore();
    await renderEditor(store);
    fireEvent.change(field(), { target: { value: 'hidden' } });
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await advance(0);
    expect(store.save).toHaveBeenLastCalledWith(4, 'hidden');

    fireEvent.change(field(), { target: { value: 'left' } });
    window.dispatchEvent(new Event('pagehide'));
    await advance(0);

    expect(store.save).toHaveBeenLastCalledWith(4, 'left');
    expect(store.save).toHaveBeenCalledTimes(2);
  });

  it('does not save when nothing changed', async () => {
    const store = fakeStore('same');
    const view = await renderEditor(store);
    fireEvent.blur(field());
    view.unmount();
    await advance(NOTE_AUTOSAVE_MS);

    expect(store.save).not.toHaveBeenCalled();
  });

  it('shows nothing to edit before the first read, so an empty field never replaces a note', async () => {
    const read = Promise.withResolvers<null>();
    const store = { ...fakeStore(), get: vi.fn<EditorStore['get']>(() => read.promise) };
    renderIn('en', <NoteEditor repoId={4} store={store} />);
    await advance(0);

    expect(screen.queryByRole('textbox')).toBeNull();
    read.resolve(null);
    await advance(0);
    expect(field()).toHaveProperty('value', '');
  });

  it('says when the note cannot be read, and offers no field', async () => {
    const store = {
      ...fakeStore(),
      get: vi.fn<EditorStore['get']>(() => Promise.reject(new Error('closed'))),
    };
    renderIn('en', <NoteEditor repoId={4} store={store} />);
    await advance(0);

    expect(plain(screen.getByRole('alert').textContent)).toBe(en['errors.notes.read']);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('announces each finished save in a status region that stays on the page', async () => {
    await renderEditor(fakeStore());
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    fireEvent.change(field(), { target: { value: 'Check' } });
    expect(status.textContent).toBe('');
    await advance(NOTE_AUTOSAVE_MS);

    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe(en['note.announce.saved']);
  });

  it('says when a save failed', async () => {
    await renderEditor(fakeStore('', true));
    fireEvent.change(field(), { target: { value: 'lost?' } });

    await advance(NOTE_AUTOSAVE_MS);

    expect(plain(screen.getByRole('alert').textContent)).toBe(en['errors.userData.storage']);
  });

  it('works in Hebrew', async () => {
    const store = fakeStore();
    await renderEditor(store, 'he');
    expect(saveLine()).toBe('נשמר לבד תוך כדי הקלדה');
    fireEvent.change(field(he['details.note']), { target: { value: 'לבדוק את הרישיון' } });
    expect(saveLine()).toBe(he['note.saving']);

    await advance(NOTE_AUTOSAVE_MS);

    expect(store.save).toHaveBeenCalledWith(4, 'לבדוק את הרישיון');
    expect(saveLine()).toBe(`נשמר ב-${formatClockTime(SAVED_AT, 'he')}`);
  });
});
