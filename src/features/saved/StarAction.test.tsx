import { screen, fireEvent, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { testClient, testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  LibraryServicesProvider,
  type GitHubAccess,
} from '@/features/dashboard-ui/library-services';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import {
  WRITE_THROTTLE_KEY,
  createWriteThrottle,
  type WriteThrottle,
} from '@/features/github-api/write-throttle';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { manualClock } from '@/shared/time/clock';
import { formatClockTime } from '@/shared/time/clock-time';
import { StarAction } from './StarAction';

// T3.25, FR-19: a repository saved in the extension can be starred on GitHub from its details
// (PUT /user/starred): then it is starred and its saved state ends. Without Starring write the
// action is disabled, with one line that says why and a way to the token step. A gone repository
// can be saved in the extension; it comes back once GitHub still has it.

let stores: UserStores;

const SAVED: Repo = storedRepo(7, {
  fullName: 'example-org/saved-7',
  ownerLogin: 'example-org',
  sources: { starred: false, owned: false },
  starredAt: null,
});

async function viewOf(id: number): Promise<RepoView> {
  const repo = await getDb().repos.get(id);
  if (repo === undefined) {
    throw new Error('no repo');
  }
  return toRepoView(repo, indexUserData({ savedRepos: await stores.saved.listLive() }));
}

async function renderAction(
  repo: RepoView,
  canWriteStars: boolean,
  write: GitHubAccess['write'] = () => Promise.resolve(testClient()),
  throttle?: WriteThrottle,
) {
  // T7.23: a star goes through the write client; the read client has no token here.
  const github = {
    rest: () => Promise.resolve(null),
    write,
    graphql: () => Promise.resolve(testGraphQLClient()),
    ...(throttle === undefined ? {} : { throttle }),
  };
  renderIn(
    'en',
    <LibraryServicesProvider value={{ stores, vocabulary: [], canWriteStars, github }}>
      <StarAction repo={repo} />
    </LibraryServicesProvider>,
  );
  await Promise.resolve();
}

/** The status region stays on the page (review M4): wait for its text. */
async function saysStatus(text: string): Promise<void> {
  await waitFor(() => {
    expect(plain(screen.getByRole('status').textContent)).toBe(text);
  });
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.repos.clear(), db.savedRepos.clear()]);
  stores = createUserStores(db);
  await db.repos.put(SAVED);
  await stores.saved.save({ repoId: 7, nodeId: 'R_example_7', fullName: 'example-org/saved-7' });
});

describe('StarAction for a saved repository', () => {
  it('is disabled without Starring write, says why and leads to the token step', async () => {
    await renderAction(await viewOf(7), false);

    expect(screen.getByText(en['saved.notice'])).toBeDefined();
    expect(screen.getByRole('button', { name: en['saved.star'] })).toHaveProperty('disabled', true);
    expect(screen.getByText(en['saved.noStarWrite'])).toBeDefined();
    expect(screen.getByRole('link', { name: en['saved.permissions'] }).getAttribute('href')).toBe(
      '#/onboarding/token',
    );
  });

  it('stars it on GitHub, then the repository is starred and no longer saved', async () => {
    let method = '';
    server.use(
      http.put(`${TEST_API}/user/starred/example-org/saved-7`, ({ request }) => {
        method = request.method;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderAction(await viewOf(7), true);
    fireEvent.click(screen.getByRole('button', { name: en['saved.star'] }));

    await saysStatus(en['saved.starredNow']);
    expect(method).toBe('PUT');
    expect(await stores.saved.get(7)).toBeNull();
    const row = await getDb().repos.get(7);
    expect(row?.sources.starred).toBe(true);
    expect(row?.status).toBe('active');
  });

  it('keeps the save when GitHub refuses, and says so', async () => {
    server.use(
      http.put(`${TEST_API}/user/starred/example-org/saved-7`, () =>
        HttpResponse.json({ message: 'Resource not accessible' }, { status: 403 }),
      ),
    );
    await renderAction(await viewOf(7), true);
    fireEvent.click(screen.getByRole('button', { name: en['saved.star'] }));

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'GitHub did not star the repository (status 403). It stays saved in the extension.',
    );
    expect(await stores.saved.get(7)).not.toBeNull();
    expect((await getDb().repos.get(7))?.sources.starred).toBe(false);
  });
});

describe('StarAction for other repositories', () => {
  it('saves a gone repository that GitHub still has, which makes it active again', async () => {
    await stores.saved.remove(7);
    await getDb().repos.put({ ...SAVED, status: 'gone', goneAt: '2026-11-01T00:00:00.000Z' });
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    await renderAction(await viewOf(7), false);

    expect(screen.getByText(en['saved.goneNotice'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['saved.save'] }));

    await saysStatus(en['saved.savedNow']);
    await waitFor(async () => {
      expect((await getDb().repos.get(7))?.status).toBe('active');
    });
    expect(await stores.saved.get(7)).not.toBeNull();
  });

  it('shows nothing for a starred repository', async () => {
    await getDb().repos.put(storedRepo(3));
    await renderAction(await viewOf(3), true);

    expect(screen.queryByRole('button')).toBeNull();
  });
});

// Review M3, M4, M5 and L4: the outcome is announced in a status region that was on the page
// before, and takes the focus; a thrown error ends the busy state with a message; GitHub's
// refusals each have their own message.
describe('StarAction outcomes', () => {
  const star = () => screen.getByRole('button', { name: en['saved.star'] });
  const put = `${TEST_API}/user/starred/example-org/saved-7`;

  it('announces the star in a status region that stays, and moves the focus to it', async () => {
    server.use(http.put(put, () => new HttpResponse(null, { status: 204 })));
    await renderAction(await viewOf(7), true);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    star().focus();
    fireEvent.click(star());

    // The focus moves in an effect after the commit that writes the status, so a busy run can
    // see the text before the focus: wait for both.
    await waitFor(() => {
      expect(plain(status.textContent)).toBe(en['saved.starredNow']);
      expect(document.activeElement).toBe(status);
    });
    expect(screen.getByRole('status')).toBe(status);
  });

  it('ends the busy state with a message when starring throws', async () => {
    await renderAction(await viewOf(7), true, () => Promise.reject(new Error('closed')));
    fireEvent.click(star());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      en['errors.userData.storage'],
    );
    expect(star()).toHaveProperty('disabled', false);
  });

  it('says to connect a token when there is none', async () => {
    await renderAction(await viewOf(7), true, () => Promise.resolve(null));
    fireEvent.click(star());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.saved.noToken']);
  });

  it('says when GitHub cannot be reached', async () => {
    server.use(http.put(put, () => HttpResponse.error()));
    await renderAction(await viewOf(7), true);
    fireEvent.click(star());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.saved.network']);
  });

  it('says when to try again after the rate limit', async () => {
    // Ten minutes ahead, in whole seconds (the header's unit; the client caps far resets).
    const resetAt = Math.ceil((Date.now() + 10 * 60_000) / 1000) * 1000;
    server.use(
      http.put(
        put,
        () =>
          new HttpResponse(null, {
            status: 403,
            headers: {
              'x-ratelimit-remaining': '0',
              'x-ratelimit-reset': String(resetAt / 1000),
            },
          }),
      ),
    );
    await renderAction(await viewOf(7), true);
    fireEvent.click(star());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      `GitHub’s request limit was reached. Try again after ${formatClockTime(resetAt, 'en')}.`,
    );
  });

  it('says when to try again while the writes of the extension are paused (T7.23)', async () => {
    let puts = 0;
    server.use(
      http.put(put, () => {
        puts += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const now = Date.parse('2026-11-04T09:00:00.000Z');
    const pausedUntil = now + 10 * 60_000;
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil, strikes: 1 },
    });
    const throttle = createWriteThrottle({
      clock: manualClock(now),
      wait: () => Promise.resolve(),
    });
    await renderAction(await viewOf(7), true, undefined, throttle);
    fireEvent.click(star());

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      `The extension’s writes to GitHub are paused or at their limit right now. Try again after ${formatClockTime(pausedUntil, 'en')}.`,
    );
    expect(puts).toBe(0);
    expect(await stores.saved.get(7)).not.toBeNull();
  });
});
