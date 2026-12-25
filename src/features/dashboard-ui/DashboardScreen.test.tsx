import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { statusOf } from '../../../tests/support/forks';
import { tag, tagging } from '../../../tests/support/sync-data';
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

  // D63: the library builds its views with the fork tags setting, so a search for a tag of the
  // original finds the user's own fork only while the setting is on.
  it.each([
    [true, ['example-org/catalog', 'example-user/catalog']],
    [false, ['example-org/catalog']],
  ] as const)(
    'finds an own fork by a tag of its original when the setting is %s',
    async (on, names) => {
      window.history.replaceState(null, '', '#/?q=drawing');
      await createRepoStore(getDb()).putMany([
        storedRepo(3, {
          fullName: 'example-user/catalog',
          isFork: true,
          sources: { starred: false, owned: true },
        }),
      ]);
      const userData = indexUserData({
        tags: [tag('tag-drawing', 'Drawing')],
        repoTags: [tagging(1, 'tag-drawing')],
        forkStatus: [
          statusOf(3, {
            fullName: 'example-user/catalog',
            parentFullName: 'example-org/catalog',
            parentKey: 'example-org/catalog',
          }),
        ],
      });

      renderIn('en', <DashboardScreen {...screenProps()} userData={userData} forkTags={on} />);

      await waitFor(() => {
        expect(cardNames().toSorted()).toEqual(names);
      });
    },
  );

  // Code review LOW-8 (D63): the setting changes a library that is already open, both ways.
  it('follows the fork tags setting in a mounted library, off and on again', async () => {
    window.history.replaceState(null, '', '#/?q=drawing');
    await createRepoStore(getDb()).putMany([
      storedRepo(3, {
        fullName: 'example-user/catalog',
        isFork: true,
        sources: { starred: false, owned: true },
      }),
    ]);
    const userData = indexUserData({
      tags: [tag('tag-drawing', 'Drawing')],
      repoTags: [tagging(1, 'tag-drawing')],
      forkStatus: [
        statusOf(3, {
          fullName: 'example-user/catalog',
          parentFullName: 'example-org/catalog',
          parentKey: 'example-org/catalog',
        }),
      ],
    });
    const props = { ...screenProps(), userData };
    const both = ['example-org/catalog', 'example-user/catalog'];
    const { rerender } = renderIn('en', <DashboardScreen {...props} forkTags />);
    await waitFor(() => {
      expect(cardNames().toSorted()).toEqual(both);
    });

    rerender(<DashboardScreen {...props} forkTags={false} />);
    await waitFor(() => {
      expect(cardNames()).toEqual(['example-org/catalog']);
    });

    rerender(<DashboardScreen {...props} forkTags />);
    await waitFor(() => {
      expect(cardNames().toSorted()).toEqual(both);
    });
  });

  // D63: the details of an own fork open its original's, and the original's open the fork's.
  it('opens the original from the details of its fork, and the fork from the original', async () => {
    window.history.replaceState(null, '', '#/');
    await createRepoStore(getDb()).putMany([
      storedRepo(3, {
        fullName: 'example-user/catalog',
        isFork: true,
        sources: { starred: false, owned: true },
      }),
    ]);
    const userData = indexUserData({
      forkStatus: [
        statusOf(3, {
          fullName: 'example-user/catalog',
          parentFullName: 'example-org/catalog',
          parentKey: 'example-org/catalog',
        }),
      ],
    });
    renderIn('en', <DashboardScreen {...screenProps()} userData={userData} forkTags />);
    const openName = async () =>
      plain(
        within(await screen.findByRole('complementary', { name: en['details.label'] })).getByRole(
          'heading',
          { level: 2 },
        ).textContent,
      );

    fireEvent.click(await screen.findByRole('button', { name: /example-user\/catalog/ }));
    expect(await openName()).toBe('example-user/catalog');
    fireEvent.click(screen.getByRole('button', { name: en['fork.openOriginal'] }));
    await waitFor(async () => {
      expect(await openName()).toBe('example-org/catalog');
    });
    fireEvent.click(screen.getByRole('button', { name: en['fork.openFork'] }));
    await waitFor(async () => {
      expect(await openName()).toBe('example-user/catalog');
    });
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
