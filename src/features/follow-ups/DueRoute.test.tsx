import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';

// T5.07 (Main.dc.html, "Views"): the sidebar's follow-up entry counts the repositories with a
// follow-up date and shows how many are overdue on the danger fill; it opens the follow-up view at
// #/due, where it is the pressed view. The overdue filter of the library narrows the list, and a
// card shows its follow-up date. The dates are days away from "now", so any zone reads them alike.
const NOW = Date.parse('2026-11-03T10:00:00Z');
const DAY = 24 * 60 * 60_000;

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderAt(hash: string) {
  window.history.replaceState(null, '', hash);
  return renderIn(
    'en',
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
}

async function dueEntry(): Promise<HTMLElement> {
  const entry = await screen.findByRole('button', { name: /^Follow-up/u });
  await waitFor(() => {
    expect(plain(entry.textContent)).toBe('Follow-up1 overdue2');
  });
  return entry;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.folders, db.folderItems, db.followUps].map((t) =>
      t.clear(),
    ),
  );
  await createRepoStore(db).putMany([1, 2, 3, 4, 5].map((id) => storedRepo(id)));
  const stores = createUserStores(db);
  await stores.followUps.set(1, { dueAt: NOW - 3 * DAY, reason: 'Check v2' });
  await stores.followUps.set(2, { dueAt: NOW + 30 * DAY });
});

describe('the follow-up view in the dashboard', () => {
  it('counts the follow-ups in the sidebar and opens the view from there', async () => {
    renderAt('#/');
    const entry = await dueEntry();
    expect(entry.getAttribute('aria-pressed')).toBe('false');
    expect(within(entry).getByText('1 overdue').className).toMatch(/bg-danger/u);

    fireEvent.click(entry);

    expect(window.location.hash).toBe('#/due');
    expect(await screen.findByRole('heading', { level: 1, name: en['due.title'] })).toBeDefined();
    expect((await dueEntry()).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^All/u }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    const overdue = screen.getByRole('region', { name: en['due.group.overdue'] });
    expect(within(overdue).getByText('Check v2')).toBeDefined();
  });

  it('filters the library to the overdue follow-ups, each card with its date', async () => {
    renderAt('#/?due=overdue');

    const grid = await screen.findByRole('list', { name: en['grid.label'] });
    await waitFor(() => {
      expect(within(grid).getAllByRole('article')).toHaveLength(1);
    });
    const card = within(grid).getByRole('article');
    expect(plain(card.querySelector('[data-follow-up] .sr-only')?.textContent)).toBe(
      'Follow-up: 3 days overdue',
    );
  });
});
