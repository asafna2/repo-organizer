import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { err, ok } from '@/shared/result';
import { NOTE_AUTOSAVE_MS, NoteEditor } from './NoteEditor';
import type { NoteStore } from './note-store';

// T3.09: the note autosaves 800 ms after the last change, keeps what the user types while the
// stored note changes under it, saves a pending change when the editor closes, and runs in its
// own direction (dir="auto").

function fakeStore(fails = false) {
  const save = vi.fn<NoteStore['save']>((repoId, body) =>
    Promise.resolve(
      fails
        ? err({ code: 'storage' as const, messageKey: 'errors.userData.storage' as const })
        : ok(
            body.trim() === ''
              ? null
              : { repoId, body, updatedAt: '', deletedAt: null, deviceId: 'device-test' },
          ),
    ),
  );
  return { save };
}

function field(name: string = en['details.note']): HTMLElement {
  return screen.getByRole('textbox', { name });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('NoteEditor', () => {
  it('shows the stored note in a labelled field that follows its own direction', () => {
    const store = fakeStore();
    renderIn('en', <NoteEditor repoId={4} initial="Check the license" store={store} />);

    expect(field()).toHaveProperty('value', 'Check the license');
    expect(field().getAttribute('dir')).toBe('auto');
    expect(field().getAttribute('maxlength')).toBe('20000');
    expect(screen.getByText(en['note.saved'])).toBeDefined();
  });

  it('saves 800 ms after the last change, once', async () => {
    const store = fakeStore();
    renderIn('en', <NoteEditor repoId={4} initial="" store={store} />);

    fireEvent.change(field(), { target: { value: 'Check' } });
    await advance(NOTE_AUTOSAVE_MS - 100);
    fireEvent.change(field(), { target: { value: 'Check the docs' } });
    expect(screen.getByText(en['note.saving'])).toBeDefined();
    await advance(NOTE_AUTOSAVE_MS - 1);
    expect(store.save).not.toHaveBeenCalled();

    await advance(1);

    expect(store.save).toHaveBeenCalledTimes(1);
    expect(store.save).toHaveBeenCalledWith(4, 'Check the docs');
    expect(screen.getByText(en['note.saved'])).toBeDefined();
  });

  it('keeps the typed text when the stored note changes under it', async () => {
    const store = fakeStore();
    const view = renderIn('en', <NoteEditor repoId={4} initial="old" store={store} />);
    fireEvent.change(field(), { target: { value: 'typing' } });

    view.rerender(<NoteEditor repoId={4} initial="saved elsewhere" store={store} />);

    expect(field()).toHaveProperty('value', 'typing');
    await advance(NOTE_AUTOSAVE_MS);
    expect(store.save).toHaveBeenCalledWith(4, 'typing');
  });

  it('saves a pending change at once when the field loses the focus or closes', async () => {
    const store = fakeStore();
    const view = renderIn('en', <NoteEditor repoId={4} initial="" store={store} />);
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

  it('does not save when nothing changed', async () => {
    const store = fakeStore();
    const view = renderIn('en', <NoteEditor repoId={4} initial="same" store={store} />);
    fireEvent.blur(field());
    view.unmount();
    await advance(NOTE_AUTOSAVE_MS);

    expect(store.save).not.toHaveBeenCalled();
  });

  it('says when a save failed', async () => {
    const store = fakeStore(true);
    renderIn('en', <NoteEditor repoId={4} initial="" store={store} />);
    fireEvent.change(field(), { target: { value: 'lost?' } });

    await advance(NOTE_AUTOSAVE_MS);

    expect(plain(screen.getByRole('alert').textContent)).toBe(en['errors.userData.storage']);
  });

  it('works in Hebrew', async () => {
    const store = fakeStore();
    renderIn('he', <NoteEditor repoId={4} initial="" store={store} />);
    fireEvent.change(field(he['details.note']), { target: { value: 'לבדוק את הרישיון' } });

    await advance(NOTE_AUTOSAVE_MS);

    expect(store.save).toHaveBeenCalledWith(4, 'לבדוק את הרישיון');
    expect(screen.getByText(he['note.saved'])).toBeDefined();
  });
});
