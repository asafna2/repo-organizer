import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground, syncStatus } from '../../../tests/support/background';
import { testClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { SYNC_PROGRESS_KEY, type SyncProgress } from './sync-progress';
import { SyncStatus } from './SyncStatus';

const NOW = Date.parse('2026-11-03T12:00:00Z');
const noClient = () => Promise.resolve(null);

function progress(overrides: Partial<SyncProgress> = {}): SyncProgress {
  return {
    phase: 'running',
    kind: 'full',
    source: 'starred',
    pages: 3,
    items: 300,
    startedAt: '2026-11-03T11:59:00Z',
    updatedAt: '2026-11-03T11:59:30Z',
    error: null,
    retryAt: null,
    ...overrides,
  };
}

/** The visible line of the status, which is not a live region (review M4). */
function statusText(): string {
  const names = [en['sync.label'], he['sync.label']];
  const group = screen.getByRole('group', { name: (name) => names.includes(name) });
  return plain(group.querySelector('p')?.textContent);
}

/** What the live region says: phase changes only. */
function announced(): string {
  return plain(screen.getByRole('status').textContent);
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('SyncStatus', () => {
  it('says when nothing was synced yet', async () => {
    playBackground(defaultAnswers());
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe(en['sync.never']);
    });
  });

  it('says in words when the last sync finished', async () => {
    playBackground(
      defaultAnswers(syncStatus({ starred: { lastSuccessAt: '2026-11-03T11:56:00Z' } })),
    );
    renderIn('he', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe('סונכרן לפני 4 דקות');
    });
  });

  it('shows the progress of a running sync, and stops it on request', async () => {
    const seen = playBackground(defaultAnswers(syncStatus({ running: true })));
    await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress() });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe('Syncing stars: 300 repositories so far');
    });
    fireEvent.click(screen.getByRole('button', { name: en['sync.cancel'] }));

    await waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'sync/cancel', payload: {} });
    });
  });

  it.each([
    [1, 'קוראים את הריפוזיטוריז שלך. נקרא עד עכשיו: ריפו אחד'],
    [2, 'קוראים את הריפוזיטוריז שלך. נקראו עד עכשיו: שני ריפוזיטוריז'],
    [77, 'קוראים את הריפוזיטוריז שלך. נקראו עד עכשיו: 77'],
  ])('says in Hebrew how many of the own repositories were read: %i', async (items, text) => {
    playBackground(defaultAnswers(syncStatus({ running: true })));
    await fakeBrowser.storage.local.set({
      [SYNC_PROGRESS_KEY]: progress({ source: 'owned', items }),
    });
    renderIn('he', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe(text);
    });
  });

  it('says in English how many of the own repositories were read', async () => {
    playBackground(defaultAnswers(syncStatus({ running: true })));
    await fakeBrowser.storage.local.set({
      [SYNC_PROGRESS_KEY]: progress({ source: 'owned', items: 77 }),
    });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe('Reading your repositories. Read so far: 77');
    });
  });

  it.each([
    ['he', he['sync.cancel']],
    ['en', en['sync.cancel']],
  ] as const)(
    'names the stop button and shows its name as a tooltip in %s',
    async (locale, name) => {
      playBackground(defaultAnswers(syncStatus({ running: true })));
      await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress() });
      renderIn(locale, <SyncStatus now={NOW} getClient={noClient} />);

      const stop = await screen.findByRole('button', { name });

      expect(stop.getAttribute('title')).toBe(name);
    },
  );

  it('follows the progress the background writes', async () => {
    playBackground(defaultAnswers());
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);
    await waitFor(() => {
      expect(statusText()).toBe(en['sync.never']);
    });

    await act(async () => {
      await fakeBrowser.storage.local.set({
        [SYNC_PROGRESS_KEY]: progress({ source: 'owned', items: 1 }),
      });
    });

    await waitFor(() => {
      expect(statusText()).toBe('Reading your repositories. Read so far: 1');
    });
  });

  it('shows the failure and when the sync tries again', async () => {
    playBackground(defaultAnswers());
    await fakeBrowser.storage.local.set({
      [SYNC_PROGRESS_KEY]: progress({
        phase: 'error',
        error: 'errors.github.network',
        retryAt: '2026-11-03T12:05:00Z',
      }),
    });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe(`${en['errors.github.network']} Tries again in 5 minutes`);
    });
  });

  it('turns the dot of the new look vermilion after a failed sync, as the line says (review C)', async () => {
    playBackground(defaultAnswers());
    await fakeBrowser.storage.local.set({
      [SYNC_PROGRESS_KEY]: progress({ phase: 'error', error: 'errors.github.network' }),
    });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} variant="new" />);

    await waitFor(() => {
      expect(statusText()).toBe(en['errors.github.network']);
    });
    expect(document.querySelector('.rn-dot')?.className).toBe('rn-dot rn-dot-failed');
  });

  it('turns the dot vermilion when the last run of a source failed', async () => {
    const lastError = {
      code: 'network',
      message: 'errors.github.network',
      at: '2026-11-03T11:58:00Z',
    };
    playBackground(defaultAnswers(syncStatus({ owned: { phase: 'error', lastError } })));
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} variant="new" />);

    await waitFor(() => {
      expect(statusText()).toBe(en['errors.github.network']);
    });
    expect(document.querySelector('.rn-dot')?.className).toBe('rn-dot rn-dot-failed');
  });

  it('keeps the dot green after a success', async () => {
    playBackground(
      defaultAnswers(syncStatus({ starred: { lastSuccessAt: '2026-11-03T11:56:00Z' } })),
    );
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} variant="new" />);

    await waitFor(() => {
      expect(statusText()).toBe('Synced 4 minutes ago');
    });
    expect(document.querySelector('.rn-dot')?.className).toBe('rn-dot');
  });

  it('starts a full sync with Sync now', async () => {
    const seen = playBackground(defaultAnswers());
    renderIn('he', <SyncStatus now={NOW} getClient={noClient} />);

    fireEvent.click(await screen.findByRole('button', { name: he['sync.now'] }));

    await waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'sync/start', payload: { mode: 'full' } });
    });
  });

  // Review M4: one announcement when a sync starts and one when it ends, not one per page.
  it('announces the start and the end of a sync, not each page or each minute', async () => {
    playBackground(defaultAnswers());
    await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress() });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);
    await waitFor(() => {
      expect(announced()).toBe('Syncing your repositories…');
    });

    await act(async () => {
      await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress({ items: 400 }) });
    });
    await waitFor(() => {
      expect(statusText()).toBe('Syncing stars: 400 repositories so far');
    });
    expect(announced()).toBe('Syncing your repositories…');

    await act(async () => {
      await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress({ phase: 'idle' }) });
    });
    await waitFor(() => {
      expect(announced()).toBe('The sync ended.');
    });
  });

  // Review M5: a sync stopped halfway is not a finished one.
  it('dates the last sync by its last success, not by a stop', async () => {
    playBackground(
      defaultAnswers(syncStatus({ starred: { lastSuccessAt: '2026-11-03T09:00:00Z' } })),
    );
    await fakeBrowser.storage.local.set({
      [SYNC_PROGRESS_KEY]: progress({ phase: 'idle', updatedAt: '2026-11-03T11:59:30Z' }),
    });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await waitFor(() => {
      expect(statusText()).toBe('Synced 3 hours ago');
    });
  });

  // Review L4: the first read must not overwrite a newer change that arrived before it.
  it('keeps a progress change that arrives before the first read finishes', async () => {
    playBackground(defaultAnswers());
    const firstRead = deferred<Record<string, unknown>>();
    // The overloads of get include callback forms; this test uses the promise form only.
    vi.spyOn(fakeBrowser.storage.local, 'get').mockReturnValueOnce(firstRead.promise as never);
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    await act(async () => {
      await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress({ phase: 'idle' }) });
    });
    await act(async () => {
      firstRead.resolve({ [SYNC_PROGRESS_KEY]: progress() });
      await firstRead.promise;
    });

    await waitFor(() => {
      expect(statusText()).toBe(en['sync.never']);
    });
    expect(screen.getByRole('button', { name: en['sync.now'] })).toBeDefined();
  });

  // Review L5: a refused start does not hide the progress of the syncs that follow.
  it('replaces a refused start with the progress of the next sync', async () => {
    playBackground((message) =>
      message.type === 'sync/start' ? 'errors.messaging.unavailable' : defaultAnswers()(message),
    );
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);
    fireEvent.click(await screen.findByRole('button', { name: en['sync.now'] }));
    await waitFor(() => {
      expect(statusText()).toBe(en['errors.messaging.unavailable']);
    });

    await act(async () => {
      await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress() });
    });

    await waitFor(() => {
      expect(statusText()).toBe('Syncing stars: 300 repositories so far');
    });
  });

  it('says so when a stop is refused', async () => {
    playBackground((message) =>
      message.type === 'sync/cancel'
        ? 'errors.messaging.unavailable'
        : defaultAnswers(syncStatus({ running: true }))(message),
    );
    await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: progress() });
    renderIn('en', <SyncStatus now={NOW} getClient={noClient} />);

    fireEvent.click(await screen.findByRole('button', { name: en['sync.cancel'] }));

    await waitFor(() => {
      expect(statusText()).toBe(en['errors.messaging.unavailable']);
    });
  });

  it('shows how much of the hourly API budget is free', async () => {
    playBackground(defaultAnswers());
    server.use(
      http.get(`${TEST_API}/rate_limit`, () =>
        HttpResponse.json({ resources: { core: { limit: 5000, remaining: 4950, reset: 1 } } }),
      ),
    );
    const getClient = vi.fn(() => Promise.resolve(testClient()));
    renderIn('en', <SyncStatus now={NOW} getClient={getClient} />);

    expect(plain((await screen.findByText(/^API budget/)).textContent)).toBe(
      'API budget: 99% free',
    );
  });
});
