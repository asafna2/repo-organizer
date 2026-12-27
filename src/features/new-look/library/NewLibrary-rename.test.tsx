// Round 29 (S18, 2026-12-27): in the new look, the head of a tag's view is today's, in the bridge,
// and renames the tag; a name another tag has merges the two, after which the shelf and the view
// follow to that tag, with Undo.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import {
  cleanLibraryPage,
  connectAccount as connect,
  openNewLibrary,
  prepareLibraryPage,
} from '../../../../tests/support/new-look-library';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';

async function openLibrary(): Promise<void> {
  await connect();
  await createRepoStore(getDb()).putMany([storedRepo(1), storedRepo(2), storedRepo(3)]);
  await openNewLibrary(3);
}

beforeEach(prepareLibraryPage);

afterEach(cleanLibraryPage);

describe('renaming a tag in the new look', () => {
  it('renames a tag from the head of its view, and merges it into a tag of that name', async () => {
    const stamp = { updatedAt: '2026-12-01T09:00:00.000Z', deletedAt: null, deviceId: 'd' };
    await getDb().tags.bulkPut([
      { id: 'typo', name: 'אוטמציה', normalized: 'אוטמציה', color: null, ...stamp },
      { id: 'right', name: 'אוטומציה', normalized: 'אוטומציה', color: null, ...stamp },
    ]);
    await getDb().repoTags.bulkPut([
      { repoId: 1, tagId: 'typo', origin: 'manual' as const, ...stamp },
      { repoId: 2, tagId: 'typo', origin: 'manual' as const, ...stamp },
      { repoId: 3, tagId: 'right', origin: 'manual' as const, ...stamp },
    ]);
    await openLibrary();
    const shelf = within(screen.getByRole('main')).getByRole('region', {
      name: he['tags.sidebar.title'],
    });
    const group = await within(shelf).findByRole('toolbar', { name: he['look.shelf.group'] });
    fireEvent.click(within(group).getByRole('button', { name: /^אוטמציה\s/u }));
    const head = await screen.findByRole('heading', { level: 1, name: /אוטמציה/u });
    expect(head.closest('.rn-bridge')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: he['tags.head.rename'] }));
    const field = screen.getByRole('textbox', { name: /^שם חדש ל-/u });
    fireEvent.change(field, { target: { value: 'אוטומציה' } });
    fireEvent.click(screen.getByRole('button', { name: he['tags.manager.save'] }));
    fireEvent.click(await screen.findByRole('button', { name: /^מיזוג /u }));

    await waitFor(() => {
      expect(window.location.hash).toBe('#/?tags=right');
    });
    await waitFor(() => {
      expect(
        within(group)
          .getByRole('button', { name: /^אוטומציה\s/u })
          .getAttribute('aria-pressed'),
      ).toBe('true');
    });
    // The shelf follows the next read of the library (at most a second later).
    await waitFor(
      () => {
        expect(within(group).queryByRole('button', { name: /^אוטמציה\s/u })).toBeNull();
      },
      { timeout: 3000 },
    );
    expect(screen.getByRole('button', { name: he['bulk.undo'] })).toBeTruthy();
  });
});
