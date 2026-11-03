import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { USER_NOW_ISO, TEST_DEVICE } from '../../../tests/support/user-data';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { indexUserData } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { DashboardScreen } from './DashboardScreen';

// The library screen builds its views from the stored repositories and, when it is given one, the
// Phase 3 user data index (buildRepoViews(repos, data)), so tags, notes, links and saves can flow
// into search and filters once their UI arrives. Without it, the Phase 2 views are unchanged.
const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

const withNote = indexUserData({
  notes: [
    {
      repoId: 2,
      body: 'Seeds for the orchard',
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    },
  ],
});

function cardNames(): readonly string[] {
  return within(screen.getByRole('list', { name: en['grid.label'] }))
    .getAllByRole('heading')
    .map((heading) => plain(heading.textContent));
}

function screenProps() {
  return {
    listMode: 'cards',
    onListModeChange: vi.fn(),
    sync: idleSync,
    now: NOW,
    onNavigate: vi.fn(),
  } as const;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '#/?q=orchard');
  await getDb().repos.clear();
  await createRepoStore(getDb()).putMany([
    storedRepo(1, { fullName: 'example-org/catalog', description: 'A catalog of stars' }),
    storedRepo(2, { fullName: 'example-org/atlas', description: 'Maps and tiles' }),
  ]);
});

describe('DashboardScreen and the Phase 3 user data', () => {
  it('searches the user data it is given, such as a note', async () => {
    renderIn('en', <DashboardScreen {...screenProps()} userData={withNote} />);

    await waitFor(() => {
      expect(cardNames()).toEqual(['example-org/atlas']);
    });
  });

  it('keeps the Phase 2 views without user data', async () => {
    renderIn('en', <DashboardScreen {...screenProps()} />);

    expect(await screen.findByText(en['empty.title'])).toBeDefined();
    expect(screen.queryByRole('list', { name: en['grid.label'] })).toBeNull();
  });

  // Review M4: a failed read of the user data is said, not shown as a library without any.
  it('says so when the user data could not be read', async () => {
    renderIn('en', <DashboardScreen {...screenProps()} userDataFailed />);

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.userData.read']);
  });
});
