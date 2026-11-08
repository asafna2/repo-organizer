// Code review M6 (M7): a bulk unstar takes each slot from the write budget every GitHub write
// shares, so it may wait minutes: another writer's rate limit pause, a primary limit's reset, the
// hourly cap after an import. While the next slot is more than ten seconds away, the run says
// that it waits for the write budget and until when, instead of looking hung, and it goes on
// once the slot comes; Cancel still stops it. Code review L-E: the exact words with the clock time,
// and nothing at all for a wait of ten seconds or less.
import { fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  BulkPane,
  barButton,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { createStarRunHarness } from '../../../tests/support/star-run';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { WRITE_THROTTLE_KEY } from '@/features/github-api/write-throttle';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { formatClockTime } from '@/shared/time/clock-time';
import { WAIT_NOTICE_MS } from './unstar-runner';

const db = getDb();
/** Where the harness's bucket clock starts; only its waits move it. */
const START = Date.parse('2026-11-03T12:00:00Z');
const LONG_PAUSE_MS = 180_000;
const WAITING_WORDS = /Waiting for the write budget/u;

/** The waiting line of the run, whatever it says. */
function waitingLine(run: HTMLElement): HTMLElement {
  const line = within(run)
    .getAllByRole('status')
    .find((status) => status.tagName === 'P' && status.classList.contains('font-bold'));
  if (line === undefined) {
    throw new Error('The run has no waiting line.');
  }
  return line;
}

/** The exact words while the run waits for the slot of `until`. */
function waitingFor(until: number): string {
  return `Waiting for the write budget until ${formatClockTime(until, 'en')}.`;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

async function startPausedRun(pauseMs = LONG_PAUSE_MS) {
  const harness = createStarRunHarness();
  await fakeBrowser.storage.local.set({
    [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: START + pauseMs, strikes: 1 },
  });
  const views = await seedViews(db, 1);
  renderIn('en', <BulkPane db={db} views={views} github={harness.github} canWriteStars />);
  selectRepo(1);
  fireEvent.click(barButton(en['bulk.action.unstar']));
  harness.hold();
  fireEvent.click(
    within(dialogNamed('Unstar 1 repository on GitHub?')).getByRole('button', {
      name: 'Unstar 1 repository',
    }),
  );
  return { harness, run: dialogNamed(en['bulk.run.title.unstar']) };
}

describe('a bulk unstar while the write budget is paused', () => {
  it('says it waits for the write budget, until when, and goes on once the slot comes', async () => {
    const { harness, run } = await startPausedRun();

    await waitFor(() => {
      expect(plain(waitingLine(run).textContent)).toBe(waitingFor(START + LONG_PAUSE_MS));
    });
    await waitFor(() => {
      expect(harness.heldCount()).toBe(1);
    });
    harness.release();

    expect(
      await within(run).findByText('Unstarred 1 repository.', {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(within(run).queryByText(WAITING_WORDS)).toBeNull();
    expect(harness.writes()).toEqual(['DELETE example-user/repo-1']);
  }, 15_000);

  it.each([
    ['ten seconds', WAIT_NOTICE_MS],
    ['less', 2_000],
  ])(
    'says nothing of a wait of %s, and goes on',
    async (_label, pauseMs) => {
      const { harness, run } = await startPausedRun(pauseMs);
      await waitFor(() => {
        expect(harness.heldCount()).toBe(1);
      });

      expect(waitingLine(run).textContent).toBe('');
      expect(within(run).queryByText(WAITING_WORDS)).toBeNull();
      harness.release();

      expect(
        await within(run).findByText('Unstarred 1 repository.', {}, { timeout: 5000 }),
      ).toBeDefined();
      expect(harness.writes()).toEqual(['DELETE example-user/repo-1']);
    },
    15_000,
  );

  it('says it waits for a slot just past ten seconds away', async () => {
    const { harness, run } = await startPausedRun(WAIT_NOTICE_MS + 1_000);

    await waitFor(() => {
      expect(plain(waitingLine(run).textContent)).toBe(waitingFor(START + WAIT_NOTICE_MS + 1_000));
    });
    harness.release();
  }, 15_000);

  it('stops on Cancel during the wait, with nothing written', async () => {
    const { harness, run } = await startPausedRun();
    await waitFor(() => {
      expect(plain(waitingLine(run).textContent)).toBe(waitingFor(START + LONG_PAUSE_MS));
    });

    fireEvent.click(within(run).getByRole('button', { name: en['bulk.cancel'] }));

    expect(
      await within(run).findByText(en['bulk.report.cancelled'], {}, { timeout: 5000 }),
    ).toBeDefined();
    expect(harness.writes()).toEqual([]);
    harness.release();
  }, 15_000);
});
