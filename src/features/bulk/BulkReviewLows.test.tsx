import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BulkPane,
  barButton,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { createTranslator } from '@/shared/i18n/translate';
import { ok } from '@/shared/result';
import { StarRunReport } from './StarRunDialog';
import { UndoStatus } from './UndoStatus';

// The low findings of the Phase 6 UI review: L1 the hourly limit in the unstar estimate, L2 one
// undo per click, L5 the preview opens on Cancel, L9 the end of a run is announced, L10 a held
// Space toggles once, L11 another folder starts a new selection.

const db = getDb();
const t = createTranslator('en');

function selected(): string {
  const region = screen
    .getAllByRole('status')
    .find((status) => status.hasAttribute('data-bulk-selection'));
  return region?.textContent ?? '';
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('the low findings of the review', () => {
  it('L1: says above 450 repositories that GitHub stops the run at its hourly limit', async () => {
    const views = await seedViews(db, 451);
    renderIn('en', <BulkPane db={db} views={views} canWriteStars />);
    selectRepo(1);
    fireEvent.click(screen.getByRole('checkbox', { name: en['bulk.selectAll'] }));
    fireEvent.click(barButton(en['bulk.action.unstar']));

    const confirm = dialogNamed('Unstar 451 repositories on GitHub?');
    expect(within(confirm).getByText(en['bulk.unstar.hourly'])).toBeDefined();
    // The 451st write waits for the first of the hour to leave the shared bucket's window.
    expect(
      await within(confirm).findByText(t('bulk.unstar.estimate', { duration: '1 hour' })),
    ).toBeDefined();
  });

  it('L2: runs one undo for a double click, and offers Undo again once it settled', async () => {
    let settle: () => void = () => undefined;
    const onUndo = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    const label = { action: 'addTag' as const, count: 1, name: 'research', target: null };
    renderIn(
      'en',
      <UndoStatus outcome={{ kind: 'applied', entryId: 'e', label }} onUndo={onUndo} />,
    );
    const undo = screen.getByRole<HTMLButtonElement>('button', { name: en['bulk.undo'] });

    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(undo.disabled).toBe(true);
    settle();
    await waitFor(() => {
      expect(undo.disabled).toBe(false);
    });
  });

  it('L5: opens the preview with the focus on Cancel, not on Apply', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);
    fireEvent.click(barButton(en['bulk.action.followUp']));
    fireEvent.click(
      within(dialogNamed('Follow-up of 1 repository')).getByRole('button', {
        name: en['followUps.pick.inWeek'],
      }),
    );

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByRole('button', { name: 'Apply to 1 repository' })).toBeDefined();
    expect(document.activeElement).toBe(
      within(preview).getByRole('button', { name: en['bulk.cancel'] }),
    );
  });

  it('L9: announces the end of a run in a status', () => {
    renderIn(
      'en',
      <StarRunReport
        mode="unstar"
        nameOf={() => ''}
        result={ok({
          entryId: 'e',
          done: [1, 2],
          unrecorded: [],
          notStarred: [],
          failed: [],
          notAttempted: [],
          stoppedBy: null,
          cancelled: false,
        })}
      />,
    );
    expect(plain(screen.getByRole('status').textContent)).toBe('Unstarred 2 repositories.');
  });

  it('L10: toggles once while Space is held', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    const first = document.querySelector<HTMLElement>('[data-nav-index="0"]');
    first?.focus();

    fireEvent.keyDown(first ?? document.body, { key: ' ' });
    fireEvent.keyDown(first ?? document.body, { key: ' ', repeat: true });
    expect(selected()).toBe('1 selected');
  });

  it('L11: starts a new selection in another folder', async () => {
    const views = await seedViews(db, 2);
    const pane = renderIn('en', <BulkPane db={db} views={views} viewKey="folder-a" />);
    selectRepo(1);
    expect(selected()).toBe('1 selected');

    pane.rerender(<BulkPane db={db} views={views} viewKey="folder-b" />);
    expect(screen.queryByRole('region', { name: en['bulk.bar.label'] })).toBeNull();
  });
});
