import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { testClient, testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { graphqlLog, repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import { LibraryServicesProvider } from '@/features/dashboard-ui/library-services';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { AddRepoByName } from './AddRepoByName';

// T3.26, FR-19: a repository is saved in the extension by owner/name or its GitHub link. Input
// that is not a repository on github.com is refused by Zod and nothing is asked; an existing
// repository is saved with its metadata from one alias query; a missing one shows an error and
// nothing is saved; one already in the library is pointed out and not added again.

let stores: UserStores;

function renderForm(onShow = vi.fn(), locale: 'en' | 'he' = 'en') {
  const github = {
    rest: () => Promise.resolve(testClient()),
    graphql: () => Promise.resolve(testGraphQLClient()),
  };
  renderIn(
    locale,
    <LibraryServicesProvider value={{ stores, vocabulary: [], canWriteStars: false, github }}>
      <AddRepoByName onShow={onShow} />
    </LibraryServicesProvider>,
  );
  return onShow;
}

function submit(value: string, label: string = en['saved.add.label']): void {
  const field = screen.getByRole('textbox', { name: label });
  fireEvent.change(field, { target: { value } });
  fireEvent.submit(field);
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.repos.clear(), db.savedRepos.clear()]);
  stores = createUserStores(db);
});

describe('AddRepoByName', () => {
  it('saves a repository by owner/name with its metadata from one alias query', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)]), log.onRequest));
    const onShow = renderForm();
    submit('example-org/saved-7');

    expect(plain((await screen.findByRole('status')).textContent)).toBe(
      'example-org/saved-7 was saved in the extension.',
    );
    expect(await stores.saved.get(7)).not.toBeNull();
    expect(await getDb().repos.get(7)).toMatchObject({
      ...refreshedFields(7),
      sources: { starred: false, owned: false },
      status: 'active',
    });
    expect(log.bodies()).toHaveLength(1);
    expect(log.bodies()[0]?.variables).toEqual({ o0: 'example-org', n0: 'saved-7' });
    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));
    expect(onShow).toHaveBeenCalledWith(7);
  });

  it('reads a GitHub link to any page of the repository', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    renderForm();
    submit('https://github.com/example-org/saved-7/tree/main');

    expect(await screen.findByRole('status')).toBeDefined();
    expect(await stores.saved.get(7)).not.toBeNull();
  });

  it('refuses input that is not a repository on github.com, without asking GitHub', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([]), log.onRequest));
    renderForm();
    submit('https://gitlab.com/example-org/saved-7');

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      en['errors.saved.notRepoName'],
    );
    expect(
      screen.getByRole('textbox', { name: en['saved.add.label'] }).getAttribute('aria-invalid'),
    ).toBe('true');
    expect(log.bodies()).toEqual([]);
  });

  it('shows an error for a repository GitHub does not have, and saves nothing', async () => {
    server.use(repoGraphHandler(repoGraph([])));
    renderForm();
    submit('example-org/nothing');

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'GitHub has no repository example-org/nothing that this token can see. Nothing was saved.',
    );
    expect(await stores.saved.listLive()).toEqual([]);
  });

  it('points out a repository already in the library and does not add it again', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([]), log.onRequest));
    await getDb().repos.put(storedRepo(1));
    const onShow = renderForm();
    submit('Example-User/Repo-1');

    expect(plain((await screen.findByRole('status')).textContent)).toBe(
      'example-user/repo-1 is already in your library.',
    );
    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));
    expect(onShow).toHaveBeenCalledWith(1);
    expect(log.bodies()).toEqual([]);
    await waitFor(async () => {
      expect(await stores.saved.listLive()).toEqual([]);
    });
  });

  it('works in Hebrew, with the name typed left to right', () => {
    renderForm(vi.fn(), 'he');

    const field = screen.getByRole('textbox', { name: he['saved.add.label'] });
    expect(field.getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('button', { name: he['saved.add.submit'] })).toBeDefined();
  });
});
