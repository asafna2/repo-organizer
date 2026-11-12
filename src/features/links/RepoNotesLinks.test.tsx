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
});
