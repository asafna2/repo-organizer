import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { createNoteStore } from './note-store';
import { createNoteVersionStore } from './note-versions';
import { NoteRestore } from './NoteRestore';

// Security review M3: a note edited from a github.com page keeps the body from before those edits
// (note-versions.ts). The details pane shows that version under the note with "Restore this
// version"; restoring swaps it with the current body, which then shows as the version, so a
// restore can be undone the same way. Without a version nothing shows.

const db = getDb();
const deps = { meta: uiSyncMeta(db) };

beforeEach(async () => {
  await Promise.all([db.notes.clear(), db.noteVersions.clear()]);
});

async function editedOnGitHub(): Promise<void> {
  await createNoteStore(db, deps).save(7, 'Written in the dashboard');
  await createNoteVersionStore(db, deps).saveFromPage(7, 'Changed on github.com');
}

describe('NoteRestore', () => {
  it('shows nothing when no earlier version is kept', async () => {
    await createNoteStore(db, deps).save(7, 'Only this');
    renderIn('en', <NoteRestore repoId={7} db={db} />);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: en['noteRestore.restore'] })).toBeNull();
    });
  });

  it('shows the body from before the github.com edits and brings it back', async () => {
    await editedOnGitHub();
    renderIn('en', <NoteRestore repoId={7} db={db} />);

    expect(await screen.findByText('Written in the dashboard')).toBeTruthy();
    expect(screen.getByText(en['noteRestore.title'])).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en['noteRestore.restore'] }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(en['noteRestore.restored']);
    });
    expect((await db.notes.get(7))?.body).toBe('Written in the dashboard');
    // The replaced body is the version now: restoring again undoes the restore.
    expect(await screen.findByText('Changed on github.com')).toBeTruthy();
  });

  // UI review L2: after a restore the version is the github.com text, so the title says what it is
  // now; a double click restores once instead of restoring and swapping back.
  it('names the version by what it is after a restore, and restores once on a double click', async () => {
    await editedOnGitHub();
    renderIn('en', <NoteRestore repoId={7} db={db} />);
    const button = await screen.findByRole('button', { name: en['noteRestore.restore'] });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(await screen.findByText('Changed on github.com')).toBeTruthy();
    expect(screen.getByText(en['noteRestore.titleRestored'])).toBeTruthy();
    expect(screen.queryByText(en['noteRestore.title'])).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(en['noteRestore.restored']);
    });
    expect((await db.notes.get(7))?.body).toBe('Written in the dashboard');
  });

  // Code review L7: a new version that arrives while the pane is open is a version from before
  // github.com edits again, so its title and the status line start over.
  it('names a version that arrives after a restore by what it is again', async () => {
    await editedOnGitHub();
    renderIn('en', <NoteRestore repoId={7} db={db} />);
    fireEvent.click(await screen.findByRole('button', { name: en['noteRestore.restore'] }));
    expect(await screen.findByText(en['noteRestore.titleRestored'])).toBeTruthy();

    await createNoteStore(db, deps).save(7, 'Written in the dashboard again');
    await createNoteVersionStore(db, deps).saveFromPage(7, 'Changed on github.com again');

    expect(await screen.findByText('Written in the dashboard again')).toBeTruthy();
    expect(screen.getByText(en['noteRestore.title'])).toBeTruthy();
    expect(screen.queryByText(en['noteRestore.titleRestored'])).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });
});
