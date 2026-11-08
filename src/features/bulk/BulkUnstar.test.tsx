import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  BulkPane,
  barButton,
  bulkStatus,
  bulkStatusText,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { testClient } from '../../../tests/support/github-client';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { WRITE_THROTTLE_KEY, createWriteThrottle } from '@/features/github-api/write-throttle';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { createTranslator } from '@/shared/i18n/translate';
import { ok } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { manualClock } from '@/shared/time/clock';
import { StarRunReport } from './StarRunDialog';

// T6.13 (UI), T6.08, D49, G2, A9: unstar asks first, with the number of repositories; it offers
// "keep them saved in the extension" (the default) or "remove", always says that the repositories
// may leave GitHub Lists and that an undo gives a new star date, and how long it takes in the write
// bucket every GitHub write shares. Without the Starring write permission the action is disabled,
// with one line saying why. The run shows its progress, can be cancelled, and reports what it did;
// its undo stars the repositories again through the same progress. The report says plainly what
// changed on GitHub but could not be recorded in this browser. The wait between two writes is the page's (a test
// wait here, so no run takes real seconds), and a test can hold it to see a run halfway. From
// T7.23 the writes take their slots from the write bucket every GitHub write shares; the page's
// bucket here runs on a clock that only the page's wait moves.

const db = getDb();
const t = createTranslator('en');

let writes: readonly string[] = [];
let waits: readonly number[] = [];
let holding = false;
let held: readonly (() => void)[] = [];

const bucketClock = manualClock(Date.parse('2026-11-03T12:00:00Z'));

/**
 * The page's wait for a slot of the write bucket: recorded, moving the bucket's clock, and held
 * while `holding` until release().
 */
function testWait(ms: number): Promise<void> {
  waits = [...waits, ms];
  bucketClock.advance(ms);
  return holding
    ? new Promise((resolve) => {
        held = [...held, resolve];
      })
    : Promise.resolve();
}

function release(): void {
  holding = false;
  held.forEach((resolve) => {
    resolve();
  });
  held = [];
}

const GITHUB = {
  // T7.23: the star writes go through the write client of the stored token. The read client has
  // no token here, so a write sent through it would fail.
  rest: () => Promise.resolve(null),
  write: () => Promise.resolve(testClient()),
  graphql: () => Promise.resolve(null),
  wait: testWait,
  throttle: createWriteThrottle({ clock: bucketClock, wait: testWait }),
};

function starredEndpoint(): void {
  const answer = (method: string) => (info: { readonly params: Record<string, unknown> }) => {
    writes = [...writes, `${method} ${String(info.params.owner)}/${String(info.params.repo)}`];
    return new HttpResponse(null, { status: 204 });
  };
  server.use(
    http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
    http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
  );
}

async function starredIds(): Promise<readonly number[]> {
  return (await db.repos.toArray()).filter((repo) => repo.sources.starred).map((repo) => repo.id);
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
  writes = [];
  waits = [];
  holding = false;
  held = [];
  starredEndpoint();
});

describe('unstar without the Starring write permission', () => {
  it('is disabled, and one line says why', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} github={GITHUB} />);
    selectRepo(1);

    const unstar = barButton(en['bulk.action.unstar']);
    expect(unstar.getAttribute('aria-disabled')).toBe('true');
    const why = document.getElementById(unstar.getAttribute('aria-describedby') ?? '');
    expect(why?.textContent).toBe(en['bulk.unstar.needsPermission']);
    fireEvent.click(unstar);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('unstar with the Starring write permission', () => {
  it('asks first with the number, keeps them saved by default, and warns', async () => {
    const views = await seedViews(db, 3);
    renderIn('en', <BulkPane db={db} views={views} github={GITHUB} canWriteStars />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.unstar']));

    const confirm = dialogNamed('Unstar 2 repositories on GitHub?');
    const keep = within(confirm).getByRole<HTMLInputElement>('radio', {
      name: en['bulk.unstar.keep'],
    });
    expect(keep.checked).toBe(true);
    expect(
      within(confirm).getByText('2 repositories will stay saved in the extension.'),
    ).toBeDefined();
    expect(within(confirm).getByText(en['bulk.warning.unstarMayLeaveLists'])).toBeDefined();
    expect(within(confirm).getByText(en['bulk.warning.unstarResetsStarDate'])).toBeDefined();
    // The shared write bucket (T7.23): a second for each, the last one's included.
    expect(
      await within(confirm).findByText(t('bulk.unstar.estimate', { duration: '2 seconds' })),
    ).toBeDefined();

    fireEvent.click(within(confirm).getByRole('radio', { name: en['bulk.unstar.remove'] }));
    expect(
      within(confirm).getByText(
        '2 repositories will leave your library. Their tags, notes and links stay.',
      ),
    ).toBeDefined();
    expect(within(confirm).getByRole('button', { name: 'Unstar 2 repositories' })).toBeDefined();
    expect(writes).toEqual([]);
  });

  it('estimates the time from the write bucket that every GitHub write shares', async () => {
    // Another writer (an owner import) met a secondary limit: every writer waits five minutes.
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: {
        v: 1,
        grants: [bucketClock.now() - 1000],
        pausedUntil: bucketClock.now() + 5 * 60_000,
        strikes: 1,
      },
    });
    const views = await seedViews(db, 3);
    renderIn('en', <BulkPane db={db} views={views} github={GITHUB} canWriteStars />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.unstar']));

    const confirm = dialogNamed('Unstar 2 repositories on GitHub?');
    expect(
      await within(confirm).findByText(t('bulk.unstar.estimate', { duration: '5 minutes' })),
    ).toBeDefined();
    expect(within(confirm).queryByText(en['bulk.unstar.hourly'])).toBeNull();
    expect(writes).toEqual([]);
  });

  it('estimates by the same rules on an empty bucket when the stored budget cannot be read', async () => {
    const broken = {
      ...GITHUB,
      throttle: {
        ...GITHUB.throttle,
        estimateWaitMs: () => Promise.reject(new Error('The storage is gone.')),
      },
    };
    const views = await seedViews(db, 3);
    renderIn('en', <BulkPane db={db} views={views} github={broken} canWriteStars />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.unstar']));

    const confirm = dialogNamed('Unstar 2 repositories on GitHub?');
    expect(
      await within(confirm).findByText(t('bulk.unstar.estimate', { duration: '2 seconds' })),
    ).toBeDefined();
  });

  it('unstars keeping them saved, reports it, and the undo stars them again', async () => {
    const views = await seedViews(db, 3);
    renderIn('en', <BulkPane db={db} views={views} github={GITHUB} canWriteStars />);
    selectRepo(1);
    selectRepo(2);
    fireEvent.click(barButton(en['bulk.action.unstar']));
    fireEvent.click(
      within(dialogNamed('Unstar 2 repositories on GitHub?')).getByRole('button', {
        name: 'Unstar 2 repositories',
      }),
    );

    const run = dialogNamed(en['bulk.run.title.unstar']);
    expect(
      await within(run).findByText('Unstarred 2 repositories.', {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(writes).toEqual(['DELETE example-user/repo-1', 'DELETE example-user/repo-2']);
    expect(await starredIds()).toEqual([3]);
    expect((await db.savedRepos.toArray()).filter(isLive).map((saved) => saved.repoId)).toEqual([
      1, 2,
    ]);
    // One wait between the two writes, a second, through the page's bucket (T7.23).
    expect(waits).toEqual([1000]);
    fireEvent.click(within(run).getByRole('button', { name: en['bulk.run.close'] }));
    expect(bulkStatusText()).toContain('Unstarred 2 repositories on GitHub');

    holding = true;
    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));
    const restar = dialogNamed(en['bulk.run.title.restar']);
    // The undo counts too, from its start. One bucket for every GitHub write (T7.23): it is held
    // before its first write, a second after the run's last one, and sends nothing meanwhile.
    expect(await within(restar).findByText('0 of 2 done')).toBeDefined();
    await waitFor(() => {
      expect(held).toHaveLength(1);
    });
    expect(writes).toHaveLength(2);
    release();
    expect(
      await within(restar).findByText('Starred 2 repositories again.', {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(writes.slice(2)).toEqual(['PUT example-user/repo-1', 'PUT example-user/repo-2']);
    expect(waits).toEqual([1000, 1000, 1000]);
    expect(await starredIds()).toEqual([1, 2, 3]);
    expect((await db.savedRepos.toArray()).filter(isLive)).toEqual([]);
  }, 15_000);

  it('stops before the next repository on Cancel, and says what was not tried', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} github={GITHUB} canWriteStars />);
    selectRepo(1);
    selectRepo(2);
    fireEvent.click(barButton(en['bulk.action.unstar']));
    holding = true;
    fireEvent.click(
      within(dialogNamed('Unstar 2 repositories on GitHub?')).getByRole('button', {
        name: 'Unstar 2 repositories',
      }),
    );

    const run = dialogNamed(en['bulk.run.title.unstar']);
    await within(run).findByText('1 of 2 done');
    // Held in the wait before the second write: Cancel stops it there.
    await waitFor(() => {
      expect(held).toHaveLength(1);
    });
    fireEvent.click(within(run).getByRole('button', { name: en['bulk.cancel'] }));

    expect(
      await within(run).findByText(en['bulk.report.cancelled'], {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(within(run).getByText('Unstarred 1 repository.')).toBeDefined();
    expect(within(run).getByText('1 was not tried.')).toBeDefined();
    expect(writes).toEqual(['DELETE example-user/repo-1']);
  }, 15_000);
});

describe('the report of a run', () => {
  const names = new Map([
    [1, 'example-org/one'],
    [2, 'example-org/two'],
  ]);

  it('offers to record what an undo starred again but could not record here (review M2)', () => {
    const onRecord = vi.fn();
    renderIn(
      'en',
      <StarRunReport
        mode="restar"
        onRecord={onRecord}
        nameOf={(id) => names.get(id) ?? ''}
        result={ok({
          restarred: [],
          unrecorded: [1],
          failed: [],
          stale: [],
          notAttempted: [],
          stoppedBy: null,
          cancelled: false,
        })}
      />,
    );

    expect(plain(screen.getByText(/^Starred again on GitHub but not recorded/u).textContent)).toBe(
      'Starred again on GitHub but not recorded in this browser: 1 repository. It stays in the undo entry until it is recorded here.',
    );
    expect(screen.getByText('example-org/one')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['bulk.report.record'] }));
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it('names what changed on GitHub but not here, what failed and why it stopped', () => {
    const onRecord = vi.fn();
    renderIn(
      'en',
      <StarRunReport
        mode="unstar"
        keepSaved
        onRecord={onRecord}
        nameOf={(id) => names.get(id) ?? ''}
        result={ok({
          entryId: 'entry-1',
          done: [],
          unrecorded: [1],
          notStarred: [],
          failed: [
            {
              repoId: 2,
              fullName: 'example-org/two',
              failure: { messageKey: 'errors.bulk.unstarFailed', params: { status: 422 } },
            },
          ],
          notAttempted: [3, 4],
          stoppedBy: { messageKey: 'errors.userData.storage' },
          cancelled: false,
        })}
      />,
    );

    // Review M2: outside Undo, and a keep-as-saved run offers to save them in the extension.
    expect(plain(screen.getByText(/^Unstarred on GitHub but not recorded/u).textContent)).toBe(
      'Unstarred on GitHub but not recorded in this browser: 1 repository. It is outside Undo, and the next sync takes it out of the library unless it is saved here.',
    );
    expect(screen.getByText('example-org/one')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['bulk.report.record.keep'] }));
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(screen.getByText('1 could not be changed:')).toBeDefined();
    // The name is a string parameter, so t() wraps it in bidi isolates (plain() drops them).
    expect(plain(screen.getByText(/example-org\/two.?:/u).textContent)).toBe(
      'example-org/two: GitHub could not unstar this repository (HTTP 422).',
    );
    expect(screen.getByText('2 were not tried.')).toBeDefined();
    expect(plain(screen.getByText(/^Stopped:/u).textContent)).toBe(
      `Stopped: ${en['errors.userData.storage']}`,
    );
  });
});
