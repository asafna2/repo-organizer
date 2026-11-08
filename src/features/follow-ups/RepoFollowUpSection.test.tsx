import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import {
  UI_NOW,
  UI_ZONE,
  fakeReminders,
  renderFollowUps,
} from '../../../tests/support/follow-up-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { RepoDetails } from '@/features/dashboard-ui/RepoDetails';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { quickPickAt } from './due-calc';
import { FollowUpServicesProvider } from './follow-up-services';
import { RepoFollowUpSection } from './RepoFollowUpSection';

// T5.07 (Main.dc.html, "Follow-up" in the details pane), after the folders section: the open
// follow-up with how it reads and its reason, Done, Snooze (the quick picks) and Remove; without
// one, the question of when to come back. The picker sets or changes the date. Every edit
// refreshes the reminders and is announced in a status region that stays on the page.
const OVERDUE = Date.parse('2026-11-01T07:00:00Z');

async function viewWithFollowUp(): Promise<RepoView> {
  await createUserStores(getDb()).followUps.set(7, { dueAt: OVERDUE, reason: 'Check v2' });
  const followUp = await getDb().followUps.get(7);
  const followUps = followUp === undefined ? [] : [followUp];
  return toRepoView(sampleRepo({ id: 7 }), indexUserData({ followUps }));
}

function status(): string {
  const regions = screen.getAllByRole('status');
  return regions.map((region) => plain(region.textContent)).join(' ');
}

beforeEach(async () => {
  // A snooze must be in the future of the store's clock: pin "now" to the test's day.
  vi.useFakeTimers({ now: UI_NOW, toFake: ['Date'] });
  await getDb().followUps.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RepoFollowUpSection', () => {
  it('shows the open follow-up, and marks it done', async () => {
    const reminders = fakeReminders();
    const repo = await viewWithFollowUp();
    renderFollowUps('en', <RepoFollowUpSection repo={repo} now={UI_NOW} />, reminders);

    const section = screen.getByRole('region', { name: en['followUps.section.title'] });
    expect(within(section).getByText('2 days overdue')).toBeDefined();
    expect(within(section).getByText('Check v2')).toBeDefined();
    fireEvent.click(within(section).getByRole('button', { name: en['followUps.done'] }));

    await waitFor(() => {
      expect(status()).toContain(en['followUps.announce.done']);
    });
    expect((await getDb().followUps.get(7))?.status).toBe('done');
    expect(reminders.refresh).toHaveBeenCalledOnce();
  });

  it('snoozes it to a quick pick', async () => {
    const repo = await viewWithFollowUp();
    renderFollowUps('en', <RepoFollowUpSection repo={repo} now={UI_NOW} />);

    const snooze = screen.getByRole('button', { name: en['followUps.snooze'] });
    expect(snooze.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(snooze);
    expect(snooze.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('group', { name: en['followUps.snooze.label'] });
    fireEvent.click(within(menu).getByRole('button', { name: en['followUps.pick.inWeek'] }));

    await waitFor(() => {
      expect(status()).toContain('Snoozed: In 7 days, 09:00.');
    });
    const stored = await getDb().followUps.get(7);
    expect(stored?.snoozedUntil).toBe(
      new Date(quickPickAt('inWeek', UI_NOW, UI_ZONE)).toISOString(),
    );
  });

  it('removes the date', async () => {
    const repo = await viewWithFollowUp();
    renderFollowUps('en', <RepoFollowUpSection repo={repo} now={UI_NOW} />);

    fireEvent.click(screen.getByRole('button', { name: en['followUps.remove'] }));

    await waitFor(() => {
      expect(status()).toContain(en['followUps.announce.removed']);
    });
    expect((await getDb().followUps.get(7))?.deletedAt).not.toBeNull();
  });

  it.each([
    ['followUps.done', 'followUps.announce.done'],
    ['followUps.remove', 'followUps.announce.removed'],
  ] as const)(
    'moves the focus to its heading after %s, before the follow-up leaves (review M2)',
    async (action, announced) => {
      const reminders = fakeReminders();
      const tree = (repo: RepoView) => (
        <FollowUpServicesProvider value={{ reminders, timeZone: UI_ZONE }}>
          <RepoFollowUpSection repo={repo} now={UI_NOW} />
        </FollowUpServicesProvider>
      );
      const { rerender } = renderIn('en', tree(await viewWithFollowUp()));
      const button = screen.getByRole('button', { name: en[action] });
      button.focus();

      fireEvent.click(button);
      await waitFor(() => {
        expect(status()).toContain(en[announced]);
      });
      // The live query reads the change back: the open follow-up and its buttons leave.
      rerender(tree(toRepoView(sampleRepo({ id: 7 }))));

      expect(screen.queryByRole('button', { name: en[action] })).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: en['followUps.section.title'] }),
      );
    },
  );

  it('asks when to come back without a follow-up, and sets one', async () => {
    renderFollowUps(
      'en',
      <RepoFollowUpSection repo={toRepoView(sampleRepo({ id: 7 }))} now={UI_NOW} />,
    );

    expect(screen.getByText(en['followUps.section.none'])).toBeDefined();
    expect(screen.queryByRole('button', { name: en['followUps.done'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['followUps.pick.in3Days'] }));

    await waitFor(() => {
      expect(status()).toContain('Follow-up set: In 3 days, 09:00.');
    });
    expect((await getDb().followUps.get(7))?.dueAt).toBe('2026-11-06T07:00:00.000Z');
  });

  it('comes after the folders section in the details pane', () => {
    renderFollowUps(
      'en',
      <RepoDetails repo={toRepoView(sampleRepo({ id: 7 }))} now={UI_NOW} onClose={vi.fn()} />,
    );

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.indexOf(en['followUps.section.title'])).toBeGreaterThan(
      headings.indexOf(en['details.folders']),
    );
    expect(headings.indexOf(en['details.folders'])).toBeGreaterThan(-1);
  });
});
