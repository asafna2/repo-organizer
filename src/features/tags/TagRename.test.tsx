import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  anyRenameForm,
  describedText,
  fieldOf,
  formOf,
  heading,
  membersOf,
  named,
  renameButton,
  renderAt,
  resetLibrary,
  save,
  showTag,
  t,
  tagged,
} from '../../../tests/support/tag-rename';
import { plain } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { TAG_NAME_MAX } from './tag-normalize';

// Round 29 (S18, 2026-12-27): a tag with a typo on 14 repositories is renamed from the head of its
// view, and every repository with it follows. "Rename" opens a field with the name under the
// head; the line under it says how many repositories change. A name another tag has offers to
// merge the two, after which the view shows that tag with Undo. A name a deleted tag had brings
// that tag's record back (tag-store.ts), so the view moves to it. Escape or Cancel changes
// nothing, and the focus goes back to the button.

beforeEach(resetLibrary);

describe('renaming a tag from the head of its view (round 29)', () => {
  it('renames it on every repository with it, and says so', async () => {
    const id = await tagged('autmation', [1, 2]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    const button = renameButton();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(button);

    const field = fieldOf('autmation');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(field.value).toBe('autmation');
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    expect(describedText(field)).toBe(t('tags.head.renameHint', { count: 2 }));
    fireEvent.change(field, { target: { value: 'automation' } });
    save('autmation');

    await heading('Tag: automation');
    const done = await screen.findByText(named(t('tags.head.renamed', { count: 2 })));
    expect(done.closest('[role="status"]')).not.toBeNull();
    expect(anyRenameForm()).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(renameButton());
    });
    expect((await getDb().tags.get(id))?.name).toBe('automation');
    expect(await membersOf(id)).toEqual([1, 2]);
    expect(window.location.hash).toBe(`#/?tags=${id}`);
  });

  it('keeps the name when the new one is empty or too long, and says why', async () => {
    const id = await tagged('autmation', [1]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    const field = fieldOf('autmation');

    fireEvent.change(field, { target: { value: '   ' } });
    save('autmation');

    const form = formOf('autmation');
    expect((await within(form).findByRole('alert')).textContent).toBe(en['errors.tags.empty']);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(describedText(field)).toBe(en['errors.tags.empty']);
    // A new name takes the old reason away; a name that is too long gets its own.
    fireEvent.change(field, { target: { value: 'x'.repeat(TAG_NAME_MAX + 1) } });
    expect(within(form).queryByRole('alert')).toBeNull();
    save('autmation');
    expect(plain((await within(form).findByRole('alert')).textContent)).toBe(
      plain(t('errors.tags.tooLong', { max: TAG_NAME_MAX })),
    );
    expect(field.value).toBe('x'.repeat(TAG_NAME_MAX + 1));
    expect((await getDb().tags.get(id))?.name).toBe('autmation');
  });

  it('changes nothing on Escape or Cancel, and gives the focus back to the button', async () => {
    const id = await tagged('autmation', [1]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'something else' } });

    fireEvent.keyDown(fieldOf('autmation'), { key: 'Escape' });

    expect(anyRenameForm()).toBeNull();
    expect(document.activeElement).toBe(renameButton());
    expect(renameButton().getAttribute('aria-expanded')).toBe('false');
    // It opens again on the tag's own name, and Cancel closes it the same way.
    fireEvent.click(renameButton());
    expect(fieldOf('autmation').value).toBe('autmation');
    fireEvent.click(
      within(formOf('autmation')).getByRole('button', { name: en['tags.manager.cancel'] }),
    );
    expect(anyRenameForm()).toBeNull();
    expect(document.activeElement).toBe(renameButton());
    expect(screen.queryByText(named(t('tags.head.renamed', { count: 1 })))).toBeNull();
    expect((await getDb().tags.get(id))?.name).toBe('autmation');
  });

  it('closes without a write when the name is the same', async () => {
    const id = await tagged('autmation', [1]);
    const before = await getDb().tags.get(id);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());

    fireEvent.change(fieldOf('autmation'), { target: { value: '  autmation ' } });
    save('autmation');

    await waitFor(() => {
      expect(anyRenameForm()).toBeNull();
    });
    expect(screen.queryByText(named(t('tags.head.renamed', { count: 1 })))).toBeNull();
    expect(await getDb().tags.get(id)).toEqual(before);
  });

  it('offers a merge into the tag that has the name, then shows it with Undo', async () => {
    const typo = await tagged('autmation', [1, 2]);
    const right = await tagged('automation', [3]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'Automation' } });

    save('autmation');

    const form = formOf('autmation');
    expect(plain((await within(form).findByRole('alert')).textContent)).toBe(
      plain(t('errors.tags.mergeSuggested', { name: 'automation' })),
    );
    const merge = within(form).getByRole('button', {
      name: named(t('tags.manager.merge', { source: 'autmation', target: 'automation' })),
    });
    const why = t('tags.head.mergeWhy', { count: 2, source: 'autmation', target: 'automation' });
    expect(describedText(merge)).toBe(plain(why));
    expect(await membersOf(right)).toEqual([3]);
    const entries = window.history.length;

    fireEvent.click(merge);

    await waitFor(() => {
      expect(window.location.hash).toBe(`#/?tags=${right}`);
    });
    expect(window.history.length).toBe(entries);
    expect(screen.getByText(t('repos.shown', { count: 3 }))).toBeTruthy();
    await heading('Tag: automation');
    const done = await screen.findByText(
      named(t('undo.label.mergeTag', { name: 'autmation', target: 'automation' })),
    );
    const status = done.closest<HTMLElement>('[role="status"]');
    if (status === null) {
      throw new Error('the merge is not in a status');
    }
    expect(await membersOf(right)).toEqual([1, 2, 3]);
    expect((await getDb().tags.get(typo))?.deletedAt).not.toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(renameButton());
    });

    fireEvent.click(within(status).getByRole('button', { name: en['bulk.undo'] }));

    expect(await within(status).findByText(/^Undone:/u)).toBeTruthy();
    expect((await getDb().tags.get(typo))?.deletedAt).toBeNull();
    expect(await membersOf(typo)).toEqual([1, 2]);
    expect(await membersOf(right)).toEqual([3]);
  });

  it("moves the view to a deleted tag's record when the new name was that tag's", async () => {
    const old = await tagged('automation', []);
    await createUserStores(getDb()).tags.remove(old);
    const typo = await tagged('autmation', [1]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'automation' } });

    save('autmation');

    await waitFor(() => {
      expect(window.location.hash).toBe(`#/?tags=${old}`);
    });
    await heading('Tag: automation');
    expect(await screen.findByText(named(t('tags.head.renamed', { count: 1 })))).toBeTruthy();
    expect(screen.queryByRole('heading', { name: en['tags.head.missing'] })).toBeNull();
    expect(await membersOf(old)).toEqual([1]);
    expect((await getDb().tags.get(typo))?.deletedAt).not.toBeNull();
  });

  it('closes the field and forgets the last change when another tag is shown', async () => {
    const first = await tagged('autmation', [1]);
    const second = await tagged('maps', [2]);
    renderAt(`#/?tags=${first}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'automation' } });
    save('autmation');
    await screen.findByText(named(t('tags.head.renamed', { count: 1 })));
    fireEvent.click(renameButton());

    showTag(second);

    await heading('Tag: maps');
    expect(anyRenameForm()).toBeNull();
    expect(renameButton().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(named(t('tags.head.renamed', { count: 1 })))).toBeNull();
  });

  it('shows the new name in the head at once, before the library reads it again', async () => {
    const id = await tagged('autmation', [1, 2]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'automated' } });
    save('autmation');
    await heading('Tag: automated');

    // A second save within the second: the library's next read waits (USER_DATA_READ_INTERVAL_MS).
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('automated'), { target: { value: 'automatic' } });
    save('automated');
    await waitFor(() => {
      expect(anyRenameForm()).toBeNull();
    });

    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe('Tag: automatic');
  });

  it('words a tag on no repository of the library without a count', async () => {
    const lone = await tagged('autmation', []);
    await tagged('automation', []);
    renderAt(`#/?tags=${lone}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    const field = fieldOf('autmation');
    expect(field.getAttribute('aria-describedby')).toBeNull();

    fireEvent.change(field, { target: { value: 'automation' } });
    save('autmation');

    const merge = await within(formOf('autmation')).findByRole('button', {
      name: named(t('tags.manager.merge', { source: 'autmation', target: 'automation' })),
    });
    expect(describedText(merge)).toBe(plain(t('tags.head.mergeWhyNone', { source: 'autmation' })));
    fireEvent.change(field, { target: { value: 'autoMATION 2' } });
    save('autmation');
    expect(await screen.findByText(en['tags.head.renamedNone'])).toBeTruthy();
  });

  it('says so when the tag of the offer went before the merge', async () => {
    const typo = await tagged('autmation', [1]);
    const right = await tagged('automation', [2]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    fireEvent.change(fieldOf('autmation'), { target: { value: 'automation' } });
    save('autmation');
    const form = formOf('autmation');
    const merge = await within(form).findByRole('button', { name: /^Merge /u });
    await createUserStores(getDb()).tags.remove(right);

    fireEvent.click(merge);

    await waitFor(() => {
      expect(plain(within(form).getByRole('alert').textContent)).toBe(
        plain(t('tags.head.mergeGone', { name: 'automation' })),
      );
    });
    expect(within(form).queryByRole('button', { name: /^Merge /u })).toBeNull();
    expect(window.location.hash).toBe(`#/?tags=${typo}`);
    expect(await membersOf(typo)).toEqual([1]);
    save('autmation');
    await waitFor(() => {
      expect(window.location.hash).toBe(`#/?tags=${right}`);
    });
    expect(await membersOf(right)).toEqual([1]);
  });

  it('offers no rename for a tag that no longer exists', async () => {
    await tagged('autmation', [1]);
    renderAt('#/?tags=t-gone');

    expect(await screen.findByRole('heading', { level: 1, name: en['tags.head.missing'] })).toBe(
      screen.getByRole('heading', { level: 1 }),
    );
    expect(screen.queryByRole('button', { name: en['tags.head.rename'] })).toBeNull();
  });

  it('reads in Hebrew as drawn, with two repositories and the merge offer', async () => {
    const typo = await tagged('אוטמציה', [1, 2]);
    await tagged('אוטומציה', [3]);
    renderAt(`#/?tags=${typo}`, 'he');
    await heading('תג: אוטמציה');
    fireEvent.click(renameButton('he'));
    const form = screen.getByRole('form', { name: named('שינוי השם של אוטמציה') });
    const field = within(form).getByRole('textbox', { name: named('שם חדש ל-אוטמציה') });
    expect(describedText(field)).toBe('השם ישתנה בשני הריפוזיטוריז שמסומנים בתג הזה.');

    fireEvent.change(field, { target: { value: 'אוטומציה' } });
    fireEvent.click(within(form).getByRole('button', { name: 'שמירה' }));

    expect(plain((await within(form).findByRole('alert')).textContent)).toBe(
      'כבר יש תג בשם אוטומציה. למזג את שני התגים?',
    );
    const merge = within(form).getByRole('button', { name: named('מיזוג אוטמציה לתוך אוטומציה') });
    expect(describedText(merge)).toBe(
      'שני הריפוזיטוריז שמסומנים בתג אוטמציה יעברו לתג אוטומציה, והתג אוטמציה יימחק. אפשר לבטל את זה מיד אחר כך.',
    );
  });
});
