import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { playBackground } from '../../../tests/support/background';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { ListsImportAction } from './ListsImportAction';

// T4.10 (its UI part): "Import GitHub Lists" asks the background to read the Lists once
// (`lists/import {}`). A token that cannot read Lists is the documented skip of gate G1: the
// message says a classic token is needed. Otherwise the counts of the import are shown. Phase 4
// review L5: one status region stays on the page and says the work, the outcome or the error, so
// each change is announced, and the button stays focusable while the import runs (aria-disabled,
// not disabled). Review L10: a read that finds no lists says so, not "imported 0 lists".

const IMPORTED = {
  status: 'imported',
  lists: 3,
  foldersCreated: 2,
  foldersReused: 2,
  itemsAdded: 40,
  itemsSkipped: 0,
  requests: 4,
} as const;

function importButton(): HTMLElement {
  return screen.getByRole('button', { name: en['lists.import.action'] });
}

async function statusIs(text: string): Promise<void> {
  await waitFor(() => {
    expect(plain(screen.getByRole('status').textContent)).toBe(text);
  });
}

describe('ListsImportAction', () => {
  it('shows what the import did, in a status region that was there before', async () => {
    const seen = playBackground(() => IMPORTED);
    renderIn('en', <ListsImportAction />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    fireEvent.click(importButton());

    await statusIs(
      'Imported 3 lists: 2 new folders, 2 existing folders used again, 40 repositories filed.',
    );
    expect(screen.getByRole('status')).toBe(status);
    expect(seen).toHaveBeenCalledWith({ type: 'lists/import', payload: {} });
  });

  it('keeps the button focusable while the import runs, and ignores clicks then', async () => {
    const seen = playBackground(() => IMPORTED);
    renderIn('en', <ListsImportAction />);
    const button = importButton();
    button.focus();
    fireEvent.click(button);

    const busy = screen.getByRole('button', { name: en['lists.import.working'] });
    expect(busy).toBe(button);
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(busy).toHaveProperty('disabled', false);
    expect(document.activeElement).toBe(busy);
    fireEvent.click(busy);
    await waitFor(() => {
      expect(importButton().getAttribute('aria-disabled')).toBe('false');
    });
    expect(document.activeElement).toBe(button);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('says that no lists were found when the read finds none', async () => {
    playBackground(() => ({ ...IMPORTED, lists: 0, foldersCreated: 0, foldersReused: 0 }));
    renderIn('en', <ListsImportAction />);
    fireEvent.click(importButton());

    await statusIs(en['lists.import.none']);
  });

  it('says a classic token is needed when the token cannot read Lists', async () => {
    playBackground(() => ({
      status: 'skipped',
      reason: 'no-access',
      messageKey: 'errors.lists.noAccess',
    }));
    renderIn('en', <ListsImportAction />);
    const status = screen.getByRole('status');
    fireEvent.click(importButton());

    await statusIs(en['errors.lists.noAccess']);
    expect(screen.getByRole('status')).toBe(status);
  });

  it('shows the error of a failed import', async () => {
    playBackground(() => 'errors.sync.noToken');
    renderIn('en', <ListsImportAction />);
    fireEvent.click(importButton());

    await statusIs(en['errors.sync.noToken']);
  });

  // D64 (review U): in the new look's sidebar the action reads as a plain link, weight 500.
  it('reads as a plain link in the new look', () => {
    renderIn('en', <ListsImportAction variant="new" />);

    const classes = importButton().className.split(' ');
    expect(classes).toContain('font-medium');
    expect(classes).not.toContain('underline');
    expect(classes).not.toContain('font-bold');
  });
});
