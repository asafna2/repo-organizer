import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { NOTE_MAX_LENGTH } from '@/features/notes/note-store';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { fixedClock, manualClock } from '@/shared/time/clock';
import { formatClockTime } from '@/shared/time/clock-time';
import { FOLDER_DESCRIPTION_MAX, folderRecordSchema } from './folder-schema';
import { FolderNote } from './FolderNote';

// Try-out 2026-11-08, round 2 (#13): a folder has a note, a summary of a few paragraphs like a
// repository's note, in a "Note" box on the folder page under its name and its actions. It saves
// itself a moment after the typing stops and when the field loses the focus: a hint says so
// before any typing, "Saving…" shows meanwhile, and each save is confirmed with its time. Its
// limit is a repository note's, so the schema only got looser and older export files still
// import. The note is the folder's `description`.

const DELAY_MS = 30;
const SAVED_AT = Date.parse('2026-11-08T14:05:00Z');
const NOW = Date.parse('2026-11-08T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

const stores = () => createUserStores(getDb());

async function newFolder(description?: string): Promise<string> {
  const created = await stores().folders.create({
    name: 'Research',
    description: description ?? null,
  });
  if (!created.success) {
    throw new Error('The test folder was not created.');
  }
  return created.data.id;
}

async function storedNote(id: string): Promise<string | null> {
  return (await stores().folders.findById(id))?.description ?? null;
}

function field(name: string = en['details.note']): HTMLElement {
  return screen.getByRole('textbox', { name });
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await getDb().folders.clear();
});

describe('the note of a folder', () => {
  it('saves the typed summary a moment after the typing stops, and says when', async () => {
    const id = await newFolder();
    renderIn('en', <FolderNote folderId={id} delayMs={DELAY_MS} clock={fixedClock(SAVED_AT)} />);
    await screen.findByRole('textbox', { name: en['details.note'] });
    expect(screen.getByText(en['note.hint'])).toBeDefined();
    const summary = 'Papers to read first.\n\nThen the tools that came out of them.';

    fireEvent.change(field(), { target: { value: summary } });

    expect(screen.getByText(en['note.saving'])).toBeDefined();
    await waitFor(async () => {
      expect(await storedNote(id)).toBe(summary);
    });
    const said = `Saved at ${formatClockTime(SAVED_AT, 'en')}`;
    await waitFor(() => {
      expect(plain(document.querySelector('[data-note-save]')?.textContent)).toBe(said);
    });
  });

  // Code review, test gaps: a fixed clock could not show that each save says its own time.
  it('says the time of each save, not the first one', async () => {
    const id = await newFolder();
    const clock = manualClock(SAVED_AT);
    renderIn('en', <FolderNote folderId={id} delayMs={DELAY_MS} clock={clock} />);
    await screen.findByRole('textbox', { name: en['details.note'] });
    const said = () => plain(document.querySelector('[data-note-save]')?.textContent);

    fireEvent.change(field(), { target: { value: 'First paragraph.' } });
    await waitFor(() => {
      expect(said()).toBe(`Saved at ${formatClockTime(SAVED_AT, 'en')}`);
    });
    const later = SAVED_AT + 7 * 60_000;
    clock.set(later);
    fireEvent.change(field(), { target: { value: 'First paragraph.\nAnd a second.' } });

    await waitFor(() => {
      expect(said()).toBe(`Saved at ${formatClockTime(later, 'en')}`);
    });
  });

  // Code review, test gaps: the failed save of a folder note.
  it('says why a save failed, and keeps the stored note', async () => {
    const id = await newFolder('Kept as it was');
    renderIn('en', <FolderNote folderId={id} delayMs={DELAY_MS} />);
    await screen.findByRole('textbox', { name: en['details.note'] });

    fireEvent.change(field(), { target: { value: 'y'.repeat(FOLDER_DESCRIPTION_MAX + 1) } });

    const alert = await screen.findByRole('alert');
    expect(plain(alert.textContent)).toContain(
      en['errors.folders.descriptionTooLong'].split('{max}')[0] ?? '',
    );
    expect(await storedNote(id)).toBe('Kept as it was');
  });

  it('saves at once when the field loses the focus', async () => {
    const id = await newFolder();
    renderIn('en', <FolderNote folderId={id} delayMs={60_000} />);
    await screen.findByRole('textbox', { name: en['details.note'] });

    fireEvent.change(field(), { target: { value: 'One paragraph.' } });
    fireEvent.blur(field());

    await waitFor(async () => {
      expect(await storedNote(id)).toBe('One paragraph.');
    });
  });

  it('shows the stored note, in Hebrew with its own hint', async () => {
    const id = await newFolder('סיכום קיים');
    renderIn('he', <FolderNote folderId={id} delayMs={DELAY_MS} />);

    const box = await screen.findByRole('textbox', { name: he['details.note'] });

    expect(box).toHaveProperty('value', 'סיכום קיים');
    expect(box.getAttribute('placeholder')).toBe(he['folders.note.placeholder']);
  });

  // Round 2 (#14): a Hebrew note that starts with a Latin name is right to left as a whole, also in
  // the English interface, and the field follows what is typed; the repository note is the same
  // field (NoteField).
  it('lays out the note by its text, not by its first letter, as it is typed', async () => {
    const id = await newFolder('proveskit ב-GitHub הוא ארגון של חלליות קטנות');
    renderIn('en', <FolderNote folderId={id} delayMs={60_000} />);
    const box = await screen.findByRole('textbox', { name: en['details.note'] });
    expect(box.getAttribute('dir')).toBe('rtl');

    fireEvent.change(box, { target: { value: 'Small satellites, and what to learn from them' } });

    expect(box.getAttribute('dir')).toBe('ltr');
  });

  it('sits on the folder page under the name and the actions, once', async () => {
    const id = await newFolder('An old summary');
    window.history.replaceState(null, '', `#/folders/${id}`);
    renderIn(
      'en',
      <LibraryRoute
        listMode="cards"
        onListModeChange={vi.fn()}
        sync={idleSync}
        now={NOW}
        onNavigate={vi.fn()}
      />,
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Research' })).toBeDefined();
    const box = await screen.findByRole('textbox', { name: en['details.note'] });
    expect(box).toHaveProperty('value', 'An old summary');
    const main = screen.getByRole('main');
    expect(within(main).queryByText('An old summary', { selector: 'p' })).toBeNull();
  });

  it('takes as much as a repository note, so the schema only got looser', async () => {
    const id = await newFolder();
    const long = 'x'.repeat(NOTE_MAX_LENGTH);

    expect(FOLDER_DESCRIPTION_MAX).toBe(NOTE_MAX_LENGTH);
    expect((await stores().folders.setDescription(id, long)).success).toBe(true);
    const record = await getDb().folders.get(id);
    expect(folderRecordSchema.safeParse(record).success).toBe(true);
    expect(folderRecordSchema.safeParse({ ...record, description: `${long}x` }).success).toBe(
      false,
    );
  });
});
