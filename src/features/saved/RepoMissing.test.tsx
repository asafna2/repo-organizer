import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import {
  LibraryServicesProvider,
  type LibraryServices,
} from '@/features/dashboard-ui/library-services';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { en } from '@/shared/i18n/en';
import { RepoMissing } from './RepoMissing';

// T7.24 (FR-19, security review M3): the repository route of a repository the library does not
// have says so and offers "Save in extension", which looks it up on GitHub by name and saves it;
// the saved repository then opens. Without a token, or when GitHub has no such repository, it
// says why and the button stays; while it saves, the button is busy.

const getDb = setupTestDb();

function renderMissing(graphql: () => Promise<GraphQLClient | null>, fullName: string) {
  const db = getDb();
  const services: LibraryServices = {
    stores: createUserStores(db),
    vocabulary: [],
    canWriteStars: false,
    github: { rest: () => Promise.resolve(null), write: () => Promise.resolve(null), graphql },
  };
  const onSaved = vi.fn();
  renderIn(
    'en',
    <LibraryServicesProvider value={services}>
      <RepoMissing fullName={fullName} onSaved={onSaved} />
    </LibraryServicesProvider>,
  );
  return { db, onSaved };
}

const client = () => Promise.resolve(testGraphQLClient());

describe('RepoMissing', () => {
  it('saves the repository by its name and opens it', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const { db, onSaved } = renderMissing(client, 'example-org/saved-7');
    expect(plain(screen.getByRole('heading', { level: 2 }).textContent)).toBe(
      'example-org/saved-7 is not in your library.',
    );

    fireEvent.click(screen.getByRole('button', { name: en['repoRoute.save'] }));

    await vi.waitFor(() => {
      // Try-out 2026-11-12: with how it was saved, so the details say it was just saved.
      expect(onSaved).toHaveBeenCalledWith(7, 'new');
    });
    expect(await db.savedRepos.get(7)).toMatchObject({ fullName: 'example-org/saved-7' });
  });

  it('says that GitHub has no such repository, and keeps the button', async () => {
    server.use(repoGraphHandler(repoGraph([])));
    const { onSaved } = renderMissing(client, 'example-org/not-there');

    fireEvent.click(screen.getByRole('button', { name: en['repoRoute.save'] }));

    expect(plain((await screen.findByRole('alert')).textContent)).toContain(
      'example-org/not-there',
    );
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: en['repoRoute.save'] }).disabled,
    ).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('asks for a token first when none is stored', async () => {
    renderMissing(() => Promise.resolve(null), 'example-org/saved-7');

    fireEvent.click(screen.getByRole('button', { name: en['repoRoute.save'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.saved.noToken']);
  });

  it('is busy while it saves', async () => {
    renderMissing(() => new Promise<GraphQLClient | null>(() => undefined), 'example-org/saved-7');

    fireEvent.click(screen.getByRole('button', { name: en['repoRoute.save'] }));

    const busy = await screen.findByRole<HTMLButtonElement>('button', {
      name: en['repoRoute.saving'],
    });
    expect(busy.disabled).toBe(true);
  });
});
