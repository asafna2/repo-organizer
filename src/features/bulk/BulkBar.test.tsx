import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BULK_NOW,
  BulkPane,
  barButton,
  bulkStatus,
  bulkStatusText,
  dialogNamed,
  seedViews,
  selectRepo,
} from '../../../tests/support/bulk-ui';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { localDateValue } from '@/features/follow-ups/due-calc';
import { systemTimeZone } from '@/shared/time/zoned-time';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { repoViewsOf } from '../../../tests/support/bulk';

// T6.08 (FR-10): the actions of the bulk bar. Each one asks what to do (a tag by name or one to
// remove, a folder in the tree picker, a follow-up date), then shows the preview: what changes,
// what is already as asked and why, and the warnings. Nothing is written before Apply, and every
// apply leaves a status with Undo, which puts back what the action changed.

const db = getDb();

async function liveTaggings(): Promise<number> {
  return (await db.repoTags.toArray()).filter(isLive).length;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('adding a tag in bulk', () => {
  it('previews before it writes, applies to the selection only, and undoes', async () => {
    const views = await seedViews(db, 4);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.tag']));
    const picker = dialogNamed('Tags of 2 repositories');
    fireEvent.change(within(picker).getByRole('textbox', { name: en['bulk.tag.name'] }), {
      target: { value: 'research' },
    });
    fireEvent.click(within(picker).getByRole('button', { name: en['bulk.tag.addPreview'] }));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByText('2 repositories will change')).toBeDefined();
    expect(within(preview).getByText('A new tag will be created.')).toBeDefined();
    expect(within(preview).getByText('example-user/repo-2')).toBeDefined();
    expect(await db.tags.count()).toBe(0);

    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 2 repositories' }));
    await waitFor(() => {
      expect(bulkStatusText()).toContain('Added the tag research to 2 repositories');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await liveTaggings()).toBe(2);
    // The status says what was done; the way to the history is the bulk area's own link.
    expect(screen.getAllByRole('link', { name: en['bulk.undo.history'] })).toHaveLength(1);

    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));
    await waitFor(() => {
      expect(bulkStatusText()).toContain('Undone: 3 changes are back as they were.');
    });
    expect(await liveTaggings()).toBe(0);
  });

  it('names what is already as asked, and writes nothing on Cancel', async () => {
    await seedViews(db, 3);
    const stores = createUserStores(db);
    const tag = await stores.tags.create('Research');
    const tagId = tag.success ? tag.data.id : '';
    await stores.repoTags.add(1, tagId);
    const views = await repoViewsOf(db);
    renderIn('en', <BulkPane db={db} views={views} vocabulary={tag.success ? [tag.data] : []} />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.tag']));
    const picker = dialogNamed('Tags of 2 repositories');
    fireEvent.change(within(picker).getByRole('textbox', { name: en['bulk.tag.name'] }), {
      target: { value: 'research' },
    });
    fireEvent.click(within(picker).getByRole('button', { name: en['bulk.tag.addPreview'] }));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByText('1 repository will change')).toBeDefined();
    expect(within(preview).getByText('1 already has the tag')).toBeDefined();
    expect(within(preview).queryByText('A new tag will be created.')).toBeNull();
    fireEvent.click(within(preview).getByRole('button', { name: en['bulk.cancel'] }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await liveTaggings()).toBe(1);
    expect(bulkStatusText()).toBe('');
  });

  it('removes a tag the selected repositories have', async () => {
    await seedViews(db, 3);
    const stores = createUserStores(db);
    const tag = await stores.tags.create('rust');
    await stores.repoTags.add(2, tag.success ? tag.data.id : '');
    const views = await repoViewsOf(db);
    renderIn('en', <BulkPane db={db} views={views} vocabulary={tag.success ? [tag.data] : []} />);
    selectRepo(2);
    selectRepo(3);

    fireEvent.click(barButton(en['bulk.action.tag']));
    const picker = dialogNamed('Tags of 2 repositories');
    fireEvent.change(within(picker).getByRole('combobox', { name: en['bulk.tag.pick'] }), {
      target: { value: tag.success ? tag.data.id : '' },
    });
    fireEvent.click(within(picker).getByRole('button', { name: en['bulk.tag.removePreview'] }));
    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByText('1 does not have the tag')).toBeDefined();
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 1 repository' }));

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Removed the tag rust from 1 repository');
    });
    expect(await liveTaggings()).toBe(0);
  });
});

describe('the other bulk actions', () => {
  it('puts the selection in a folder chosen in the tree picker', async () => {
    const views = await seedViews(db, 3);
    const folder = await createUserStores(db).folders.create({ name: 'Reading' });
    const folders = folder.success ? [folder.data] : [];
    renderIn('en', <BulkPane db={db} views={views} folders={folders} />);
    selectRepo(1);
    selectRepo(3, 'Select', true);

    fireEvent.click(barButton(en['bulk.action.folder']));
    const picker = dialogNamed('Folder of 3 repositories');
    // One folder at a time: a single-select tree, its chosen folder selected, not checked.
    const tree = within(picker).getByRole('tree', { name: en['bulk.folder.tree'] });
    expect(tree.hasAttribute('aria-multiselectable')).toBe(false);
    const reading = within(picker).getByRole('treeitem', { name: /Reading/u });
    fireEvent.click(reading);
    expect(reading.getAttribute('aria-selected')).toBe('true');
    expect(reading.hasAttribute('aria-checked')).toBe(false);
    fireEvent.click(within(picker).getByRole('button', { name: en['bulk.folder.add'] }));
    fireEvent.click(
      within(dialogNamed(en['bulk.preview.title'])).getByRole('button', {
        name: 'Apply to 3 repositories',
      }),
    );

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Put 3 repositories in the folder Reading');
    });
    expect((await db.folderItems.toArray()).filter(isLive)).toHaveLength(3);
  });

  it('sets a follow-up from a quick pick', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.followUp']));
    const picker = dialogNamed('Follow-up of 2 repositories');
    fireEvent.click(within(picker).getByRole('button', { name: en['followUps.pick.inWeek'] }));
    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByText(/^Set the follow-up to /u)).toBeDefined();
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 2 repositories' }));

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Set a follow-up on 2 repositories');
    });
    expect(await db.followUps.count()).toBe(2);
  });

  it('hints today as the earliest custom date, as the follow-up picker does', async () => {
    // Phase 5 review L6: a hint for the calendar only; an earlier date is still taken (due at once).
    const views = await seedViews(db, 1);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);

    fireEvent.click(barButton(en['bulk.action.followUp']));

    const date = within(dialogNamed('Follow-up of 1 repository')).getByLabelText(
      en['followUps.picker.date'],
    );
    expect(date.getAttribute('min')).toBe(localDateValue(BULK_NOW, systemTimeZone()));
    expect(date.closest('form')?.noValidate).toBe(true);
  });

  it('says when there is nothing to apply, and offers no apply', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);
    selectRepo(1);
    selectRepo(2);

    fireEvent.click(barButton(en['bulk.action.save']));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(
      within(preview).getByText('2 are starred or yours, so they are in the library already'),
    ).toBeDefined();
    expect(within(preview).getByText(en['bulk.preview.nothing'])).toBeDefined();
    expect(within(preview).queryByRole('button', { name: /^Apply/u })).toBeNull();
  });
});

describe('the way to the undo history', () => {
  it('links to the undo history from the library, with or without a selection', async () => {
    const views = await seedViews(db, 2);
    renderIn('en', <BulkPane db={db} views={views} />);

    const link = screen.getByRole('link', { name: en['bulk.undo.history'] });
    expect(link.getAttribute('href')).toBe('#/history');
    selectRepo(1);
    expect(screen.getByRole('link', { name: en['bulk.undo.history'] })).toBe(link);
  });
});

describe('the bulk actions in Hebrew', () => {
  it('previews in Hebrew', async () => {
    const views = await seedViews(db, 2);
    renderIn('he', <BulkPane db={db} views={views} />);
    selectRepo(1, 'בחירת');
    selectRepo(2, 'בחירת');

    fireEvent.click(barButton(he['bulk.action.tag'], he['bulk.bar.label']));
    const picker = dialogNamed('התגים של שני ריפוזיטוריז');
    fireEvent.change(within(picker).getByRole('textbox', { name: he['bulk.tag.name'] }), {
      target: { value: 'מחקר' },
    });
    fireEvent.click(within(picker).getByRole('button', { name: he['bulk.tag.addPreview'] }));

    const preview = dialogNamed(he['bulk.preview.title']);
    expect(plain(within(preview).getByText('שני ריפוזיטוריז ישתנו').textContent)).toBe(
      'שני ריפוזיטוריז ישתנו',
    );
    expect(within(preview).getByRole('button', { name: 'החלה על שני ריפוזיטוריז' })).toBeDefined();
  });
});
