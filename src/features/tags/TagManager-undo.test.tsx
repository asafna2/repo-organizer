import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { bulkStatus, bulkStatusText } from '../../../tests/support/bulk-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { TagManager } from './TagManager';

// T6.06 (UI): the tag manager deletes and merges through the undo log (createTagActions), says
// that both can be undone, and right after either one offers Undo, which brings the tag back with
// its repositories.

let stores: UserStores;

async function made(name: string, repoIds: readonly number[]): Promise<Tag> {
  const tag = await stores.tags.create(name);
  if (!tag.success) {
    throw new Error('the tag was not created');
  }
  await Promise.all(repoIds.map((repoId) => stores.repoTags.add(repoId, tag.data.id)));
  return tag.data;
}

function renderManager() {
  return renderIn('en', <TagManager db={getDb()} tagStore={stores.tags} />);
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all(db.tables.map((table) => table.clear()));
  stores = createUserStores(db);
});

describe('TagManager with undo', () => {
  it('says that deleting or merging a tag can be undone', async () => {
    await made('research', [1]);
    renderManager();

    expect(await screen.findByText(en['history.tags'])).toBeDefined();
  });

  it('deletes a tag in use undoably: Undo brings it back with its repositories', async () => {
    const tag = await made('research', [1, 2]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Delete .?research/u }));
    fireEvent.click(
      screen.getByRole('button', { name: /Delete .?research.? from every repository/u }),
    );

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Deleted the tag research, which 2 repositories had');
    });
    expect(await stores.tags.findById(tag.id)).toBeNull();

    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));

    await waitFor(async () => {
      expect((await stores.tags.findById(tag.id))?.name).toBe('research');
    });
    expect((await stores.repoTags.listByRepo(2)).map((record) => record.tagId)).toEqual([tag.id]);
    expect(plain((await screen.findByText('2 repositories')).textContent)).toBe('2 repositories');
  });

  it('merges undoably: Undo gives the source tag its repositories back', async () => {
    const source = await made('js', [1]);
    const target = await made('javascript', [2]);
    renderManager();
    fireEvent.click(await screen.findByRole('button', { name: /Rename .?js/u }));
    fireEvent.change(screen.getByRole('textbox', { name: /New name for .?js/u }), {
      target: { value: 'JavaScript' },
    });
    fireEvent.click(screen.getByRole('button', { name: en['tags.manager.save'] }));
    fireEvent.click(await screen.findByRole('button', { name: /Merge .?js.? into .?javascript/u }));

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Merged the tag js into javascript');
    });
    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));

    await waitFor(async () => {
      expect((await stores.tags.findById(source.id))?.name).toBe('js');
    });
    expect((await stores.repoTags.listByRepo(1)).map((record) => record.tagId)).toEqual([
      source.id,
    ]);
    expect((await stores.repoTags.listByRepo(2)).map((record) => record.tagId)).toEqual([
      target.id,
    ]);
  });
});
