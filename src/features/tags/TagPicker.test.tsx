import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { TagPicker } from './TagPicker';

// T3.09: tagging from the keyboard alone. Typing filters the tags; Enter adds the highlighted
// tag, or creates the typed one; the arrows move through the options; Escape closes the list
// without closing the pane around it; each tag on the repository has its own remove button.

let stores: UserStores;

async function tagNamesOf(repoId: number): Promise<readonly string[]> {
  const records = await stores.repoTags.listByRepo(repoId);
  const tags = await Promise.all(records.map((record) => stores.tags.findById(record.tagId)));
  return tags.map((tag) => tag?.name ?? '?').toSorted();
}

async function made(name: string): Promise<Tag> {
  const tag = await stores.tags.create(name);
  if (!tag.success) {
    throw new Error('the tag was not created');
  }
  return tag.data;
}

function renderPicker(props: { current?: readonly Tag[]; vocabulary?: readonly Tag[] } = {}) {
  return renderIn(
    'en',
    <TagPicker
      repoId={1}
      current={props.current ?? []}
      vocabulary={props.vocabulary ?? []}
      tagStore={stores.tags}
      repoTagStore={stores.repoTags}
    />,
  );
}

function input(name: string = en['tags.picker.label']): HTMLElement {
  return screen.getByRole('combobox', { name });
}

function type(text: string, target: HTMLElement = input()): void {
  fireEvent.change(target, { target: { value: text } });
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.tags.clear(), db.repoTags.clear()]);
  stores = createUserStores(db);
});

describe('TagPicker', () => {
  it('creates a typed tag and puts it on the repository with Enter', async () => {
    renderPicker();
    input().focus();
    type('research');
    fireEvent.keyDown(input(), { key: 'Enter' });

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['research']);
    });
    expect(plain(screen.getByRole('status').textContent)).toBe('Tag research added.');
    expect(input()).toHaveProperty('value', '');
    expect(document.activeElement).toBe(input());
  });

  it('suggests existing tags, and the arrows and Enter add one without a new tag', async () => {
    const hooks = await made('react-hooks');
    const rust = await made('rust');
    renderPicker({ vocabulary: [hooks, rust] });
    type('r');

    const list = screen.getByRole('listbox', { name: en['tags.picker.options'] });
    const options = within(list).getAllByRole('option');
    expect(options.map((option) => plain(option.textContent))).toEqual([
      'react-hooks',
      'rust',
      'Create the tag r',
    ]);
    expect(input().getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    expect(input().getAttribute('aria-activedescendant')).toBe(options[1]?.id);
    fireEvent.keyDown(input(), { key: 'Enter' });

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['rust']);
    });
    expect((await stores.tags.list()).length).toBe(2);
  });

  it('adds the existing tag of the same name, whatever its case', async () => {
    const rust = await made('Rust');
    renderPicker({ vocabulary: [rust] });
    type('rust');

    expect(screen.queryByText('Create the tag rust')).toBeNull();
    fireEvent.keyDown(input(), { key: 'Enter' });

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['Rust']);
    });
  });

  it('does not offer the tags the repository already has', async () => {
    const rust = await made('rust');
    const go = await made('go');
    renderPicker({ current: [rust], vocabulary: [go, rust] });
    type('');
    fireEvent.keyDown(input(), { key: 'ArrowDown' });

    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => plain(option.textContent))).toEqual(['go']);
  });

  it('removes a tag with its own button', async () => {
    const rust = await made('rust');
    await stores.repoTags.add(1, rust.id);
    renderPicker({ current: [rust], vocabulary: [rust] });

    fireEvent.click(screen.getByRole('button', { name: /Remove tag .?rust/u }));

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual([]);
    });
    expect(plain(screen.getByRole('status').textContent)).toBe('Tag rust removed.');
  });

  // Review M3: the remove button goes away once the tag is gone, so the focus goes to the field.
  it('gives the focus to the field when a tag is removed', async () => {
    const rust = await made('rust');
    await stores.repoTags.add(1, rust.id);
    renderPicker({ current: [rust], vocabulary: [rust] });
    const remove = screen.getByRole('button', { name: /Remove tag .?rust/u });
    remove.focus();
    fireEvent.click(remove);

    expect(document.activeElement).toBe(input());
    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual([]);
    });
  });

  // Review M7: a pointer can pick an option too; pressing it keeps the focus in the field.
  it('adds an option picked with the pointer', async () => {
    const rust = await made('rust');
    renderPicker({ vocabulary: [rust] });
    input().focus();
    type('r');
    const option = within(screen.getByRole('listbox')).getAllByRole('option')[0];
    if (option === undefined) {
      throw new Error('no option');
    }

    expect(fireEvent.mouseDown(option)).toBe(false);
    fireEvent.click(option);

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['rust']);
    });
    expect(document.activeElement).toBe(input());
  });

  it('closes the open list on Escape without passing the key on, then passes it on', () => {
    const onKeyDown = vi.fn();
    renderIn(
      'en',
      <div onKeyDown={onKeyDown}>
        <TagPicker
          repoId={1}
          current={[]}
          vocabulary={[]}
          tagStore={stores.tags}
          repoTagStore={stores.repoTags}
        />
      </div>,
    );
    type('new');
    expect(screen.getByRole('listbox')).toBeDefined();

    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onKeyDown).not.toHaveBeenCalled();

    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('refuses a name that is too long and creates nothing', async () => {
    renderPicker();
    type('x'.repeat(41));
    fireEvent.keyDown(input(), { key: 'Enter' });

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'A tag name can have up to 40 characters.',
    );
    expect(await stores.tags.list()).toEqual([]);
  });

  it('keeps the next tag a fast typist enters while the first one is still saving', async () => {
    const release = Promise.withResolvers<undefined>();
    const slow = {
      add: vi.fn<UserStores['repoTags']['add']>(async (repoId, tagId) => {
        await release.promise;
        return stores.repoTags.add(repoId, tagId);
      }),
      remove: stores.repoTags.remove,
    };
    renderIn(
      'en',
      <TagPicker
        repoId={1}
        current={[]}
        vocabulary={[]}
        tagStore={stores.tags}
        repoTagStore={slow}
      />,
    );
    type('first');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(input()).toHaveProperty('value', '');
    type('second');
    fireEvent.keyDown(input(), { key: 'Enter' });
    type('third, still typing');

    release.resolve(undefined);

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['first', 'second']);
    });
    expect(input()).toHaveProperty('value', 'third, still typing');
  });

  it('tags in Hebrew from the keyboard in a right-to-left page', async () => {
    renderIn(
      'he',
      <TagPicker
        repoId={1}
        current={[]}
        vocabulary={[]}
        tagStore={stores.tags}
        repoTagStore={stores.repoTags}
      />,
    );
    const field = input(he['tags.picker.label']);
    expect(field.getAttribute('dir')).toBe('auto');
    type('מחקר', field);
    expect(plain(screen.getByRole('option').textContent)).toBe('יצירת התג מחקר');
    fireEvent.keyDown(field, { key: 'Enter' });

    await waitFor(async () => {
      expect(await tagNamesOf(1)).toEqual(['מחקר']);
    });
    expect(plain(screen.getByRole('status').textContent)).toBe('התג מחקר נוסף.');
  });
});
