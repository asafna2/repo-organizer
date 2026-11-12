import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { createLinkStore, type LinkStore } from './link-store';
import { RepoNotesLinks } from './RepoNotesLinks';

// Code review P-L5: the other reads of the popup say "Reading…" while they come; the links part of
// "Notes and links" says so too, instead of a heading with nothing under it.

describe('RepoNotesLinks', () => {
  it('says the links are being read while they come', () => {
    const store: LinkStore = {
      ...createLinkStore(getDb()),
      listByOwner: () => new Promise<never>(() => undefined),
    };

    renderIn('he', <RepoNotesLinks repoId={1} note={null} store={store} />);

    expect(screen.getByRole('status').textContent).toBe(he['popup.repo.readingLinks']);
    expect(screen.queryByText(he['popup.repo.noLinks'])).toBeNull();
  });

  // Code review P-L8 (d): a read of the links that fails says so as an alert, in place of the
  // "Reading the links…" line, and claims no "No links yet".
  it('says so when the links cannot be read', async () => {
    const store: LinkStore = {
      ...createLinkStore(getDb()),
      listByOwner: () => Promise.reject(new Error('The database refused the read.')),
    };

    renderIn('he', <RepoNotesLinks repoId={1} note={null} store={store} />);

    expect((await screen.findByRole('alert')).textContent).toBe(he['errors.links.read']);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(he['popup.repo.noLinks'])).toBeNull();
  });
});
