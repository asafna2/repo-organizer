// Round 29: the library on fake IndexedDB for the tests of the rename in the head of a tag's view
// (TagRename.test.tsx, TagRename-edges.test.tsx): three repositories, tags made with the stores,
// and the parts of the head and its field, found by their names.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { createRepoStore } from '../../src/features/corpus/repo-store';
import type { SyncStatusState } from '../../src/features/corpus/use-sync-status';
import { LibraryRoute } from '../../src/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '../../src/features/dashboard-ui/user-stores';
import { getDb } from '../../src/shared/db/db';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import type { Locale } from '../../src/shared/i18n/locale';
import { createTranslator } from '../../src/shared/i18n/translate';
import { isLive } from '../../src/shared/sync-meta/sync-meta';
import { storedRepo } from '../fixtures/corpus';
import { plain, renderIn, stubElementWidth } from './ui';

const NOW = Date.parse('2026-11-03T10:00:00Z');

export const t = createTranslator('en');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

/** Empties the user data and stores repositories 1, 2 and 3 (call it before each test). */
export async function resetLibrary(): Promise<void> {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.undoLog, db.folders, db.folderItems].map((table) =>
      table.clear(),
    ),
  );
  await createRepoStore(db).putMany([storedRepo(1), storedRepo(2), storedRepo(3)]);
}

export function renderAt(hash: string, locale: Locale = 'en') {
  window.history.replaceState(null, '', hash);
  return renderIn(
    locale,
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
}

/** Shows the view of another tag, as a press on its chip or the Back button would. */
export function showTag(id: string): void {
  act(() => {
    window.history.replaceState(null, '', `#/?tags=${id}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

/** A tag named `name` on the repositories `repoIds`; its id. */
export async function tagged(name: string, repoIds: readonly number[]): Promise<string> {
  const stores = createUserStores(getDb());
  const created = await stores.tags.create(name);
  if (!created.success) {
    throw new Error(`could not create ${name}`);
  }
  await Promise.all(repoIds.map((repoId) => stores.repoTags.add(repoId, created.data.id)));
  return created.data.id;
}

/** Matches an accessible name or a text, both without t()'s bidi isolates. */
export const named =
  (text: string) =>
  (content: string): boolean =>
    plain(content) === plain(text);

export const heading = (text: string) =>
  screen.findByRole('heading', { level: 1, name: named(text) }, { timeout: 3000 });
export const renameButton = (locale: Locale = 'en') =>
  screen.getByRole('button', { name: (locale === 'en' ? en : he)['tags.head.rename'] });
export const formOf = (name: string) =>
  screen.getByRole('form', { name: named(t('tags.manager.rename', { name })) });
/** The rename form of any tag; the library has forms of its own. */
export const anyRenameForm = () => screen.queryByRole('form', { name: /^Rename\s/u });

export const fieldOf = (name: string): HTMLInputElement => {
  const field = within(formOf(name)).getByRole('textbox', {
    name: named(t('tags.manager.newName', { name })),
  });
  if (!(field instanceof HTMLInputElement)) {
    throw new Error('the name field is not an input');
  }
  return field;
};

/** The text an element points to with aria-describedby. */
export function describedText(element: HTMLElement): string {
  const ids = (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return plain(ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
}

/** The repositories that have the tag, by the live taggings. */
export async function membersOf(tagId: string): Promise<readonly number[]> {
  const taggings = await getDb().repoTags.where('tagId').equals(tagId).filter(isLive).toArray();
  return taggings.map((tagging) => tagging.repoId).toSorted((a, b) => a - b);
}

export function save(name: string): void {
  fireEvent.click(within(formOf(name)).getByRole('button', { name: en['tags.manager.save'] }));
}

/** Opens the field of the tag `name` shown and saves `next` in it. */
export function rename(name: string, next: string): void {
  fireEvent.click(renameButton());
  fireEvent.change(fieldOf(name), { target: { value: next } });
  save(name);
}

/** The merge the field offers once a save hit a name another tag has. */
export function mergeButton(name: string): Promise<HTMLElement> {
  return within(formOf(name)).findByRole('button', { name: /^Merge /u });
}
