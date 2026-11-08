import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { planFor } from '../../../tests/support/bulk';
import { bulkStatusText, dialogNamed, seedViews } from '../../../tests/support/bulk-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores, uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { applyBulkPlan } from './bulk-apply';
import { UndoHistoryRoute } from './UndoHistoryPage';

// D21, T6.08: the undo history at `#/history` lists the entries of the undo log, newest first,
// with what each action did, when, how many of its changes can still be undone and how many were
// edited since (inspect), and undoes one. An unstar entry says that its undo stars again on
// GitHub, and goes through the run dialog.

const db = getDb();

async function apply(name: string, ids: readonly number[]): Promise<void> {
  const plan = await planFor(db, { kind: 'addTag', tag: { name } }, ids);
  const applied = await applyBulkPlan(db, plan, { meta: uiSyncMeta(db) });
  if (!applied.success) {
    throw new Error('the plan was not applied');
  }
}

function renderHistory(locale: 'en' | 'he' = 'en') {
  return renderIn(locale, <UndoHistoryRoute canWriteStars={false} now={Date.now()} />);
}

async function rows(): Promise<readonly HTMLElement[]> {
  const list = await screen.findByRole('list', { name: en['history.list'] });
  return within(list).getAllByRole('listitem');
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#/history');
});

describe('the undo history', () => {
  it('lists the actions newest first, with what can be undone, and undoes one', async () => {
    await seedViews(db, 3);
    await apply('first', [1, 2]);
    await apply('second', [3]);
    renderHistory();

    await waitFor(async () => {
      expect(await rows()).toHaveLength(2);
    });
    const [newest, oldest] = await rows();
    expect(plain(newest?.textContent)).toContain('Added the tag second to 1 repository');
    expect(plain(newest?.textContent)).toContain('2 changes can be undone.');
    expect(plain(oldest?.textContent)).toContain('Added the tag first to 2 repositories');
    expect(plain(oldest?.textContent)).toContain('3 changes can be undone.');

    fireEvent.click(within(oldest ?? document.body).getByRole('button', { name: en['bulk.undo'] }));

    await waitFor(async () => {
      expect(await rows()).toHaveLength(1);
    });
    expect(bulkStatusText()).toContain('Undone: 3 changes are back as they were.');
    expect((await db.repoTags.toArray()).filter((tag) => tag.deletedAt === null)).toHaveLength(1);
  });

  it('undoes once for a double click on a row (review L2)', async () => {
    await seedViews(db, 2);
    await apply('first', [1, 2]);
    renderHistory();
    const [row] = await rows();
    const undo = within(row ?? document.body).getByRole<HTMLButtonElement>('button', {
      name: en['bulk.undo'],
    });
    await waitFor(() => {
      expect(undo.disabled).toBe(false);
    });

    fireEvent.click(undo);
    fireEvent.click(undo);

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Undone');
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(bulkStatusText()).not.toContain(plain(en['errors.bulk.undoGone']));
  });

  it('says what was edited since the action and stays as it is', async () => {
    await seedViews(db, 2);
    await apply('research', [1, 2]);
    const tag = (await db.tags.toArray())[0];
    await createUserStores(db).repoTags.remove(1, tag?.id ?? '');
    renderHistory();

    const [row] = await rows();
    await waitFor(() => {
      expect(plain(row?.textContent)).toContain('1 change was edited since and stays as it is.');
    });
    expect(plain(row?.textContent)).toContain('2 changes can be undone.');
  });

  it('says when there is nothing to undo', async () => {
    renderHistory();

    expect(await screen.findByText(en['history.empty'])).toBeDefined();
  });

  it('says that an unstar is undone on GitHub, and runs its undo in the run dialog', async () => {
    await seedViews(db, 1);
    await db.undoLog.put({
      id: 'entry-unstar',
      createdAt: new Date().toISOString(),
      label: { action: 'unstar', count: 1, name: null, target: null },
    });
    await db.undoItems.put({
      entryId: 'entry-unstar',
      seq: 0,
      repoId: 1,
      patches: [],
      restar: { repoId: 1, fullName: 'example-user/repo-1' },
    });
    renderHistory();

    const [row] = await rows();
    await waitFor(() => {
      expect(plain(row?.textContent)).toContain(en['history.github']);
    });
    fireEvent.click(within(row ?? document.body).getByRole('button', { name: en['bulk.undo'] }));

    const run = dialogNamed(en['bulk.run.title.restar']);
    expect(await within(run).findByText(en['errors.bulk.noStarPermission'])).toBeDefined();
  });

  it('speaks Hebrew', async () => {
    renderHistory('he');

    expect(
      await screen.findByRole('heading', { level: 1, name: he['history.title'] }),
    ).toBeDefined();
    expect(await screen.findByText(he['history.empty'])).toBeDefined();
  });
});
