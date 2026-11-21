// T8.09, ConflictsA.dc.html (UI review M6): the counter next to the title, out of every copy
// waiting; the line on what happened; each copy in a card with when it was found, "the note now"
// next to "the version from the other device"; "Keep the note now", "Take the version from the
// other device" and "Merge it myself" (an editable text) resolve it through gist/resolveConflict;
// Previous and Next at the two ends; with none left, the dashed empty state leads back to the
// settings.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { conflictView } from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { he } from '@/shared/i18n/he';
import type { NoteConflictView } from '@/shared/messaging/protocol-gist';
import { NoteConflictsPage } from './NoteConflictsPage';

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-11-19T12:00:00.000Z') });
});

function background(initial: readonly NoteConflictView[], total = initial.length) {
  let left = [...initial];
  return playBackground((message) => {
    if (message.type === 'gist/conflicts') {
      return { conflicts: left, total: total - (initial.length - left.length) };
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

describe('the repository heading of a copy (re-review N3)', () => {
  it('reads a name it does not know in the page direction, and a full name left to right', async () => {
    background([
      { ...conflictView('c-1', 4242, 'Other', 'Now'), fullName: null },
      conflictView('c-2', 1, 'Other', 'Now'),
    ]);
    renderIn('he', <NoteConflictsPage onNavigate={vi.fn()} />);

    const fallback = await screen.findByRole('heading', { level: 2, name: /4242/u });
    expect(fallback.closest('[dir="ltr"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'הבאה' }));

    const named = screen.getByRole('heading', { level: 2, name: 'example-org/repo-1' });
    expect(named.getAttribute('dir')).toBeNull();
    expect(within(named).getByText('example-org/repo-1').getAttribute('dir')).toBe('ltr');
  });
});

describe('the colour of the note now (re-review N6)', () => {
  it('takes the soft theme grey, not a fixed colour', async () => {
    background(TWO);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    const group = await screen.findByRole('group', { name: 'The note now' });
    const box = group.querySelector('p');
    // The theme grey turns dark in dark mode, so its text takes the theme ink too.
    expect(box?.className.split(' ')).toEqual(expect.arrayContaining(['bg-soft', 'text-ink']));
    expect(box?.className).not.toMatch(/bg-\[#|text-sticker-ink/u);
  });
});

describe('NoteConflictsPage', () => {
  it('lays a copy out as in ConflictsA: counter, intro, found time, both versions', async () => {
    background(TWO);
    renderIn('he', <NoteConflictsPage onNavigate={vi.fn()} />);

    const card = await screen.findByRole('region', { name: 'example-org/repo-1' });
    const header = screen.getByRole('heading', { level: 1 }).parentElement;
    expect(plain(header?.textContent)).toBe('הערות לבדיקה1 מתוך 2');
    expect(screen.getByText(he['gistUi.notes.intro'])).toBeTruthy();
    expect(plain(card.textContent)).toMatch(/נמצא היום ב-\S+/u);
    expect(within(card).getByRole('group', { name: 'ההערה עכשיו' }).textContent).toContain(
      'Current text one',
    );
    expect(within(card).getByRole('group', { name: 'הגרסה מהמחשב השני' }).textContent).toContain(
      'Other text one',
    );
    expect(screen.getByRole('button', { name: 'הקודמת' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'הבאה' }));

    const second = screen.getByRole('region', { name: 'example-org/repo-2' });
    expect(within(second).getByRole('group', { name: 'ההערה עכשיו' }).textContent).toContain(
      'אין עכשיו הערה',
    );
  });

  it('counts every copy waiting, not only the page it was sent', async () => {
    background(TWO, 250);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    await screen.findByRole('region', { name: 'example-org/repo-1' });

    expect(screen.getByText('1 of 250')).toBeTruthy();
  });

  it('keeps the note now or takes the other version, and says what is left', async () => {
    const seen = background(TWO);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Keep the note now' }));
    expect(plain((await screen.findByRole('status')).textContent)).toContain('Done. 1 note left.');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Take the version from the other device' }),
    );

    expect(await screen.findByText('No notes conflicted. Everything is in sync.')).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-1', choice: { kind: 'keep-current' } },
    });
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-2', choice: { kind: 'use-copy' } },
    });
  });

  it('merges by hand in a text capped at the note limit, and saves it', async () => {
    const seen = background([TWO[0] as NoteConflictView]);
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Merge it myself' }));
    const text = screen.getByRole('textbox', { name: 'The merged note' });
    expect(document.activeElement).toBe(text);
    expect(text.getAttribute('maxlength')).toBe(String(USER_DATA_LIMITS.noteBody));
    fireEvent.change(text, { target: { value: 'Both, merged' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('No notes conflicted. Everything is in sync.')).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/resolveConflict',
      payload: { id: 'c-1', choice: { kind: 'use-text', body: 'Both, merged' } },
    });
  });

  it('says in the dashed empty state that nothing conflicted, and leads back', async () => {
    background([]);
    const onNavigate = vi.fn();
    renderIn('he', <NoteConflictsPage onNavigate={onNavigate} />);

    expect(await screen.findByText('אין הערות שהתנגשו. הכל מסונכרן.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'חזרה להגדרות' }));

    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });
});
