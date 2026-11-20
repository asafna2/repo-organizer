// T8.09, the notes to review (ConflictsA, side by side): each conflict copy shows the note on this
// device now and the other device's version; "Keep the current one", "Take the other one" and
// "Merge myself" (an editable text) resolve it through gist/resolveConflict; Previous and Next
// move between copies; with none left, an empty state leads back to the settings.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { conflictView } from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import type { NoteConflictView } from '@/shared/messaging/protocol-gist';
import { NoteConflictsPage } from './NoteConflictsPage';

beforeEach(() => {
  fakeBrowser.reset();
});

function background(initial: readonly NoteConflictView[]) {
  let left = [...initial];
  return playBackground((message) => {
    if (message.type === 'gist/conflicts') {
      return { conflicts: left, total: left.length };
    }
    if (message.type === 'gist/resolveConflict') {
      const { id } = message.payload as { readonly id: string };
      left = left.filter((conflict) => conflict.id !== id);
      return { remaining: left.length };
    }
    return 'errors.messaging.unsupported';
  });
}

const TWO = [
  conflictView('c-1', 1, 'Other text one', 'Current text one'),
  conflictView('c-2', 2, 'Other text two', null),
];

describe('NoteConflictsPage', () => {
  it('shows both versions side by side, and moves between copies', async () => {
    background(TWO);
    renderIn('he', <NoteConflictsPage onNavigate={vi.fn()} />);

    const card = await screen.findByRole('region', { name: 'example-org/repo-1' });
    expect(plain(card.textContent)).toContain('1 מתוך 2');
    expect(within(card).getByRole('group', { name: 'עכשיו במחשב הזה' }).textContent).toContain(
      'Current text one',
    );
    expect(within(card).getByRole('group', { name: 'הגרסה האחרת' }).textContent).toContain(
      'Other text one',
    );
    expect(screen.getByRole('button', { name: 'הקודמת' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'הבאה' }));

    const second = screen.getByRole('region', { name: 'example-org/repo-2' });
    expect(within(second).getByRole('group', { name: 'עכשיו במחשב הזה' }).textContent).toContain(
      'אין עכשיו הערה',
    );
  });

  it('keeps the current one or takes the other, and says what is left', async () => {
    const seen = background(TWO);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Keep the current one' }));
    expect(plain((await screen.findByRole('status')).textContent)).toContain('Done. 1 note left.');
    fireEvent.click(await screen.findByRole('button', { name: 'Take the other one' }));

    expect(await screen.findByText('No notes to review. Everything is in sync.')).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-1', choice: { kind: 'keep-current' } },
    });
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-2', choice: { kind: 'use-copy' } },
    });
  });

  it('merges by hand in an editable text, and saves it', async () => {
    const seen = background([TWO[0] as NoteConflictView]);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Merge myself' }));
    const text = screen.getByRole('textbox', { name: 'The merged note' });
    expect(document.activeElement).toBe(text);
    fireEvent.change(text, { target: { value: 'Both, merged' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('No notes to review. Everything is in sync.')).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-1', choice: { kind: 'use-text', body: 'Both, merged' } },
    });
  });

  it('leads back to the settings when nothing is left', async () => {
    background([]);
    const onNavigate = vi.fn();
    renderIn('en', <NoteConflictsPage onNavigate={onNavigate} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Back to the settings' }));

    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });
});
