import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { sampleRepo } from '../../../tests/fixtures/repos';
import {
  UI_NOW,
  UI_ZONE,
  fakeReminders,
  renderFollowUps,
} from '../../../tests/support/follow-up-ui';
import { plain } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import type { FollowUp } from '@/shared/db/types';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { quickPickAt } from './due-calc';
import { DueView } from './DueView';

// T5.07, PRD 3.6 (Main.dc.html, "Follow-up"): the follow-up view at #/due, where a click on a
// reminder leads. The open follow-ups in four groups by their fire time (overdue, today, the next
// 7 days, later), soonest first, each with Snooze and Done; a follow-up of a repository missing
// from the library still shows, so its badge can always be cleared. The name opens the details.
const REPOS = [1, 2, 3, 4, 5].map((id) =>
  sampleRepo({ id, fullName: `example-user/repo-${String(id)}` }),
);

function at(repoId: number, iso: string, reason: string | null = null): FollowUp {
  return followUpFixture(repoId, { dueAt: iso, nextFireAt: iso, reason });
}

const FOLLOW_UPS = [
  at(4, '2026-12-03T07:00:00.000Z'),
  at(1, '2026-11-01T07:00:00.000Z', 'Check v2'),
  at(3, '2026-11-06T07:00:00.000Z'),
  at(2, '2026-11-03T15:30:00.000Z'),
  at(99, '2026-11-02T07:00:00.000Z'),
];

function renderView(
  followUps: readonly FollowUp[] = FOLLOW_UPS,
  onOpen = vi.fn(),
  reminders = fakeReminders(),
) {
  const data = indexUserData({ followUps });
  renderFollowUps(
    'en',
    <DueView
      views={buildRepoViews(REPOS, data)}
      followUps={data.followUpsByRepo}
      now={UI_NOW}
      openId={null}
      onOpen={onOpen}
    />,
    reminders,
  );
  return { onOpen, reminders };
}

function group(name: string): HTMLElement {
  return screen.getByRole('region', { name: new RegExp(`^${name}`, 'u') });
}

/** What the status regions say: the view's and the reminder notice's (empty until a request). */
function announced(): string {
  return screen
    .getAllByRole('status')
    .map((region) => plain(region.textContent))
    .filter((text) => text !== '')
    .join(' ');
}

function names(region: HTMLElement): readonly string[] {
  return within(region)
    .getAllByRole('listitem')
    .map((item) => plain(item.querySelector('bdi')?.textContent));
}

beforeEach(async () => {
  // A snooze must be in the future of the store's clock: pin "now" to the test's day.
  vi.useFakeTimers({ now: UI_NOW, toFake: ['Date'] });
  await getDb().followUps.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DueView', () => {
  it('groups the follow-ups by when they fire, soonest first', () => {
    renderView();

    expect(screen.getByRole('heading', { level: 1, name: en['due.title'] })).toBeDefined();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => plain(h.textContent));
    expect(headings.map((text) => text.replace(/\d+$/u, ''))).toEqual([
      en['due.group.overdue'],
      en['due.group.today'],
      en['due.group.week'],
      en['due.group.later'],
    ]);
    expect(names(group(en['due.group.overdue']))).toEqual(['example-user/repo-1', 'Repository 99']);
    expect(names(group(en['due.group.today']))).toEqual(['example-user/repo-2']);
    expect(names(group(en['due.group.week']))).toEqual(['example-user/repo-3']);
    expect(names(group(en['due.group.later']))).toEqual(['example-user/repo-4']);
    expect(within(group(en['due.group.overdue'])).getByText('Check v2')).toBeDefined();
  });

  it('marks only the group of today with the due-today state', () => {
    renderView();

    const today = document.querySelectorAll('[data-due="today"]');
    expect(today.length).toBe(1);
    expect(group(en['due.group.today']).contains(today[0] ?? null)).toBe(true);
  });

  it('opens the details of a repository from its name', () => {
    const { onOpen } = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'example-user/repo-3' }));

    expect(onOpen).toHaveBeenCalledWith(3);
  });

  it('snoozes a follow-up and marks another done, and refreshes the reminders', async () => {
    const stores = createUserStores(getDb());
    await stores.followUps.set(1, { dueAt: Date.parse('2026-11-01T07:00:00Z') });
    await stores.followUps.set(2, { dueAt: Date.parse('2026-11-02T07:00:00Z') });
    const { reminders } = renderView(await stores.followUps.listOpen());
    const overdue = group(en['due.group.overdue']);
    const [first, second] = within(overdue).getAllByRole('listitem');
    if (first === undefined || second === undefined) {
      throw new Error('two overdue items were expected');
    }

    fireEvent.click(within(first).getByRole('button', { name: en['followUps.snooze'] }));
    fireEvent.click(within(first).getByRole('button', { name: en['followUps.pick.tomorrow'] }));
    await waitFor(() => {
      expect(announced()).toBe('example-user/repo-1 snoozed: Tomorrow, 09:00.');
    });
    expect((await getDb().followUps.get(1))?.snoozedUntil).toBe(
      new Date(quickPickAt('tomorrow', UI_NOW, UI_ZONE)).toISOString(),
    );

    fireEvent.click(within(second).getByRole('button', { name: en['followUps.done'] }));
    await waitFor(() => {
      expect(announced()).toBe('example-user/repo-2: follow-up done.');
    });
    expect((await getDb().followUps.get(2))?.status).toBe('done');
    expect(reminders.refresh).toHaveBeenCalledTimes(2);
  });

  it('names the repository in the description of each row action (review L5)', () => {
    renderView();
    const overdue = group(en['due.group.overdue']);

    for (const name of ['example-user/repo-1', 'Repository 99']) {
      const description = (text: string) => plain(text) === name;
      expect(
        within(overdue).getByRole('button', { name: en['followUps.snooze'], description }),
      ).toBeDefined();
      expect(
        within(overdue).getByRole('button', { name: en['followUps.done'], description }),
      ).toBeDefined();
    }
  });

  it('moves the focus to the heading once an edit is written (review L5)', async () => {
    const stores = createUserStores(getDb());
    await stores.followUps.set(1, { dueAt: Date.parse('2026-11-01T07:00:00Z') });
    renderView(await stores.followUps.listOpen());
    const done = screen.getByRole('button', { name: en['followUps.done'] });
    done.focus();

    fireEvent.click(done);

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: en['due.title'] }),
      );
    });
  });

  it('says when there is nothing to come back to, and how reminders arrive', async () => {
    renderView([]);

    expect(screen.getByText(en['due.empty.title'])).toBeDefined();
    expect(await screen.findByText(en['followUps.reminders.badgeOnly'])).toBeDefined();
  });
});
