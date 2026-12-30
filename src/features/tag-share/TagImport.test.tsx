import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepoStore } from '@/features/corpus/repo-store';
import { LibraryServicesProvider } from '@/features/dashboard-ui/library-services';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { testClient, testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { clearHeadLine, useHeadLine } from './head-lines';
import { TagImportButton, TagImportPanel } from './TagImport';
import { useTagImport } from './use-tag-import';

const FILE = {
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
    { name: 'example-org/saved-8', note: 'Runs the model.' },
    { name: 'example-org/gone', note: 'Lost.' },
  ],
};

let stores: UserStores;

beforeEach(async () => {
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.notes, db.links, db.savedRepos].map((table) =>
      table.clear(),
    ),
  );
  stores = createUserStores(db);
  await createRepoStore(db).putMany([storedRepo(8, { fullName: 'example-org/saved-8' })]);
  await stores.notes.save(8, 'Mine.');
  server.use(repoGraphHandler(repoGraph([repoNodeJson(7), repoNodeJson(8)])));
});

function HeadLine(props: { readonly tagId: string }): ReactElement | null {
  const entry = useHeadLine(props.tagId);
  return entry === null ? null : <p data-testid="head-line">{entry.line.kind}</p>;
}

function Harness(props: { readonly onImported: (id: string) => void }): ReactElement {
  const importer = useTagImport(props.onImported);
  return (
    <>
      <TagImportButton importer={importer} className="" icon={null} />
      <TagImportPanel importer={importer} />
    </>
  );
}

function renderImport(
  graphql: () => Promise<ReturnType<typeof testGraphQLClient> | null> = () =>
    Promise.resolve(testGraphQLClient()),
) {
  const onImported = vi.fn();
  const github = {
    rest: () => Promise.resolve(testClient()),
    write: () => Promise.resolve(testClient()),
    graphql,
  };
  renderIn(
    'en',
    <LibraryServicesProvider value={{ stores, vocabulary: [], canWriteStars: false, github }}>
      <Harness onImported={onImported} />
    </LibraryServicesProvider>,
  );
  return onImported;
}

function choose(text: string, name = 'repo-organizer-tag-ai-game-studio.json'): void {
  const input = screen.getByLabelText('Choose a tag file');
  fireEvent.change(input, {
    target: { files: [new File([text], name, { type: 'application/json' })] },
  });
}

describe('Import a tag (D66)', () => {
  it('shows what happens to each repository before anything is written', async () => {
    renderImport();

    choose(JSON.stringify(FILE));

    const list = await screen.findByRole('list', { name: 'What happens to each repository' });
    const rows = within(list)
      .getAllByRole('listitem')
      .map((row) => plain(row.textContent));
    expect(rows).toEqual([
      'example-org/saved-7NewSaved in the extension, with its note and 1 link',
      'example-org/saved-8In your libraryGets the tag. You have a note on it: yours stays, and the note from the file goes under it.',
    ]);
    expect(plain(screen.getByText(/GitHub did not find/u).textContent)).toBe(
      'GitHub did not find 1 repository of the file, so it stays out: example-org/gone.',
    );
    expect(screen.getByRole('textbox', { name: 'Name of the tag' })).toHaveProperty(
      'value',
      'AI Game Studio',
    );
    expect(await stores.tags.list()).toEqual([]);
  });

  it('imports into the library, shows the tag and puts its line in the head', async () => {
    const onImported = renderImport();
    choose(JSON.stringify(FILE));
    await screen.findByRole('list', { name: 'What happens to each repository' });

    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    await waitFor(() => {
      expect(onImported).toHaveBeenCalledOnce();
    });
    const [tag] = await stores.tags.list();
    expect(tag).toMatchObject({ name: 'AI Game Studio', color: 'sky' });
    expect(onImported).toHaveBeenCalledWith(tag?.id);
    expect(await stores.saved.get(7)).not.toBeNull();
    expect((await stores.notes.get(8))?.body).toBe('Mine.\n\nRuns the model.');
    renderIn('en', <HeadLine tagId={tag?.id ?? ''} />);
    expect(screen.getByTestId('head-line').textContent).toBe('imported');
    clearHeadLine(tag?.id ?? '');
  });

  it('takes the name typed in the field, and refuses an empty one', async () => {
    renderImport();
    choose(JSON.stringify(FILE));
    const field = await screen.findByRole('textbox', { name: 'Name of the tag' });

    fireEvent.change(field, { target: { value: '  ' } });
    expect(screen.getByRole('button', { name: 'Import' })).toHaveProperty('disabled', true);
    fireEvent.change(field, { target: { value: 'Game tools' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    await waitFor(async () => {
      expect((await stores.tags.list()).map((tag) => tag.name)).toEqual(['Game tools']);
    });
  });

  it('says why a file cannot be imported, and imports nothing', async () => {
    renderImport();

    choose(JSON.stringify({ format: 'repo-organizer-export', schemaVersion: 2 }), 'backup.json');

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'This is the file of a full export. Import it in Settings, under Export and import.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await stores.tags.list()).toEqual([]);
  });
});

describe('Import a tag after the review (2026-12-30)', () => {
  it('gives the focus back to "Import a tag" when the panel is cancelled', async () => {
    renderImport();
    choose('not a tag file at all');
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Import a tag' }));
  });

  it('says when GitHub cannot be asked, and imports nothing', async () => {
    renderImport(() => Promise.resolve(null));

    choose(JSON.stringify(FILE));

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'Could not check the repositories of the file on GitHub. Connect a GitHub token first.',
    );
    expect(await stores.tags.list()).toEqual([]);
  });
});
