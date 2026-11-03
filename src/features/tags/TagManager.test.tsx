import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { createTagActions, type TagActions } from '@/features/bulk/tag-actions';
import { createUserStores, uiSyncMeta, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { err } from '@/shared/result';
import { TagManager } from './TagManager';

// T3.09, FR-03: one vocabulary for every source. The manager lists each tag with the number of
// repositories that have it, renames it (a clash with another tag offers a merge), changes its
// color and deletes it from every repository after a second, explicit step.

let stores: UserStores;

async function made(name: string, repoIds: readonly number[] = []): Promise<Tag> {
  const tag = await stores.tags.create(name);
  if (!tag.success) {
    throw new Error('the tag was not created');
  }
  await Promise.all(repoIds.map((repoId) => stores.repoTags.add(repoId, tag.data.id)));
  return tag.data;
}

function renderManager(locale: 'en' | 'he' = 'en') {
  return renderIn(locale, <TagManager db={getDb()} tagStore={stores.tags} />);
}

function rowOf(name: string): HTMLElement {
  const row = screen.getByText(name).closest('li');
  if (row === null) {
    throw new Error(`no row for ${name}`);
  }
  return row;
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.tags.clear(), db.repoTags.clear()]);
  stores = createUserStores(db);
});

describe('TagManager', () => {
  it('lists every live tag with the number of its repositories', async () => {
    await made('research', [1, 2]);
    await made('rust', [3]);
    renderManager();

    await waitFor(() => {
      expect(screen.getByText('research')).toBeDefined();
    });
    expect(plain(within(rowOf('research')).getByText(/repositories/u).textContent)).toBe(
      '2 repositories',
    );
    expect(plain(within(rowOf('rust')).getByText(/repository/u).textContent)).toBe('1 repository');
  });

  // Review M4: a failed read is said, not shown as an empty or silent list.
  it('says so when the tags could not be read', async () => {
    const broken = {
      tags: {
        orderBy: () => {
          throw new Error('the database refused the read');
        },
      },
    };
    renderIn(
      'en',
      <TagManager db={broken as unknown as UserStores['db']} tagStore={stores.tags} />,
    );

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(en['errors.tags.read']);
  });

  it('says when there are no tags', async () => {
    renderManager();

    expect(await screen.findByText(en['tags.manager.empty'])).toBeDefined();
  });

  it('renames a tag from the keyboard', async () => {
    const tag = await made('reserch', [1]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Rename .?reserch/u }));
    const field = screen.getByRole('textbox', { name: /New name for .?reserch/u });
    fireEvent.change(field, { target: { value: 'research' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    await waitFor(async () => {
      expect((await stores.tags.findById(tag.id))?.name).toBe('research');
    });
  });

  it('offers a merge when the new name belongs to another tag', async () => {
    const source = await made('js', [1]);
    const target = await made('javascript', [2]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Rename .?js/u }));
    fireEvent.change(screen.getByRole('textbox', { name: /New name for .?js/u }), {
      target: { value: 'JavaScript' },
    });
    fireEvent.click(screen.getByRole('button', { name: en['tags.manager.save'] }));

    const merge = await screen.findByRole('button', { name: /Merge .?js.? into .?javascript/u });
    expect(plain(screen.getByRole('alert').textContent)).toContain('javascript');
    fireEvent.click(merge);

    await waitFor(async () => {
      expect(await stores.tags.findById(source.id)).toBeNull();
    });
    const onTarget = await stores.repoTags.listByRepo(1);
    expect(onTarget.map((record) => record.tagId)).toEqual([target.id]);
  });

  it('changes the color of a tag', async () => {
    const tag = await made('design');
    renderManager();
    const select = await screen.findByRole('combobox', { name: /Color of .?design/u });
    fireEvent.change(select, { target: { value: 'leaf' } });

    await waitFor(async () => {
      expect((await stores.tags.findById(tag.id))?.color).toBe('leaf');
    });
  });

  it('deletes a tag after the second step only', async () => {
    const tag = await made('old', [1]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Delete .?old/u }));
    expect(await stores.tags.findById(tag.id)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Delete .?old.? from every repository/u }));

    await waitFor(async () => {
      expect(await stores.tags.findById(tag.id)).toBeNull();
    });
    expect(await stores.repoTags.listByRepo(1)).toEqual([]);
  });

  // Review M3: the rename form and the delete step go away; the focus goes somewhere stable.
  it('returns the focus to the rename button after a rename is saved or cancelled', async () => {
    await made('reserch', [1]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Rename .?reserch/u }));
    const field = screen.getByRole('textbox', { name: /New name for .?reserch/u });
    field.focus();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Rename .?reserch/u }));

    fireEvent.click(screen.getByRole('button', { name: /Rename .?reserch/u }));
    const again = screen.getByRole('textbox', { name: /New name for .?reserch/u });
    again.focus();
    fireEvent.change(again, { target: { value: 'research' } });
    fireEvent.keyDown(again, { key: 'Enter' });

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: /Rename .?research/u }),
      );
    });
  });

  it('moves the focus to the list heading after a delete', async () => {
    await made('old', [1]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Delete .?old/u }));
    const confirm = screen.getByRole('button', { name: /Delete .?old.? from every repository/u });
    confirm.focus();
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: en['tags.manager.title'] }),
      );
    });
  });

  // Review L5: a merge that fails says so.
  it('says so when a merge fails', async () => {
    await made('js', [1]);
    await made('javascript', [2]);
    // T6.06: a merge goes through the undoable tag actions.
    const actions = createTagActions(getDb(), { meta: uiSyncMeta(getDb()) });
    const failing = {
      ...actions,
      merge: vi.fn<TagActions['merge']>(() =>
        Promise.resolve(
          err({ code: 'storage' as const, messageKey: 'errors.userData.storage' as const }),
        ),
      ),
    };
    renderIn('en', <TagManager db={getDb()} tagStore={stores.tags} tagActions={failing} />);
    fireEvent.click(await screen.findByRole('button', { name: /Rename .?js/u }));
    fireEvent.change(screen.getByRole('textbox', { name: /New name for .?js/u }), {
      target: { value: 'javascript' },
    });
    fireEvent.click(screen.getByRole('button', { name: en['tags.manager.save'] }));
    fireEvent.click(await screen.findByRole('button', { name: /Merge .?js.? into .?javascript/u }));

    await waitFor(() => {
      expect(plain(screen.getByRole('alert').textContent)).toBe(en['errors.userData.storage']);
    });
    expect(failing.merge).toHaveBeenCalledTimes(1);
  });

  it('works in Hebrew', async () => {
    await made('מחקר', [1, 2]);
    renderManager('he');

    expect(await screen.findByText('מחקר')).toBeDefined();
    expect(screen.getByRole('heading', { name: he['tags.manager.title'] })).toBeDefined();
    expect(plain(within(rowOf('מחקר')).getByText(/ריפוזיטוריז/u).textContent)).toBe(
      'שני ריפוזיטוריז',
    );
  });
});
