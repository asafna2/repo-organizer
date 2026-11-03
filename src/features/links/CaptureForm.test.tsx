import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { FolderInfoProvider, folderInfoOf } from '@/features/folders/folder-context';
import { buildFolderTree } from '@/features/folders/folder-tree';
import type { RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { Folder } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { CaptureForm, type CaptureFormProps } from './CaptureForm';
import type { LinkStore } from './link-store';

// T7.17, T7.18 (FR-17, PRD 3.10 M2, L10, Capture.dc.html): the form shows the exact address, where
// it came from and when token-like parts left it; the name can change; destinations are library
// repositories (searched) and folders (the folder tree picker); "Save link" waits for one. After
// a save the popup offers undo and the dashboard, and the `#/capture` page finishes on its own.

const DRIVE = 'https://docs.google.com/document/d/abc/edit';

function view(id: number, fullName: string, starredAt: string): RepoView {
  const [owner = '', name = ''] = fullName.split('/');
  return {
    id,
    fullName,
    name,
    ownerLogin: owner,
    status: 'active',
    sources: { starred: true, owned: false, saved: false },
    starredAt,
    savedAt: null,
  } as RepoView;
}

const ATLAS = view(1, 'example-org/atlas', '2026-10-01T00:00:00.000Z');
const BEACON = view(2, 'example-org/beacon', '2026-09-01T00:00:00.000Z');
const LIBRARY = [ATLAS, BEACON];

let store: LinkStore;
let folders: readonly Folder[] = [];

function tab(fields: Partial<CapturedTab> = {}): CapturedTab {
  return {
    url: DRIVE,
    title: 'Competitor research',
    source: 'pending',
    stripped: false,
    ...fields,
  };
}

function renderForm(props: Partial<CaptureFormProps> = {}, locale: 'en' | 'he' = 'en') {
  const all: CaptureFormProps = {
    tab: tab(),
    library: LIBRARY,
    store,
    mode: 'popup',
    onOpenDashboard: vi.fn(),
    ...props,
  };
  renderIn(
    locale,
    <FolderInfoProvider value={folderInfoOf(buildFolderTree(folders))}>
      <CaptureForm {...all} />
    </FolderInfoProvider>,
  );
  return all;
}

const saveButton = () => screen.getByRole('button', { name: en['capture.save'] });
const repoBox = (name: string) => screen.getByRole('checkbox', { name });

beforeEach(async () => {
  await Promise.all([getDb().links.clear(), getDb().folders.clear()]);
  const stores = createUserStores(getDb());
  store = stores.links;
  const research = await stores.folders.create({ name: 'Research' });
  folders = research.success ? [research.data] : [];
});

describe('CaptureForm', () => {
  it('shows the exact address, its source, its kind and the note about stripped parts', () => {
    renderForm({ tab: tab({ stripped: true }) });

    expect(screen.getByText(DRIVE).closest('bdi')?.getAttribute('dir')).toBe('ltr');
    expect(screen.queryByRole('link', { name: DRIVE })).toBeNull();
    expect(screen.getByText(en['capture.source.pending'])).toBeTruthy();
    expect(screen.getByText(en['capture.stripped'])).toBeTruthy();
    expect(screen.getByText('Google Drive')).toBeTruthy();
    const name = screen.getByRole('textbox', { name: en['capture.linkTitle'] });
    expect((name as HTMLInputElement).value).toBe('Competitor research');
  });

  it('says the active tab, and no note when nothing was stripped', () => {
    renderForm({ tab: tab({ source: 'tab' }) });

    expect(screen.getByText(en['capture.source.tab'])).toBeTruthy();
    expect(screen.queryByText(en['capture.stripped'])).toBeNull();
  });

  it('lists the library newest first and finds a repository by name', () => {
    renderForm();
    const list = screen.getByRole('group', { name: en['capture.reposRecent'] });

    expect(
      within(list)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('aria-label')),
    ).toEqual(['example-org/atlas', 'example-org/beacon']);
    fireEvent.change(screen.getByRole('searchbox', { name: en['capture.search'] }), {
      target: { value: 'beac' },
    });
    expect(screen.getByRole('group', { name: en['capture.repos'] })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'example-org/atlas' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: en['capture.search'] }), {
      target: { value: 'nothing' },
    });
    expect(screen.getByText(en['capture.noMatch'])).toBeTruthy();
  });

  it('waits for a destination before it saves', () => {
    renderForm();

    expect(screen.getByText(en['capture.pickedNone'])).toBeTruthy();
    expect(saveButton().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(saveButton());
    expect(screen.queryByText(en['capture.savedTitle'])).toBeNull();
  });

  it('picks the repository of a captured github.com page at once', () => {
    renderForm({ tab: tab({ url: 'https://github.com/example-org/beacon/issues/3' }) });

    expect((repoBox('example-org/beacon') as HTMLInputElement).checked).toBe(true);
    expect(plain(screen.getByText(/destination picked/u).textContent)).toBe(
      'One destination picked',
    );
    expect(saveButton().getAttribute('aria-disabled')).toBe('false');
  });

  it('saves one link to each picked repository and folder, and undo takes them out', async () => {
    renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: en['capture.linkTitle'] }), {
      target: { value: 'Market notes' },
    });
    fireEvent.click(repoBox('example-org/atlas'));
    fireEvent.click(screen.getByRole('treeitem', { name: /Research/u }));
    expect(plain(screen.getByText(/destinations picked/u).textContent)).toBe(
      '2 destinations picked',
    );
    fireEvent.click(saveButton());

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain(en['capture.savedTitle']);
    expect(plain(status.textContent)).toContain('Saved to: example-org/atlas, Research');
    const saved = await store.listByOwner({ repoId: 1 });
    expect(saved.map((link) => [link.url, link.title])).toEqual([[DRIVE, 'Market notes']]);
    expect(await store.listByOwner({ folderId: folders[0]?.id ?? '' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: en['capture.undo'] }));
    await screen.findByText(en['capture.undone']);
    expect(await store.listByOwner({ repoId: 1 })).toEqual([]);
  });

  it('says which destination refused the link', async () => {
    await store.add({ repoId: 1 }, { url: DRIVE });
    renderForm();
    fireEvent.click(repoBox('example-org/atlas'));
    fireEvent.click(repoBox('example-org/beacon'));
    fireEvent.click(saveButton());

    const alert = await screen.findByRole('alert');
    expect(plain(alert.textContent)).toBe(
      `Not saved to example-org/atlas: ${en['errors.links.duplicate']}`,
    );
    expect(await store.listByOwner({ repoId: 2 })).toHaveLength(1);
  });

  it('opens the one saved repository in the dashboard', async () => {
    const props = renderForm();
    fireEvent.click(repoBox('example-org/beacon'));
    fireEvent.click(saveButton());
    fireEvent.click(await screen.findByRole('button', { name: en['capture.openInDashboard'] }));

    expect(props.onOpenDashboard).toHaveBeenCalledWith('#/repo/example-org/beacon');
  });

  it('finishes the #/capture page after a save to every destination (T7.18)', async () => {
    const onDone = vi.fn();
    renderForm({ mode: 'page', onDone, finishDelayMs: 0 });
    fireEvent.click(repoBox('example-org/atlas'));
    fireEvent.click(saveButton());

    await screen.findByText(en['capture.closing']);
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('button', { name: en['capture.undo'] })).toBeNull();
  });

  it('speaks Hebrew', () => {
    renderForm({}, 'he');

    expect(screen.getByRole('button', { name: he['capture.save'] })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: he['capture.search'] })).toBeTruthy();
    expect(screen.getByText(he['capture.source.pending'])).toBeTruthy();
  });
});
