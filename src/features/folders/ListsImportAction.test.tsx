import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { playBackground } from '../../../tests/support/background';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { ListsImportAction } from './ListsImportAction';

// T4.10 (its UI part): "Import GitHub Lists" asks the background to read the Lists once
// (`lists/import {}`). A token that cannot read Lists is the documented skip of gate G1: the
// message says a classic token is needed. Otherwise the counts of the import are shown.

describe('ListsImportAction', () => {
  it('shows what the import did', async () => {
    const seen = playBackground(() => ({
      status: 'imported',
      lists: 3,
      foldersCreated: 2,
      foldersReused: 2,
      itemsAdded: 40,
      itemsSkipped: 0,
      requests: 4,
    }));
    renderIn('en', <ListsImportAction />);
    fireEvent.click(screen.getByRole('button', { name: en['lists.import.action'] }));

    expect(plain((await screen.findByRole('status')).textContent)).toBe(
      'Imported 3 lists: 2 new folders, 2 existing folders used again, 40 repositories filed.',
    );
    expect(seen).toHaveBeenCalledWith({ type: 'lists/import', payload: {} });
  });

  it('says a classic token is needed when the token cannot read Lists', async () => {
    playBackground(() => ({
      status: 'skipped',
      reason: 'no-access',
      messageKey: 'errors.lists.noAccess',
    }));
    renderIn('en', <ListsImportAction />);
    fireEvent.click(screen.getByRole('button', { name: en['lists.import.action'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.lists.noAccess']);
  });

  it('shows the error of a failed import', async () => {
    playBackground(() => 'errors.sync.noToken');
    renderIn('en', <ListsImportAction />);
    fireEvent.click(screen.getByRole('button', { name: en['lists.import.action'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.sync.noToken']);
  });
});
