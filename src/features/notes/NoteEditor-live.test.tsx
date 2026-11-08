import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { NoteEditor } from './NoteEditor';
import type { NoteStore } from './note-store';

// Review H1: the editor reads its repository's note live from the database, not from the shared
// index, which lags behind writes. A change made elsewhere (another tab, an import, an undo)
// shows while nothing is typed; what the user typed is kept until it is saved; and an editor
// opened again right after closing starts from the text the closed one saved.

const DELAY_MS = 30;

let notes: NoteStore;

function field(): HTMLElement {
  return screen.getByRole('textbox', { name: en['details.note'] });
}

async function stored(repoId: number): Promise<string | null> {
  return (await notes.get(repoId))?.body ?? null;
}

/** Another page writing the same database: its own stores, the same tables. */
function elsewhere(): NoteStore {
  return createUserStores(getDb()).notes;
}

function renderEditor(store: Pick<NoteStore, 'get' | 'save'> = notes) {
  return renderIn('en', <NoteEditor repoId={4} store={store} delayMs={DELAY_MS} />);
}

beforeEach(async () => {
  await getDb().notes.clear();
  notes = createUserStores(getDb()).notes;
});

describe('NoteEditor with the live note', () => {
  it('shows a note saved elsewhere while nothing is typed, and the next blur saves nothing', async () => {
    await notes.save(4, 'first');
    const store = { get: notes.get, save: vi.fn(notes.save) };
    renderEditor(store);
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'first');
    });

    await elsewhere().save(4, 'from another tab');

    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'from another tab');
    });
    fireEvent.blur(field());
    await new Promise((resolve) => {
      setTimeout(resolve, DELAY_MS * 2);
    });
    expect(store.save).not.toHaveBeenCalled();
    expect(await stored(4)).toBe('from another tab');
  });

  it('shows an older note that an import or an undo put back', async () => {
    await notes.save(4, 'written now');
    renderEditor();
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'written now');
    });
    const current = await getDb().notes.get(4);
    if (current === undefined) {
      throw new Error('no note');
    }

    await getDb().notes.put({
      ...current,
      body: 'restored',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'restored');
    });
  });

  it('shows a note deleted elsewhere as empty while nothing is typed', async () => {
    await notes.save(4, 'soon gone');
    renderEditor();
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'soon gone');
    });

    await elsewhere().save(4, '');

    await waitFor(() => {
      expect(field()).toHaveProperty('value', '');
    });
  });

  it('keeps what the user typed when the stored note changes under it, and saves it', async () => {
    await notes.save(4, 'old');
    renderEditor();
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'old');
    });
    fireEvent.change(field(), { target: { value: 'typing' } });

    await elsewhere().save(4, 'saved elsewhere');
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });

    expect(field()).toHaveProperty('value', 'typing');
    await waitFor(async () => {
      expect(await stored(4)).toBe('typing');
    });
    expect(field()).toHaveProperty('value', 'typing');
  });

  it('starts an editor opened again right after closing from the text the closed one saved', async () => {
    await notes.save(4, 'old');
    const release = Promise.withResolvers<undefined>();
    const slow = {
      get: notes.get,
      save: vi.fn<NoteStore['save']>(async (repoId, body) => {
        await release.promise;
        return notes.save(repoId, body);
      }),
    };
    const first = renderEditor(slow);
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'old');
    });
    fireEvent.change(field(), { target: { value: 'new' } });
    first.unmount();
    expect(slow.save).toHaveBeenCalledWith(4, 'new');

    renderEditor(slow);
    await waitFor(() => {
      expect(field()).toHaveProperty('value', 'new');
    });
    release.resolve(undefined);

    await waitFor(async () => {
      expect(await stored(4)).toBe('new');
    });
    expect(field()).toHaveProperty('value', 'new');
  });
});
