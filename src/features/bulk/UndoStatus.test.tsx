import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { UndoStatus, type BulkOutcome } from './UndoStatus';

// T6.08, D21, Phase 6 UI review M1: the status after a bulk action is one persistent region that
// says what happened: what an action did with Undo, that nothing changed, what an undo put back
// and what it left because it was edited since, why something failed, or the lines of a run on
// GitHub that did not go through as asked (its refusals marked), with Undo while it can.

const LABEL = { action: 'unstar' as const, count: 2, name: null, target: null };

function renderStatus(outcome: BulkOutcome | null, onUndo = vi.fn()) {
  renderIn('en', <UndoStatus outcome={outcome} onUndo={onUndo} />);
  return { region: screen.getByRole('status'), onUndo };
}

describe('UndoStatus', () => {
  it('is an empty status region before any action', () => {
    const { region } = renderStatus(null);

    expect(region.hasAttribute('data-bulk-status')).toBe(true);
    expect(region.textContent).toBe('');
  });

  it('says that nothing changed', () => {
    const { region } = renderStatus({ kind: 'nothing' });

    expect(region.textContent).toBe(en['bulk.done.nothing']);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says what an undo put back, and what it left because it was edited since', () => {
    renderStatus({ kind: 'undone', restored: 3, stale: 0 });
    expect(plain(screen.getByRole('status').textContent)).toBe(
      'Undone: 3 changes are back as they were.',
    );
  });

  it('adds the changes an undo left as they are', () => {
    const { region } = renderStatus({ kind: 'undone', restored: 1, stale: 2 });

    expect(plain(region.textContent)).toContain(
      '2 changes were edited since and stay as they are.',
    );
  });

  it('shows why an action failed, as a danger line', () => {
    const { region } = renderStatus({ kind: 'error', message: 'The library could not be read.' });

    const line = screen.getByText('The library could not be read.');
    expect(region.contains(line)).toBe(true);
    expect(line.className).toContain('text-danger');
  });

  it('lists the lines of a run on GitHub, marks its refusals, and offers Undo while it can', () => {
    const outcome: BulkOutcome = {
      kind: 'ran',
      lines: [
        { text: 'Unstarred 1 of 2 repositories on GitHub.', danger: false },
        { text: 'Stopped: GitHub refused.', danger: true },
      ],
      undo: { entryId: 'entry-1', label: LABEL },
    };
    const { onUndo } = renderStatus(outcome);

    expect(screen.getByText('Unstarred 1 of 2 repositories on GitHub.').className).toBe('');
    expect(screen.getByText('Stopped: GitHub refused.').className).toContain('text-danger');
    fireEvent.click(screen.getByRole('button', { name: en['bulk.undo'] }));
    expect(onUndo).toHaveBeenCalledWith('entry-1', LABEL);
  });

  it('offers no Undo for a run that left nothing to undo', () => {
    renderStatus({
      kind: 'ran',
      lines: [{ text: 'No repository was unstarred on GitHub.', danger: true }],
      undo: null,
    });

    expect(screen.queryByRole('button', { name: en['bulk.undo'] })).toBeNull();
  });

  it('names what an action did, with Undo', () => {
    const { onUndo } = renderStatus({ kind: 'applied', entryId: 'entry-2', label: LABEL });

    expect(screen.getByText('Unstarred 2 repositories on GitHub').className).toContain('font-bold');
    fireEvent.click(screen.getByRole('button', { name: en['bulk.undo'] }));
    expect(onUndo).toHaveBeenCalledWith('entry-2', LABEL);
  });
});
