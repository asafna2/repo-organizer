import { fireEvent, screen, within } from '@testing-library/react';
import { useMemo, type ReactElement } from 'react';
import { vi } from 'vitest';
import {
  LibraryServicesProvider,
  STORED_GITHUB,
  type GitHubAccess,
} from '../../src/features/dashboard-ui/library-services';
import { LibraryPane } from '../../src/features/dashboard-ui/LibraryPane';
import { useHashState } from '../../src/features/dashboard-ui/use-hash-state';
import { createUserStores } from '../../src/features/dashboard-ui/user-stores';
import { FolderInfoProvider, folderInfoOf } from '../../src/features/folders/folder-context';
import { buildFolderTree } from '../../src/features/folders/folder-tree';
import type { RepoView } from '../../src/features/search/repo-view';
import type { ListMode } from '../../src/features/settings/settings-schema';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import type { Folder, Repo, Tag } from '../../src/shared/db/types';
import { storedRepo } from '../fixtures/corpus';
import { repoViewsOf } from './bulk';
import { plain } from './ui';

// Shared helpers for the Phase 6 UI tests (T6.08, T6.10, T6.13): a library pane over the test
// database with the page's services and folder tree, as the library route wires it.

const NOW = Date.parse('2026-11-03T12:00:00Z');

export interface BulkPaneProps {
  readonly db: RepoOrganizerDb;
  readonly views: readonly RepoView[];
  readonly vocabulary?: readonly Tag[];
  readonly folders?: readonly Folder[];
  readonly canWriteStars?: boolean;
  readonly github?: GitHubAccess;
  readonly mode?: ListMode;
  /** The route's part of the list key (a folder id), as FolderView passes it. */
  readonly viewKey?: string;
}

export function BulkPane(props: BulkPaneProps): ReactElement {
  const { db, views, vocabulary = [], folders = [], canWriteStars = false } = props;
  const { query, setQuery } = useHashState();
  const stores = useMemo(() => createUserStores(db), [db]);
  const services = useMemo(
    () => ({ stores, vocabulary, canWriteStars, github: props.github ?? STORED_GITHUB }),
    [stores, vocabulary, canWriteStars, props.github],
  );
  const info = useMemo(() => folderInfoOf(buildFolderTree(folders)), [folders]);
  return (
    <LibraryServicesProvider value={services}>
      <FolderInfoProvider value={info}>
        <LibraryPane
          {...{ views, query, setQuery }}
          shown={views}
          facets={[]}
          listMode={props.mode ?? 'cards'}
          onListModeChange={vi.fn()}
          openId={null}
          onOpen={vi.fn()}
          now={NOW}
          banner={null}
          {...(props.viewKey === undefined ? {} : { viewKey: props.viewKey })}
        />
      </FolderInfoProvider>
    </LibraryServicesProvider>
  );
}

/** Repositories 1..count (starred by default) in `db`, and their views. */
export async function seedViews(
  db: RepoOrganizerDb,
  count: number,
  overrides: (id: number) => Partial<Repo> = () => ({}),
): Promise<readonly RepoView[]> {
  await db.repos.bulkPut(
    Array.from({ length: count }, (_, index) => storedRepo(index + 1, overrides(index + 1))),
  );
  return repoViewsOf(db);
}

/** Starts selection mode with the "Select" toggle of the bulk area, unless it is on. */
export function startSelecting(): void {
  const toggle = document.querySelector<HTMLElement>('[data-bulk-mode]');
  if (toggle === null) {
    throw new Error('no selection mode toggle');
  }
  if (toggle.getAttribute('aria-pressed') !== 'true') {
    fireEvent.click(toggle);
  }
}

/**
 * Clicks the select box of repository `id` (`label` is "Select" in English), in selection mode:
 * the boxes show only then (NFR-04).
 */
export function selectRepo(id: number, label = 'Select', shiftKey = false): void {
  startSelecting();
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: (name) => plain(name) === `${label} example-user/repo-${String(id)}`,
    }),
    { shiftKey },
  );
}

/** The open dialog named `name`. */
export function dialogNamed(name: string | RegExp): HTMLElement {
  return screen.getByRole('dialog', {
    name: (accessible) =>
      typeof name === 'string' ? plain(accessible) === name : name.test(plain(accessible)),
  });
}

/** The text of the bulk status region (the one after an action). */
export function bulkStatusText(): string {
  const region = screen
    .getAllByRole('status')
    .find((status) => status.hasAttribute('data-bulk-status'));
  return plain(region?.textContent);
}

/** The bulk status region itself. */
export function bulkStatus(): HTMLElement {
  const region = screen
    .getAllByRole('status')
    .find((status) => status.hasAttribute('data-bulk-status'));
  if (region === undefined) {
    throw new Error('no bulk status region');
  }
  return region;
}

/** A button of the bulk bar (named `barName`: "Bulk actions" in English). */
export function barButton(name: string, barName = 'Bulk actions'): HTMLElement {
  return within(screen.getByRole('region', { name: barName })).getByRole('button', { name });
}

export const BULK_NOW = NOW;
