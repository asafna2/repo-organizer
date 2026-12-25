import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { UI_NOW, renderFollowUps } from '../../../../tests/support/follow-up-ui';
import { followUp, meta } from '../../../../tests/support/sync-data';
import { plain } from '../../../../tests/support/ui';
import type { CardState } from '@/features/dashboard-ui/grid-props';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { FollowUp } from '@/shared/db/types';
import { he } from '@/shared/i18n/he';
import { DueCard, dueNameSize } from './DueCard';

// D64 (S01, S5): the reminder of today, the grid's first card at double width: the follow-up in
// today's words, its reason, the owner and the name, and three actions on the card itself. Only a
// late follow-up takes the accent; "Change" turns to "Snooze" once the follow-up is due (today's
// rule), and both offer only the quick picks later than it. Each action says what it did, with the
// repository's name, and tells the grid as it is pressed that the card is leaving the first place
// (review A), or that it stays when the write fails. Its actions take the tab order only with the
// card's button, as the quick actions do (review N).
const HOUR = 3_600_000;
/** 14:00 in Jerusalem, two hours after the test's "now". */
const LATER_TODAY = UI_NOW + 2 * HOUR;
/** Two days before "now". */
const LATE = UI_NOW - 50 * HOUR;

async function storedView(dueAt: number, reason: string | null = 'Check v2'): Promise<RepoView> {
  await createUserStores(getDb()).followUps.set(7, { dueAt, reason });
  const stored = await getDb().followUps.get(7);
  return viewOf(stored === undefined ? [] : [stored]);
}

function viewOf(followUps: readonly FollowUp[]): RepoView {
  const repo = sampleRepo({
    id: 7,
    fullName: 'octo-org/atlas',
    ownerLogin: 'octo-org',
    htmlUrl: 'https://github.com/octo-org/atlas',
    language: 'TypeScript',
  });
  return toRepoView(repo, indexUserData({ followUps }));
}

function stateOf(overrides: Partial<CardState> = {}): CardState {
  return {
    current: false,
    selected: false,
    lead: null,
    now: UI_NOW,
    wide: true,
    tabbable: true,
    focusItem: vi.fn(),
    hovered: false,
    ...overrides,
  };
}

function renderCard(repo: RepoView, state: CardState = stateOf()) {
  const onSay = vi.fn<(text: string, failed: boolean) => void>();
  const onLeave = vi.fn<(id: number | null) => void>();
  renderFollowUps('he', <DueCard repo={repo} state={state} onSay={onSay} onLeave={onLeave} />);
  return { onSay, onLeave };
}

const NAME = 'octo-org/atlas';

const CHIP_START = he['followUps.chip'].split('{when}')[0] ?? '';

beforeEach(async () => {
  vi.useFakeTimers({ now: UI_NOW, toFake: ['Date'] });
  await getDb().followUps.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DueCard', () => {
  it('draws the follow-up in its words, its reason, the owner, the name and three actions', async () => {
    renderCard(await storedView(LATER_TODAY));

    const pill = document.querySelector('.rn-due-pill');
    expect(plain(pill?.textContent)).toMatch(new RegExp(`^${CHIP_START}`, 'u'));
    // Due today, not late: neutral, as round 19 asks.
    expect(pill?.classList.contains('rn-due-late')).toBe(false);
    expect(document.querySelector('.rn-due-why')?.textContent).toBe('Check v2');
    expect(document.querySelector('.rn-due-avatar')?.textContent).toBe('O');
    expect(document.querySelector('.rn-due-owner bdi')?.textContent).toBe('octo-org');
    const name = document.querySelector('.rn-due-name');
    expect(name?.textContent).toBe('atlas');
    expect(document.querySelector('.rn-due-meta')?.textContent).toContain('TypeScript');

    const open = screen.getByRole('link', { name: new RegExp(he['details.openGitHub'], 'u') });
    expect(open.getAttribute('href')).toBe('https://github.com/octo-org/atlas');
    expect(open.getAttribute('target')).toBe('_blank');
    const change = screen.getByRole('button', { name: he['followUps.change'] });
    expect(change.getAttribute('aria-haspopup')).toBe('menu');
    const done = screen.getByRole('button', { name: he['followUps.done'] });
    // Each action is described by the repository's name.
    for (const action of [open, change, done]) {
      expect(action.getAttribute('aria-describedby')).toBe(name?.id);
    }
  });

  it('marks a late follow-up in the accent, and offers "Snooze" in place of "Change"', async () => {
    renderCard(await storedView(LATE));

    expect(document.querySelector('.rn-due-pill')?.classList.contains('rn-due-late')).toBe(true);
    expect(screen.getByRole('button', { name: he['followUps.snooze'] })).toBeTruthy();
    expect(screen.queryByRole('button', { name: he['followUps.change'] })).toBeNull();
  });

  it('leaves the reason out when there is none', async () => {
    renderCard(await storedView(LATE, null));

    expect(document.querySelector('.rn-due-why')).toBeNull();
  });

  it('snoozes to a later quick pick from its menu, and says so with the name', async () => {
    const { onSay, onLeave } = renderCard(await storedView(LATE));

    const trigger = screen.getByRole('button', { name: he['followUps.snooze'] });
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('menu', { name: he['followUps.snooze.label'] });
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
    fireEvent.click(within(menu).getByRole('menuitem', { name: he['followUps.pick.inWeek'] }));
    // The grid hears it at once, before the write answers.
    expect(onLeave.mock.calls).toEqual([[7]]);

    await waitFor(() => {
      expect(onSay).toHaveBeenCalledOnce();
    });
    const [text, failed] = onSay.mock.calls[0] ?? [];
    expect(failed).toBe(false);
    expect(plain(String(text)).startsWith(`${NAME} נדחה: `)).toBe(true);
    const fireAt = (await getDb().followUps.get(7))?.nextFireAt ?? '';
    expect(Date.parse(fireAt)).toBeGreaterThan(UI_NOW);
    expect(onLeave.mock.calls).toEqual([[7]]);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes its menu on Escape and gives the focus back to its button', async () => {
    renderCard(await storedView(LATE));

    const trigger = screen.getByRole('button', { name: he['followUps.snooze'] });
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: he['followUps.snooze.label'] });
    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('marks it done, says so with the name and tells the grid as it is pressed', async () => {
    const { onSay, onLeave } = renderCard(await storedView(LATE));

    fireEvent.click(screen.getByRole('button', { name: he['followUps.done'] }));
    expect(onLeave.mock.calls).toEqual([[7]]);

    await waitFor(() => {
      expect(onSay).toHaveBeenCalledOnce();
    });
    const [text, failed] = onSay.mock.calls[0] ?? [];
    expect(plain(String(text))).toBe(plain(he['due.announce.done'].replace('{name}', NAME)));
    expect(failed).toBe(false);
    expect(onLeave.mock.calls).toEqual([[7]]);
    expect((await getDb().followUps.get(7))?.status).toBe('done');
  });

  it('says why "Done" could not be written, and keeps the card', async () => {
    // The view has a follow-up the store does not hold, so the write fails.
    const late = new Date(LATE).toISOString();
    const { onSay, onLeave } = renderCard(
      viewOf([{ ...followUp(7, meta(0)), dueAt: late, nextFireAt: late }]),
    );

    fireEvent.click(screen.getByRole('button', { name: he['followUps.done'] }));

    await waitFor(() => {
      expect(onSay).toHaveBeenCalledOnce();
    });
    expect(onSay.mock.calls[0]?.[1]).toBe(true);
    // It stays first, so the grid forgets it was leaving.
    expect(onLeave.mock.calls).toEqual([[7], [null]]);
  });

  it('keeps its actions out of the tab order with its button, and a focus puts it there', async () => {
    const focusItem = vi.fn();
    renderCard(await storedView(LATE), stateOf({ tabbable: false, focusItem }));

    const link = screen.getByRole('link', {
      name: (name) => plain(name).includes(he['details.openGitHub']),
    });
    const snooze = screen.getByRole('button', { name: he['followUps.snooze'] });
    const done = screen.getByRole('button', { name: he['followUps.done'] });
    for (const control of [link, snooze, done]) {
      expect(control.getAttribute('tabindex')).toBe('-1');
    }
    done.focus();
    expect(focusItem).toHaveBeenCalledOnce();
  });
});

describe('dueNameSize', () => {
  it('fits the name to the card, from 44px down to 26px', () => {
    expect(dueNameSize('atlas')).toBe(44);
    expect(dueNameSize('a-name-of-twenty-five-chr')).toBe(39);
    expect(dueNameSize('a-very-long-repository-name-that-goes-on-and-on')).toBe(26);
  });
});
