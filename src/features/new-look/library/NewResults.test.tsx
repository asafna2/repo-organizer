// D64 (S01, S5): the library's results in the new look. A late follow-up's repository comes first
// in the grid, across two columns, with its own actions; the other cards have quick actions, in
// the tab order only on the card that has it, drawn only on that card and on the one under the
// pointer, and none while selecting. "Done" and a snooze take the reminder away, say so with its
// name, and put the focus on the card in its place, whether the data or the write's answer comes
// first, and never later (review A); a card's tags action opens the details on their tag field.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import {
  cardButton,
  cleanLibraryPage,
  connectAccount,
  openNewLibrary,
  prepareLibraryPage,
} from '../../../../tests/support/new-look-library';
import { plain } from '../../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';

const DAY = 86_400_000;

/** Lets a held refresh of the reminders go, so the next test's writes are not queued behind it. */
let release: (() => void) | null = null;

/**
 * Holds the refresh of the reminders after a write: the data reload lands before its answer. The
 * spy tells when the write has reached the held refresh.
 */
function holdTheWritesAnswer() {
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // The fake's type says void; the scheduler awaits the answer.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises -- the answer must be held.
  return vi.spyOn(fakeBrowser.action, 'setBadgeText').mockImplementation(() => held);
}

const DONE_SAID = plain(he['due.announce.done'].replace('{name}', 'example-org/atlas'));

function said(): readonly string[] {
  return screen.getAllByRole('status').map((region) => plain(region.textContent));
}

function focusedIndex(): string | null | undefined {
  return document.activeElement?.getAttribute('data-nav-index');
}

async function openResults(): Promise<void> {
  await connectAccount();
  await createRepoStore(getDb()).putMany([
    storedRepo(1, { fullName: 'example-org/catalog' }),
    storedRepo(2, { fullName: 'example-org/atlas' }),
    storedRepo(3, { fullName: 'example-user/dotfiles' }),
  ]);
  await createUserStores(getDb()).followUps.set(2, {
    dueAt: Date.now() - 2 * DAY,
    reason: 'Check the tiles',
  });
  await openNewLibrary(3);
  await waitFor(() => {
    expect(document.querySelector('.rn-due')).not.toBeNull();
  });
}

function actionsOf(fullName: string): HTMLElement {
  const named = plain(he['look.card.actions'].replace('{name}', fullName));
  return screen.getByRole('group', { name: (name) => plain(name) === named });
}

function allActions(): readonly HTMLElement[] {
  const start = plain(he['look.card.actions'].split('{name}')[0] ?? '');
  return screen.queryAllByRole('group', { name: (name) => plain(name).startsWith(start) });
}

function item(position: number): HTMLElement {
  const grid = screen.getByRole('list', { name: he['grid.label'] });
  const found = grid.querySelector<HTMLElement>(`li[aria-posinset="${String(position)}"]`);
  if (found === null) {
    throw new Error(`No grid item at ${String(position)}.`);
  }
  return found;
}

beforeEach(async () => {
  await prepareLibraryPage();
  await getDb().followUps.clear();
});

afterEach(() => {
  release?.();
  release = null;
  cleanLibraryPage();
});

describe('the results in the new look', () => {
  it('puts the late follow-up first, across two columns, with its own actions', async () => {
    await openResults();

    const first = item(1);
    expect(first.querySelector('.rn-due')).not.toBeNull();
    expect(within(first).getByRole('button', { name: he['followUps.snooze'] })).toBeTruthy();
    expect(within(first).getByRole('button', { name: he['followUps.done'] })).toBeTruthy();
    expect(first.contains(cardButton('example-org/atlas'))).toBe(true);
    expect(Number.parseFloat(first.style.inlineSize)).toBeGreaterThan(
      1.9 * Number.parseFloat(item(2).style.inlineSize),
    );
    // The reminder's actions are its own; the quick actions wait for the pointer or the focus.
    expect(within(first).queryByRole('group')).toBeNull();
    expect(allActions()).toHaveLength(0);
  });

  it('gives the quick actions to the card in the tab order, and none while selecting', async () => {
    await openResults();

    // Over a card, its actions are drawn; the tab order is on the reminder, so not in it yet.
    fireEvent.pointerOver(cardButton('example-org/catalog'));
    expect(allActions()).toHaveLength(1);
    const link = () => within(actionsOf('example-org/catalog')).getByRole('link');
    expect(link().getAttribute('tabindex')).toBe('-1');
    const more = within(actionsOf('example-org/catalog')).getByRole('button', {
      name: he['look.card.more'],
    });
    fireEvent.click(more);
    await waitFor(() => {
      expect(cardButton('example-org/catalog').getAttribute('tabindex')).toBe('0');
    });
    expect(link().getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(screen.getByRole('menu', { name: he['look.card.more'] }), { key: 'Escape' });
    // The pointer leaves: the card in the tab order keeps its actions.
    fireEvent.pointerLeave(screen.getByRole('list', { name: he['grid.label'] }));
    expect(allActions()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: he['bulk.mode'] }));
    await waitFor(() => {
      expect(allActions()).toHaveLength(0);
    });
  });

  it('takes the reminder away on "Done", says so, and focuses the card in its place', async () => {
    await openResults();

    fireEvent.click(screen.getByRole('button', { name: he['followUps.done'] }));

    await waitFor(() => {
      expect(document.querySelector('.rn-due')).toBeNull();
    });
    await waitFor(() => {
      expect(said()).toContain(DONE_SAID);
    });
    await waitFor(() => {
      expect(focusedIndex()).toBe('0');
    });
    expect((await getDb().followUps.get(2))?.status).toBe('done');
    // The card in its place is in the tab order now, with its quick actions.
    expect(allActions()).toHaveLength(1);
  });

  it('focuses the card in its place after a snooze, which takes it to tomorrow or later', async () => {
    await openResults();

    fireEvent.click(screen.getByRole('button', { name: he['followUps.snooze'] }));
    const menu = screen.getByRole('menu', { name: he['followUps.snooze.label'] });
    fireEvent.click(within(menu).getByRole('menuitem', { name: he['followUps.pick.tomorrow'] }));

    await waitFor(() => {
      expect(document.querySelector('.rn-due')).toBeNull();
    });
    await waitFor(() => {
      expect(focusedIndex()).toBe('0');
    });
    await waitFor(() => {
      expect(said().some((text) => text.startsWith('example-org/atlas נדחה: '))).toBe(true);
    });
  });

  it('focuses the card in its place when the data lands before the answer, and never later', async () => {
    await openResults();
    const answer = holdTheWritesAnswer();

    fireEvent.click(screen.getByRole('button', { name: he['followUps.done'] }));

    // The data has reloaded and the focus moved while the write's answer is still held: the write
    // waits on the held refresh, and nothing is said yet (review AE).
    await waitFor(() => {
      expect(document.querySelector('.rn-due')).toBeNull();
    });
    await waitFor(() => {
      expect(focusedIndex()).toBe('0');
    });
    await waitFor(() => {
      expect(answer).toHaveBeenCalled();
    });
    expect(said()).not.toContain(DONE_SAID);
    expect(focusedIndex()).toBe('0');
    release?.();
    await waitFor(() => {
      expect(said()).toContain(DONE_SAID);
    });

    // A later change of the first place leaves the focus where the user put it.
    cardButton('example-org/catalog').focus();
    await createUserStores(getDb()).followUps.set(3, { dueAt: Date.now() - DAY, reason: null });
    await waitFor(() => {
      expect(document.querySelector('.rn-due')).not.toBeNull();
    });
    expect(document.activeElement).toBe(cardButton('example-org/catalog'));
  });

  it('leaves the focus where the user took it while the reminder was leaving (review AA)', async () => {
    await openResults();

    fireEvent.click(screen.getByRole('button', { name: he['followUps.done'] }));
    const search = screen.getByRole('searchbox', { name: he['search.label'] });
    search.focus();

    await waitFor(() => {
      expect(document.querySelector('.rn-due')).toBeNull();
    });
    await waitFor(() => {
      expect(said()).toContain(DONE_SAID);
    });
    expect(document.activeElement).toBe(search);
  });

  it("opens the details on their tag field from a card's tags action", async () => {
    await openResults();

    fireEvent.pointerOver(cardButton('example-org/catalog'));
    const tags = within(actionsOf('example-org/catalog')).getByRole('button', {
      name: he['look.card.tags'],
    });
    fireEvent.click(tags);

    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('role')).toBe('combobox');
    });
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(cardButton('example-org/catalog').getAttribute('tabindex')).toBe('0');
  });
});
