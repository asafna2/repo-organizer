import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { syncStatus } from '../../../tests/support/background';
import { plain, renderIn } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncProgress } from '@/features/corpus/sync-progress';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { getDb } from '@/shared/db/db';
import { SyncStep } from './onboarding-steps';

// Try-out 2026-11-08: after the first sync the step said only "Synced just now" with a check, so
// the user could not tell what came in. Once the sync is done it says how many stars and how many
// of the user's own repositories the library holds (the sidebar's counts: still on GitHub).

const DONE_AT = '2026-11-08T09:00:00.000Z';

function state(fields: Partial<SyncStatusState> = {}): SyncStatusState {
  return {
    progress: null,
    status: syncStatus({
      starred: { lastSuccessAt: DONE_AT },
      owned: { lastSuccessAt: DONE_AT },
    }),
    error: null,
    authFailed: false,
    start: vi.fn(),
    cancel: vi.fn(),
    ...fields,
  };
}

const RUNNING: SyncProgress = {
  phase: 'running',
  kind: 'full',
  source: 'owned',
  pages: 1,
  items: 30,
  startedAt: DONE_AT,
  updatedAt: DONE_AT,
  error: null,
  retryAt: null,
};

/** The line of what came in, or null. */
function resultLine(): string | null {
  const line = screen.queryByText(/^(Now in your library|בספרייה עכשיו)/u);
  return line === null ? null : plain(line.textContent);
}

beforeEach(async () => {
  await getDb().repos.clear();
  // Starred: 1, 2 and 4 (4 is also the user's own); owned: 3 and 4; 5 is gone from GitHub.
  await createRepoStore(getDb()).putMany([
    storedRepo(1),
    storedRepo(2),
    storedRepo(3, { sources: { starred: false, owned: true }, starredAt: null }),
    storedRepo(4, { sources: { starred: true, owned: true } }),
    storedRepo(5, { status: 'gone', goneAt: DONE_AT }),
  ]);
});

describe('SyncStep', () => {
  it('says how many stars and own repos came in once the first sync is done', async () => {
    renderIn('en', <SyncStep onDone={vi.fn()} sync={state()} />);

    await waitFor(() => {
      expect(resultLine()).toBe('Now in your library: 3 stars and 2 of your own repos');
    });
  });

  it('says it in Hebrew', async () => {
    renderIn('he', <SyncStep onDone={vi.fn()} sync={state()} />);

    await waitFor(() => {
      expect(resultLine()).toBe('בספרייה עכשיו: 3 כוכבים ו-2 ריפוזיטוריז שלך');
    });
  });

  it('says one of each in the singular', async () => {
    await getDb().repos.clear();
    await createRepoStore(getDb()).putMany([
      storedRepo(1),
      storedRepo(3, { sources: { starred: false, owned: true }, starredAt: null }),
    ]);
    renderIn('he', <SyncStep onDone={vi.fn()} sync={state()} />);

    await waitFor(() => {
      expect(resultLine()).toBe('בספרייה עכשיו: כוכב אחד וריפו אחד שלך');
    });
  });

  it('says nothing of the counts while the sync runs or before any sync finished', async () => {
    const { unmount } = renderIn(
      'en',
      <SyncStep onDone={vi.fn()} sync={state({ progress: RUNNING })} />,
    );
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(resultLine()).toBeNull();
    unmount();

    renderIn('en', <SyncStep onDone={vi.fn()} sync={state({ status: syncStatus() })} />);
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(resultLine()).toBeNull();
  });
});
