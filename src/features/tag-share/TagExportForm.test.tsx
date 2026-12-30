import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LibraryServicesProvider,
  type GitHubAccess,
} from '@/features/dashboard-ui/library-services';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { toRepoView, type RepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { testClient, testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { TagExportForm } from './TagExportForm';

const TAG: Tag = {
  id: 'tag-game',
  name: 'AI Game Studio',
  normalized: 'ai game studio',
  color: 'sky',
  updatedAt: '2026-12-01T10:00:00.000Z',
  deletedAt: null,
  deviceId: 'device-test',
};

function view(id: number, overrides: Partial<RepoView> = {}): RepoView {
  const repo = storedRepo(id, { fullName: `example-org/saved-${String(id)}` });
  return { ...toRepoView(repo), shownTagIds: [TAG.id], ...overrides };
}

const ENGINE = view(7, { note: 'Our engine.' });
const PROTO = view(8, {
  isPrivate: true,
  note: 'Private until the demo.',
  sources: { starred: false, owned: true, saved: false },
});

let stores: UserStores;

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.links.clear(), db.notes.clear()]);
  stores = createUserStores(db);
  await stores.links.add({ repoId: 7 }, { url: 'https://example.com/docs', title: 'Docs' });
  await stores.links.add(
    { repoId: 7 },
    { url: 'https://github.com/example-org/saved-8/wiki', title: 'How the prototype uses it' },
  );
  server.use(repoGraphHandler(repoGraph([repoNodeJson(7), repoNodeJson(8, { isPrivate: true })])));
});

function renderForm(
  graphql: GitHubAccess['graphql'] = () => Promise.resolve(testGraphQLClient()),
  tag: Tag = TAG,
) {
  const download = vi.fn<(fileName: string, text: string) => void>();
  const onSaved = vi.fn();
  const github = {
    rest: () => Promise.resolve(testClient()),
    write: () => Promise.resolve(testClient()),
    graphql,
  };
  const members = [ENGINE, PROTO];
  renderIn(
    'en',
    <LibraryServicesProvider value={{ stores, vocabulary: [TAG], canWriteStars: false, github }}>
      <TagExportForm
        {...{ tag, members, views: members, onSaved, onClose: vi.fn() }}
        deps={{ download, now: () => new Date('2026-12-30T10:00:00.000Z') }}
      />
    </LibraryServicesProvider>,
  );
  return { download, onSaved };
}

/** The check answered: the choices are there. */
const ready = () => screen.findByRole('checkbox', { name: /Notes/u });

const form = () =>
  screen.getByRole('form', { name: (name) => plain(name) === 'Export AI Game Studio' });

describe('TagExportForm (D66)', () => {
  it('lists the public repositories and keeps the private one out, with how to share it', async () => {
    renderForm();

    await ready();
    expect(plain(form().textContent)).toContain('The file gets 1 repository: example-org/saved-7');
    expect(plain(form().textContent)).toContain('1 private repository stays out of the file');
    expect(plain(form().textContent)).toContain('example-org/saved-8 is private.');
    const settings = screen.getByRole('link', { name: 'Open its settings on GitHub' });
    expect(settings.getAttribute('href')).toBe('https://github.com/example-org/saved-8/settings');
    expect(plain(form().textContent)).toContain('Its note and links stay out too.');
    expect(plain(form().textContent)).toContain(
      '1 link leads to a private repository, or to one GitHub did not confirm as public',
    );
    expect(screen.getByRole('checkbox', { name: /Notes/u })).toHaveProperty('checked', true);
  });

  it('downloads a file with the public repository only, and says what it held', async () => {
    const { download, onSaved } = renderForm();
    await ready();

    fireEvent.click(screen.getByRole('button', { name: 'Download the file' }));

    await waitFor(() => {
      expect(download).toHaveBeenCalledOnce();
    });
    const [fileName, text] = download.mock.calls[0] ?? ['', ''];
    expect(fileName).toBe('repo-organizer-tag-ai-game-studio.json');
    expect(JSON.parse(text)).toEqual({
      format: 'repo-organizer-tag',
      schemaVersion: 1,
      exportedAt: '2026-12-30T10:00:00.000Z',
      tag: { name: 'AI Game Studio', color: 'sky' },
      repos: [
        {
          name: 'example-org/saved-7',
          note: 'Our engine.',
          links: [{ url: 'https://example.com/docs', title: 'Docs' }],
        },
      ],
    });
    expect(text).not.toContain('saved-8');
    expect(onSaved).toHaveBeenCalledWith({
      fileName,
      repos: 1,
      notes: 1,
      links: 1,
      privates: 1,
      missing: 0,
    });
  });

  it('leaves the notes and the links out when they are unchecked', async () => {
    const { download } = renderForm();
    await ready();

    fireEvent.click(screen.getByRole('checkbox', { name: /Notes/u }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Links/u }));
    fireEvent.click(screen.getByRole('button', { name: 'Download the file' }));

    await waitFor(() => {
      expect(download).toHaveBeenCalledOnce();
    });
    const text = download.mock.calls[0]?.[1] ?? '';
    expect((JSON.parse(text) as { readonly repos: unknown }).repos).toEqual([
      { name: 'example-org/saved-7' },
    ]);
  });

  it('makes no file when GitHub cannot be asked, and offers to try again', async () => {
    const { download } = renderForm(() => Promise.resolve(null));

    const alert = await screen.findByRole('alert');

    expect(plain(alert.textContent)).toBe(
      'Could not check the repositories on GitHub, so no file was made. Connect a GitHub token first.',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(download).not.toHaveBeenCalled();
  });
});

describe('TagExportForm after the review (2026-12-30)', () => {
  it('makes no file when GitHub answers otherwise at the download, and shows the new list', async () => {
    const { download } = renderForm();
    await ready();
    server.use(
      repoGraphHandler(
        repoGraph([repoNodeJson(7, { isPrivate: true }), repoNodeJson(8, { isPrivate: true })]),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Download the file' }));

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'GitHub’s answer changed since the list was shown, so no file was made. Check the list again, then download.',
    );
    expect(plain(form().textContent)).toContain('No repository of this tag can go in a file');
    expect(screen.getByRole('button', { name: 'Download the file' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(download).not.toHaveBeenCalled();
  });

  it('makes no file for a tag whose name names a private repository', async () => {
    const { download } = renderForm(undefined, { ...TAG, name: 'example-org/saved-8 notes' });

    const alert = await screen.findByRole('alert');

    expect(plain(alert.textContent)).toBe(
      'The name of the tag names a private repository, or one GitHub did not confirm as public, so no file can be made. Rename the tag first.',
    );
    expect(screen.getByRole('button', { name: 'Download the file' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(download).not.toHaveBeenCalled();
  });

  it('lists the notes and the links that go in, as the choices leave them', async () => {
    renderForm();
    await ready();

    const review = screen.getByText('Read the notes and links that go in').closest('details');
    expect(plain(review?.textContent)).toContain(
      'example-org/saved-7Our engine.Docs: https://example.com/docs',
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /Notes/u }));
    expect(plain(review?.textContent)).not.toContain('Our engine.');
  });
});
