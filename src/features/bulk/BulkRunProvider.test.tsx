import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { planFor } from '../../../tests/support/bulk';
import {
  BulkPane,
  barButton,
  bulkStatusText,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { createStarRunHarness, type StarRunHarness } from '../../../tests/support/star-run';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import type { RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { BulkRunProvider } from './BulkRunProvider';
import { runUnstar } from './unstar-runner';

// Phase 6 UI review H1: a run on GitHub (an unstar, or its undo) belongs to the page, not to the
// part that started it. The page hosts it once, so the run, its progress, Cancel and its report
// stay on screen when the route changes (a reminder click, Back), the status after it is there
// when the library comes back, and the run stops when the page itself goes away, releasing the
// `bulk-stars` lock.

const db = getDb();
let harness: StarRunHarness;

function Page(props: {
  readonly route: 'library' | 'elsewhere';
  readonly views: readonly RepoView[];
}): ReactElement {
  return (
    <BulkRunProvider db={db} canWriteStars github={harness.github}>
      {props.route === 'library' ? (
        <BulkPane db={db} views={props.views} github={harness.github} canWriteStars />
      ) : (
        <main data-testid="elsewhere" />
      )}
    </BulkRunProvider>
  );
}

/** Starts an unstar of repositories 1 and 2, held before its second write. */
async function startHeldUnstar(): Promise<HTMLElement> {
  selectRepo(1);
  selectRepo(2);
  fireEvent.click(barButton(en['bulk.action.unstar']));
  harness.hold();
  fireEvent.click(
    within(dialogNamed('Unstar 2 repositories on GitHub?')).getByRole('button', {
      name: 'Unstar 2 repositories',
    }),
  );
  const run = dialogNamed(en['bulk.run.title.unstar']);
  await within(run).findByText('1 of 2 done');
  await waitFor(() => {
    expect(harness.heldCount()).toBe(1);
  });
  return run;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
  harness = createStarRunHarness();
});

describe('a run on GitHub across route changes', () => {
  it('keeps the run, its progress, Cancel and its report on screen', async () => {
    const views = await seedViews(db, 3);
    const page = renderIn('en', <Page route="library" views={views} />);
    await startHeldUnstar();

    page.rerender(<Page route="elsewhere" views={views} />);
    expect(screen.getByTestId('elsewhere')).toBeDefined();
    const run = dialogNamed(en['bulk.run.title.unstar']);
    expect(within(run).getByText('1 of 2 done')).toBeDefined();
    expect(within(run).getByRole('button', { name: en['bulk.cancel'] })).toBeDefined();

    harness.release();
    expect(
      await within(run).findByText('Unstarred 2 repositories.', {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(harness.writes()).toEqual(['DELETE example-user/repo-1', 'DELETE example-user/repo-2']);
    fireEvent.click(within(run).getByRole('button', { name: en['bulk.run.close'] }));

    // The status of the run is there when the library comes back.
    page.rerender(<Page route="library" views={views} />);
    await waitFor(() => {
      expect(bulkStatusText()).toContain('Unstarred 2 repositories on GitHub');
    });
  }, 15_000);

  it('stops when the page goes away, and releases the lock', async () => {
    const views = await seedViews(db, 3);
    const page = renderIn('en', <Page route="library" views={views} />);
    await startHeldUnstar();

    page.unmount();
    harness.release();
    // Give the stopped run time to settle: no further write goes out.
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(harness.writes()).toEqual(['DELETE example-user/repo-1']);

    const plan = await planFor(db, { kind: 'unstar', keepSaved: true }, [3]);
    await waitFor(async () => {
      const next = await runUnstar(db, plan, {
        meta: uiSyncMeta(db),
        client: harness.github.rest,
        canWriteStars: true,
        wait: () => Promise.resolve(),
      });
      expect(next.success).toBe(true);
    });
  }, 15_000);
});
