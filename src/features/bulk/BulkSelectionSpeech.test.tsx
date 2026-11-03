import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkPane, seedViews, selectRepo, startSelecting } from '../../../tests/support/bulk-ui';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';

// Phase 6 UI review M4: selecting from the keyboard is heard. A lasting status outside the bulk
// bar says the selected count, and "Selection cleared" when it goes back to none; the focused
// card or row button says that its repository is selected; and the selection keys are shown
// whenever selection mode is on, also before anything is selected.

const db = getDb();

function selectionStatus(): HTMLElement {
  const region = screen
    .getAllByRole('status')
    .find((status) => status.hasAttribute('data-bulk-selection'));
  if (region === undefined) {
    throw new Error('no selection status');
  }
  return region;
}

function item(index: number): HTMLElement {
  const button = document.querySelector<HTMLElement>(`[data-nav-index="${String(index)}"]`);
  if (button === null) {
    throw new Error(`no list item ${String(index)}`);
  }
  return button;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('the selection for a screen reader', () => {
  it('says the count in a lasting status, and that the selection was cleared', async () => {
    const views = await seedViews(db, 3);
    renderIn('en', <BulkPane db={db} views={views} />);
    expect(selectionStatus().textContent).toBe('');

    item(0).focus();
    fireEvent.keyDown(item(0), { key: ' ' });
    expect(selectionStatus().textContent).toBe('1 selected');
    fireEvent.keyDown(item(0), { key: ' ', shiftKey: true });
    fireEvent.keyDown(item(0), { key: 'Escape' });
    expect(selectionStatus().textContent).toBe(en['bulk.selection.cleared']);
  });

  it('describes the button of a selected card as selected', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);

    const described = item(0).getAttribute('aria-describedby');
    expect(document.getElementById(described ?? '')?.textContent).toBe(en['bulk.selected.item']);
    expect(item(1).hasAttribute('aria-describedby')).toBe(false);
  });

  it('shows the selection keys as soon as selection mode is on', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    expect(screen.queryByText(en['bulk.keys'])).toBeNull();

    startSelecting();
    expect(screen.getByText(en['bulk.keys'])).toBeDefined();
  });
});
