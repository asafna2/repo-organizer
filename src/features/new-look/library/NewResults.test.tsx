// D64 (S01, S5): the library's results in the new look. A late follow-up's repository comes first
// in the grid, across two columns, with its own actions; the other cards have quick actions, in
// the tab order only on the card that has it, drawn only on that card and on the one under the
// pointer, and none while selecting. "Done" takes the reminder
// away, says so, and puts the focus on the card in its place; a card's tags action opens the
// details on their tag field.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

afterEach(cleanLibraryPage);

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
    const said = screen.getAllByRole('status').map((region) => region.textContent);
    expect(said).toContain(he['followUps.announce.done']);
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('data-nav-index')).toBe('0');
    });
    expect((await getDb().followUps.get(2))?.status).toBe('done');
    // The card in its place is in the tab order now, with its quick actions.
    expect(allActions()).toHaveLength(1);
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
