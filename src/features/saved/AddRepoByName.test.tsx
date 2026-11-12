import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { testClient, testGraphQLClient } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { graphqlLog, repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { server } from '../../../tests/msw/server';
import {
  LibraryServicesProvider,
  type GitHubAccess,
} from '@/features/dashboard-ui/library-services';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { AddRepoByName, type AddRepoByNameProps } from './AddRepoByName';

// T3.26, FR-19: a repository is saved in the extension by owner/name or its GitHub link. Input
// that is not a repository on github.com is refused by Zod and nothing is asked; an existing
// repository is saved with its metadata from one alias query; a missing one shows an error and
// nothing is saved; one already in the library is pointed out and not added again.

let stores: UserStores;

/** The status region stays on the page (review M4): wait for its text. */
async function saysStatus(text: string): Promise<void> {
  await waitFor(() => {
    expect(plain(screen.getByRole('status').textContent)).toBe(text);
  });
}

function formUi(
  onShow: AddRepoByNameProps['onShow'],
  graphql: GitHubAccess['graphql'],
  formStores: UserStores,
  openId: number | null = null,
) {
  const github = {
    rest: () => Promise.resolve(testClient()),
    write: () => Promise.resolve(testClient()),
    graphql,
  };
  return (
    <LibraryServicesProvider
      value={{ stores: formStores, vocabulary: [], canWriteStars: false, github }}
    >
      <AddRepoByName onShow={onShow} openId={openId} />
    </LibraryServicesProvider>
  );
}

function renderForm(
  onShow = vi.fn(),
  locale: 'en' | 'he' = 'en',
  graphql: GitHubAccess['graphql'] = () => Promise.resolve(testGraphQLClient()),
  formStores: UserStores = stores,
) {
  renderIn(locale, formUi(onShow, graphql, formStores));
  return onShow;
}

/** A GraphQL client that comes only once `release` is called: the save waits meanwhile. */
function gatedGraphQL() {
  const gate = Promise.withResolvers<undefined>();
  const graphql = async () => {
    await gate.promise;
    return testGraphQLClient();
  };
  return {
    graphql,
    release: () => {
      gate.resolve(undefined);
    },
  };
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
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    submit('example-org/saved-7');

    await saysStatus('example-org/saved-7 was saved in the extension.');
    expect(screen.getByRole('status')).toBe(status);
    expect(await stores.saved.get(7)).not.toBeNull();
    expect(await getDb().repos.get(7)).toMatchObject({
      ...refreshedFields(7),
      sources: { starred: false, owned: false },
      status: 'active',
    });
    expect(log.bodies()).toHaveLength(1);
    expect(log.bodies()[0]?.variables).toEqual({ o0: 'example-org', n0: 'saved-7' });
    // Try-out 2026-11-12: the details open at once, told that the repository was just saved.
    // Code review M2: without taking the focus; "Show it" opens them with the focus.
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledExactlyOnceWith(7, 'new', false);
    });
    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledTimes(2);
    });
    expect(onShow).toHaveBeenLastCalledWith(7, 'new', true);
  });

  // Code review M2: a name typed while the save ran is the user's next one, never wiped.
  it('keeps what was typed while the save ran', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const { graphql, release } = gatedGraphQL();
    renderForm(vi.fn(), 'en', graphql);
    submit('example-org/saved-7');
    const field = screen.getByRole('textbox', { name: en['saved.add.label'] });
    fireEvent.change(field, { target: { value: 'example-org/next-one' } });

    release();

    await saysStatus('example-org/saved-7 was saved in the extension.');
    expect((field as HTMLInputElement).value).toBe('example-org/next-one');
  });

  it('clears the name it saved', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    renderForm();
    submit('example-org/saved-7');

    await saysStatus('example-org/saved-7 was saved in the extension.');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: en['saved.add.label'] }).value,
    ).toBe('');
  });

  // Code review M2: a repository the user opened while the save ran stays open; "Show it" waits.
  it('does not replace a repository opened while the save ran', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const { graphql, release } = gatedGraphQL();
    const onShow = vi.fn();
    const view = renderIn('en', formUi(onShow, graphql, stores, null));
    submit('example-org/saved-7');
    view.rerender(formUi(onShow, graphql, stores, 42));

    release();

    await saysStatus('example-org/saved-7 was saved in the extension.');
    expect(onShow).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledExactlyOnceWith(7, 'new', true);
    });
  });

  it('reads a GitHub link to any page of the repository', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    renderForm();
    submit('https://github.com/example-org/saved-7/tree/main');

    await saysStatus('example-org/saved-7 was saved in the extension.');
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

    await saysStatus('example-user/repo-1 is already in your library.');
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledExactlyOnceWith(1, 'exists', false);
    });
    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledTimes(2);
    });
    expect(onShow).toHaveBeenLastCalledWith(1, 'exists', true);
    expect(log.bodies()).toEqual([]);
    await waitFor(async () => {
      expect(await stores.saved.listLive()).toEqual([]);
    });
  });

  it('ends the busy state with a message when the lookup throws', async () => {
    renderForm(vi.fn(), 'en', () => Promise.reject(new Error('closed')));
    submit('example-org/saved-7');

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      en['errors.userData.storage'],
    );
    expect(screen.getByRole('button', { name: en['saved.add.submit'] })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('says so when the library cannot be read, instead of staying busy', async () => {
    const closed = (): never => {
      throw new Error('DatabaseClosedError');
    };
    const db = { repos: { where: closed, get: closed }, savedRepos: { get: closed } };
    renderForm(vi.fn(), 'en', undefined, { ...stores, db: db as unknown as UserStores['db'] });
    submit('example-org/saved-7');

    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      en['errors.userData.storage'],
    );
  });

  it('explains instead of opening nothing when the saved repository has no row yet', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const onShow = renderForm();
    submit('example-org/saved-7');
    await saysStatus('example-org/saved-7 was saved in the extension.');
    await waitFor(() => {
      expect(onShow).toHaveBeenCalledOnce();
    });
    await getDb().repos.delete(7);

    fireEvent.click(screen.getByRole('button', { name: en['saved.add.show'] }));

    expect(plain((await screen.findByText(en['saved.add.notListed'])).textContent)).toBe(
      en['saved.add.notListed'],
    );
    expect(onShow).toHaveBeenCalledOnce();
  });

  // Try-out 2026-11-12: the details open on their own after a save, through the same check.
  it('opens nothing on its own when the saved repository has no row, and explains', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const put = vi.spyOn(getDb().repos, 'bulkPut').mockRejectedValue(new Error('quota'));
    const onShow = renderForm();
    submit('example-org/saved-7');

    expect(plain((await screen.findByText(en['saved.add.notListed'])).textContent)).toBe(
      en['saved.add.notListed'],
    );
    expect(onShow).not.toHaveBeenCalled();
    put.mockRestore();
  });

  it('works in Hebrew, with the name typed left to right', () => {
    renderForm(vi.fn(), 'he');

    const field = screen.getByRole('textbox', { name: he['saved.add.label'] });
    expect(field.getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('button', { name: he['saved.add.submit'] })).toBeDefined();
  });
});
