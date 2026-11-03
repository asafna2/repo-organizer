import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BulkPane,
  barButton,
  bulkStatus,
  bulkStatusText,
  dialogNamed,
  seedViews,
} from '../../../tests/support/bulk-ui';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { repoViewsOf } from '../../../tests/support/bulk';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';

// T6.10 (FR-11, D20): "Suggest tags" in the bulk bar reviews the suggestions of the selected
// repositories (topics and languages on at least 5 of them, at most 30). Nothing is created without
// approval: a suggestion is accepted or rejected, renamed, mapped to a live tag or merged into
// another, and only the accepted ones reach the bulk plan, its preview and the undo log.

const db = getDb();

async function seedTopics(): Promise<void> {
  await seedViews(db, 6, (id) => ({
    topics: id <= 5 ? ['react-native', 'cli'] : [],
    language: null,
  }));
}

function renderPane(vocabulary: readonly Tag[] = []) {
  return repoViewsOf(db).then((views) =>
    renderIn('en', <BulkPane db={db} views={views} vocabulary={vocabulary} />),
  );
}

function openReview(): HTMLElement {
  fireEvent.click(screen.getByRole('checkbox', { name: en['bulk.selectAll'] }));
  fireEvent.click(barButton(en['bulk.action.autoTag']));
  return dialogNamed(en['autoTag.title']);
}

function itemOf(review: HTMLElement, term: string): HTMLElement {
  const list = within(review).getByRole('list', { name: en['autoTag.list'] });
  // By the item's heading: the selects of every item list the tag names too.
  const item = within(list)
    .getAllByRole('listitem')
    .find((each) => plain(within(each).getByRole('heading').textContent) === term);
  if (item === undefined) {
    throw new Error(`no suggestion ${term}`);
  }
  return item;
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  await Promise.all(db.tables.map((table) => table.clear()));
  window.history.replaceState(null, '', '#');
});

describe('the auto-tag review', () => {
  it('lists the suggestions and creates nothing without approval', async () => {
    await seedTopics();
    await renderPane();

    const review = openReview();
    expect(within(review).getAllByRole('listitem')).toHaveLength(2);
    const preview = within(review).getByRole<HTMLButtonElement>('button', {
      name: 'Preview 0 accepted tags',
    });
    expect(preview.disabled).toBe(true);
    fireEvent.click(within(review).getByRole('button', { name: en['bulk.cancel'] }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await db.tags.count()).toBe(0);
  });

  it('applies an accepted, renamed suggestion through the preview, and undoes it', async () => {
    await seedTopics();
    await renderPane();
    const review = openReview();
    const cli = itemOf(review, 'cli');

    fireEvent.change(within(cli).getByRole('textbox'), { target: { value: 'command-line' } });
    fireEvent.click(within(cli).getByRole('button', { name: en['autoTag.accept'] }));
    expect(
      within(cli).getByRole('button', { name: en['autoTag.accept'] }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(review).getByRole('button', { name: 'Preview 1 accepted tag' }));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).getByText('5 repositories will change')).toBeDefined();
    expect(within(preview).getByText('A new tag will be created.')).toBeDefined();
    expect(await db.tags.count()).toBe(0);
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 5 repositories' }));

    await waitFor(() => {
      expect(bulkStatusText()).toContain('Tagged 5 repositories from the suggestions');
    });
    const [tag] = await db.tags.toArray();
    expect(tag?.name).toBe('command-line');
    const taggings = (await db.repoTags.toArray()).filter(isLive);
    expect(taggings.map((record) => record.origin)).toEqual(
      Array.from({ length: 5 }, () => 'suggested'),
    );

    fireEvent.click(within(bulkStatus()).getByRole('button', { name: en['bulk.undo'] }));
    await waitFor(async () => {
      expect((await db.repoTags.toArray()).filter(isLive)).toEqual([]);
    });
  });

  it('maps a suggestion to a live tag and merges another into it', async () => {
    await seedTopics();
    const existing = await createUserStores(db).tags.create('React Native');
    const vocabulary = existing.success ? [existing.data] : [];
    await renderPane(vocabulary);
    const review = openReview();

    const reactNative = itemOf(review, 'React Native');
    expect(
      within(reactNative).getByRole<HTMLSelectElement>('combobox', { name: /^Tag for/u }).value,
    ).toBe(existing.success ? existing.data.id : '');
    const cli = itemOf(review, 'cli');
    fireEvent.change(within(cli).getByRole('combobox', { name: /^Merge/u }), {
      target: { value: 'react native' },
    });
    expect(plain(cli.textContent)).toContain('Merged into React Native');
    fireEvent.click(within(reactNative).getByRole('button', { name: en['autoTag.accept'] }));
    fireEvent.click(within(review).getByRole('button', { name: 'Preview 1 accepted tag' }));

    const preview = dialogNamed(en['bulk.preview.title']);
    expect(within(preview).queryByText('A new tag will be created.')).toBeNull();
    fireEvent.click(within(preview).getByRole('button', { name: 'Apply to 5 repositories' }));

    await waitFor(async () => {
      expect((await db.repoTags.toArray()).filter(isLive)).toHaveLength(5);
    });
    expect(await db.tags.count()).toBe(1);
  });
});
