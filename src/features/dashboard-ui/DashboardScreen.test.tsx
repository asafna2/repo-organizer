import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { USER_NOW_ISO, TEST_DEVICE } from '../../../tests/support/user-data';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { EMPTY_USER_DATA, indexUserData } from '@/features/search/repo-view';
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

// The folder tree of Phase 4 comes from the same read as the Phase 3 user data. Until the first
// read the screen gets EMPTY_USER_DATA, and a folder route or the triage queue waits; when the
// read fails it stays empty, so the route says so instead of loading forever.
describe('DashboardScreen and a failed user data read on the folder routes', () => {
  it('says so on a folder route instead of loading or calling the folder missing', async () => {
    window.history.replaceState(null, '', '#/folders/folder-1');
    renderIn(
      'en',
      <DashboardScreen {...screenProps()} userData={EMPTY_USER_DATA} userDataFailed />,
    );

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.userData.read']);
    expect(screen.queryByText(en['folders.loading'])).toBeNull();
    expect(screen.queryByText(en['folders.missing.title'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['folders.missing.back'] }));
    expect(window.location.hash).toBe('#/');
  });

  it('says so in the triage queue instead of loading', async () => {
    window.history.replaceState(null, '', '#/unsorted');
    renderIn(
      'en',
      <DashboardScreen {...screenProps()} userData={EMPTY_USER_DATA} userDataFailed />,
    );

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.userData.read']);
    expect(screen.queryByText(en['empty.loading'])).toBeNull();
  });

  it('still waits on both routes while the first read has not come', async () => {
    window.history.replaceState(null, '', '#/folders/folder-1');
    const { unmount } = renderIn(
      'en',
      <DashboardScreen {...screenProps()} userData={EMPTY_USER_DATA} />,
    );
    expect(await screen.findByText(en['folders.loading'])).toBeDefined();
    unmount();

    window.history.replaceState(null, '', '#/unsorted');
    renderIn('en', <DashboardScreen {...screenProps()} userData={EMPTY_USER_DATA} />);
    expect(await screen.findByText(en['empty.loading'])).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
