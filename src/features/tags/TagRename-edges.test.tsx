import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  anyRenameForm,
  heading,
  mergeButton,
  rename,
  renameButton,
  renderAt,
  resetLibrary,
  save,
  showTag,
  t,
  tagged,
  fieldOf,
  named,
} from '../../../tests/support/tag-rename';
import { undoLocal } from '@/features/bulk/bulk-runs';
import { createTagActions } from '@/features/bulk/tag-actions';
import { uiSyncMeta } from '@/features/dashboard-ui/ui-sync-meta';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';

// Round 29, code review: the edges of the rename in the head of a tag's view. A write that ends
// after the view went to another tag leaves that view alone; the view follows a merge or a
// revived record only once the library has read it, so it never shows the tag left as missing
// or its repositories as none, and offers Undo only then; one write runs at a time; Undo and a tag deleted under the open
// field leave the focus on the head; Escape anywhere in the form closes it and goes no further.

beforeEach(resetLibrary);

/** Lets a write that was under way end. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  });
}

/** Every text `read` gives after a change of the page, until `stop`. */
function watch(read: () => string) {
  const seen = { current: [] as readonly string[] };
  const observer = new MutationObserver(() => {
    seen.current = [...seen.current, read()];
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  return {
    seen,
    stop: () => {
      observer.disconnect();
    },
  };
}

describe('the rename in the head of a tag view, at its edges (round 29)', () => {
  it('leaves the view alone when a merge ends after another tag is shown', async () => {
    const typo = await tagged('autmation', [1]);
    await tagged('automation', [2]);
    const other = await tagged('maps', [3]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    rename('autmation', 'automation');
    const merge = await mergeButton('autmation');

    fireEvent.click(merge);
    showTag(other);

    await waitFor(async () => {
      expect((await getDb().tags.get(typo))?.deletedAt).not.toBeNull();
    });
    await settle();
    await heading('Tag: maps');
    expect(window.location.hash).toBe(`#/?tags=${other}`);
    const line = t('undo.label.mergeTag', { name: 'autmation', target: 'automation' });
    expect(screen.queryByText(named(line))).toBeNull();
    expect(document.activeElement).not.toBe(renameButton());
  });

  it("never shows an empty view while a deleted tag's record comes back", async () => {
    const old = await tagged('automation', []);
    await createUserStores(getDb()).tags.remove(old);
    const typo = await tagged('autmation', [1]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    const empty = watch(() => (screen.queryByText(en['empty.title']) === null ? '' : 'empty'));
    const heads = watch(() => screen.queryByRole('heading', { level: 1 })?.textContent ?? '');

    rename('autmation', 'automation');

    await waitFor(() => {
      expect(window.location.hash).toBe(`#/?tags=${old}`);
    });
    await heading('Tag: automation');
    empty.stop();
    heads.stop();
    expect(empty.seen.current).not.toContain('empty');
    expect(heads.seen.current).not.toContain(en['tags.head.missing']);
    expect(screen.getByText(t('repos.shown', { count: 1 }))).toBeTruthy();
  });

  it('offers Undo only once the library has read the merge, on the tag merged into', async () => {
    const typo = await tagged('autmation', [1]);
    const right = await tagged('automation', [2]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    rename('autmation', 'automation');
    const merge = await mergeButton('autmation');
    const undoOn = watch(() =>
      screen.queryByRole('button', { name: en['bulk.undo'] }) === null ? '' : window.location.hash,
    );

    fireEvent.click(merge);

    await screen.findByRole('button', { name: en['bulk.undo'] }, { timeout: 3000 });
    undoOn.stop();
    expect(undoOn.seen.current).not.toContain(`#/?tags=${typo}`);
    expect(window.location.hash).toBe(`#/?tags=${right}`);
  });

  it('writes once when Save is pressed twice', async () => {
    const id = await tagged('autmation', [1]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    const puts = vi.spyOn(getDb().tags, 'put');

    rename('autmation', 'automation');
    save('autmation');

    await heading('Tag: automation');
    await settle();
    expect(puts).toHaveBeenCalledTimes(1);
    puts.mockRestore();
  });

  it('gives the focus back to Rename after an undo', async () => {
    const typo = await tagged('autmation', [1]);
    const right = await tagged('automation', [2]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    rename('autmation', 'automation');
    fireEvent.click(await mergeButton('autmation'));
    await waitFor(() => {
      expect(window.location.hash).toBe(`#/?tags=${right}`);
    });
    const undo = await screen.findByRole('button', { name: en['bulk.undo'] });
    undo.focus();

    fireEvent.click(undo);

    expect(await screen.findByText(/^Undone:/u)).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(renameButton());
    });
  });

  it('closes the field when the tag is deleted elsewhere, the heading taking the focus', async () => {
    const id = await tagged('autmation', [1]);
    renderAt(`#/?tags=${id}`);
    await heading('Tag: autmation');
    fireEvent.click(renameButton());
    await waitFor(() => {
      expect(document.activeElement).toBe(fieldOf('autmation'));
    });
    const db = getDb();
    const deps = { meta: uiSyncMeta(db) };

    const removed = await createTagActions(db, deps).remove(id);

    const missing = await heading(en['tags.head.missing']);
    expect(anyRenameForm()).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(missing);
    });
    // The tag comes back (its delete undone elsewhere): the field stays closed.
    const entryId = removed.success ? removed.data.entryId : null;
    if (entryId === null) {
      throw new Error('the delete has no undo entry');
    }
    await undoLocal(db, deps, entryId, t);
    await heading('Tag: autmation');
    expect(anyRenameForm()).toBeNull();
    expect(renameButton().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(missing);
  });

  it('closes on Escape from its buttons too, and the key goes no further', async () => {
    const typo = await tagged('autmation', [1]);
    await tagged('automation', [2]);
    renderAt(`#/?tags=${typo}`);
    await heading('Tag: autmation');
    rename('autmation', 'automation');
    const merge = await mergeButton('autmation');
    const reached = vi.fn();
    document.addEventListener('keydown', reached);

    const kept = fireEvent.keyDown(merge, { key: 'Escape' });

    document.removeEventListener('keydown', reached);
    expect(kept).toBe(false);
    expect(reached).not.toHaveBeenCalled();
    expect(anyRenameForm()).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(renameButton());
    });
    expect(within(document.body).queryByRole('alert')).toBeNull();
  });
});
