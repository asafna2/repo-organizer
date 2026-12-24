// T8.02 (PRD 3.7, Gate G7 conservative branch, D61): the Gist endpoints of the sync. Create a
// secret gist (201), read it (200), update it, find the extension's gist by its description and
// meta file (the oldest when there are several), and delete it. A file GitHub cut comes back marked
// `truncated`; the fix round removed the raw read, so nothing ever fetches its raw URL (the release
// CSP allows only the API). 401, 403 and 404 come back as typed errors.
import { http, HttpResponse } from 'msw';
import { describe, expect, it, onTestFinished } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupGistServer } from '../../../tests/support/gist-server';
import { failureOf, successOf, testClient } from '../../../tests/support/github-client';
import { GitHubAuthError, GitHubHttpError, GitHubValidationError } from './errors';
import {
  GIST_DESCRIPTION,
  GIST_REVISION_PAGES,
  GIST_SEARCH_PAGES,
  countGistRevisions,
  createGist,
  deleteGist,
  findGistByFile,
  findSyncGists,
  getGist,
  listSyncGists,
  updateGist,
} from './gist-api';

const META = 'repo-organizer.meta.json';

describe('createGist', () => {
  it('creates a secret gist with the description and files, and reads the answer (201)', async () => {
    const gists = setupGistServer();
    let sent: unknown = null;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') {
        sent = request.headers.get('content-type');
      }
    });

    const gist = await successOf(
      createGist(testClient(), { description: GIST_DESCRIPTION, files: { [META]: '{"a":1}' } }),
    );

    expect(gist.data.isPublic).toBe(false);
    expect(gist.data.description).toBe(GIST_DESCRIPTION);
    expect(gist.data.files.get(META)?.content).toBe('{"a":1}');
    expect(gists.ids()).toEqual([gist.data.id]);
    expect(sent).toBe('application/json');
    server.events.removeAllListeners();
  });
});

describe('getGist and updateGist', () => {
  it('reads a gist (200) and updates and deletes its files', async () => {
    const gists = setupGistServer();
    const id = gists.seed({
      description: GIST_DESCRIPTION,
      files: { [META]: '{}', 'x.json': '1' },
    });

    const before = await successOf(getGist(testClient(), id));
    const after = await successOf(
      updateGist(testClient(), id, { [META]: { content: '{"v":2}' }, 'x.json': null }),
    );

    expect(before.data.files.size).toBe(2);
    expect(after.data.files.get(META)?.content).toBe('{"v":2}');
    expect(after.data.files.has('x.json')).toBe(false);
    expect(Date.parse(after.data.updatedAt)).toBeGreaterThan(Date.parse(before.data.updatedAt));
    expect(gists.files(id)?.get(META)).toBe('{"v":2}');
  });

  it('gives a 404 as an HTTP error and a 401 as an auth error', async () => {
    const gists = setupGistServer();

    const missing = await failureOf(getGist(testClient(), 'abc123'));
    gists.failWith(401);
    const refused = await failureOf(getGist(testClient(), 'abc123'));

    expect(missing).toBeInstanceOf(GitHubHttpError);
    expect((missing as GitHubHttpError).status).toBe(404);
    expect(refused).toBeInstanceOf(GitHubAuthError);
  });

  it('refuses a gist id that is not a plain id, without a request', async () => {
    const gists = setupGistServer();

    const error = await failureOf(getGist(testClient(), '../user'));

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(gists.calls('GET /gists/:id')).toBe(0);
  });

  it('refuses an answer of the wrong shape', async () => {
    server.use(http.get(`${TEST_API}/gists/abc`, () => HttpResponse.json({ id: 'abc' })));

    expect(await failureOf(getGist(testClient(), 'abc'))).toBeInstanceOf(GitHubValidationError);
  });
});

describe('findSyncGists and findGistByFile', () => {
  it('finds the gists with the description and the meta file, oldest first, and ignores others', async () => {
    const gists = setupGistServer();
    gists.seed({ description: 'Something else', files: { [META]: '{}' } });
    gists.seed({ description: GIST_DESCRIPTION, files: { 'notes.txt': 'x' } });
    const oldest = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });
    const newer = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });

    const all = await successOf(findSyncGists(testClient(), META, GIST_DESCRIPTION));
    const found = await successOf(findGistByFile(testClient(), META, GIST_DESCRIPTION));

    expect(all.map((gist) => gist.id)).toEqual([oldest, newer]);
    expect(found?.id).toBe(oldest);
  });

  it('gives null when there is no such gist, and a 403 as an HTTP error', async () => {
    const gists = setupGistServer();

    expect(await successOf(findGistByFile(testClient(), META, GIST_DESCRIPTION))).toBeNull();
    gists.failWith(403);
    const error = await failureOf(findGistByFile(testClient(), META, GIST_DESCRIPTION));
    expect((error as GitHubHttpError).status).toBe(403);
  });
});

// Review round 2 L5: whether the listing read every page, so "no sync gist" can be told for certain.
describe('listSyncGists', () => {
  it('says the listing is complete when GitHub had no page after the last one', async () => {
    const gists = setupGistServer();
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });

    const listed = await successOf(listSyncGists(testClient(), META, GIST_DESCRIPTION));

    expect(listed.complete).toBe(true);
    expect(listed.gists.map((gist) => gist.id)).toEqual([id]);
  });

  it('says it is not when GitHub still had pages past the last one read', async () => {
    let asked = 0;
    server.use(
      http.get(`${TEST_API}/gists`, ({ request }) => {
        asked += 1;
        const page = Number(new URL(request.url).searchParams.get('page') ?? '1');
        const next = `<${TEST_API}/gists?per_page=100&page=${String(page + 1)}>; rel="next"`;
        return HttpResponse.json([], { headers: { link: next } });
      }),
    );

    const listed = await successOf(listSyncGists(testClient(), META, GIST_DESCRIPTION));

    expect(listed).toEqual({ gists: [], complete: false });
    expect(asked).toBe(GIST_SEARCH_PAGES);
  });
});

describe('a file GitHub cut', () => {
  it('comes back marked truncated, with no raw read anywhere (decision of the fix round)', async () => {
    const gists = setupGistServer({ truncateAt: 10 });
    const id = gists.seed({ description: null, files: { [META]: 'x'.repeat(50) } });

    const gist = await successOf(getGist(testClient(), id));

    expect(gist.data.files.get(META)?.truncated).toBe(true);
    expect(gists.calls('GET raw')).toBe(0);
  });
});

// D62: GitHub pages a gist's revisions by per_page and page, with rel="next" while more remain and
// never rel="last" on this route (checked on the live API: a gist of 80 revisions is one page of
// 80 at per_page=100, with no Link header). The count adds up pages of 100 until one has no next
// page, reading GIST_REVISION_PAGES at most; past them, or on any page that fails or is malformed,
// it is unknown (a failure), never a partial count.
describe('countGistRevisions (D62)', () => {
  /** The URLs the test asks for, oldest first. */
  function urls(): () => readonly URL[] {
    let seen: readonly URL[] = [];
    const listener = ({ request }: { readonly request: Request }) => {
      seen = [...seen, new URL(request.url)];
    };
    server.events.on('request:start', listener);
    onTestFinished(() => {
      server.events.removeListener('request:start', listener);
    });
    return () => seen;
  }

  it('counts one page of 100 that comes without a Link header', async () => {
    const gists = setupGistServer();
    const id = gists.seed({
      description: GIST_DESCRIPTION,
      files: { [META]: '{}' },
      revisions: 80,
    });
    const asked = urls();

    expect(await successOf(countGistRevisions(testClient(), id))).toBe(80);
    const [url] = asked();
    expect(url?.pathname).toBe(`/gists/${id}/commits`);
    expect(url?.searchParams.get('per_page')).toBe('100');
    expect(gists.calls('GET /gists/:id/commits')).toBe(1);
  });

  it('adds up the pages, following rel="next" to the page without one', async () => {
    const gists = setupGistServer();
    const id = gists.seed({
      description: GIST_DESCRIPTION,
      files: { [META]: '{}' },
      revisions: 150,
    });
    const asked = urls();

    expect(await successOf(countGistRevisions(testClient(), id))).toBe(150);
    expect(asked().map((url) => url.searchParams.get('page'))).toEqual([null, '2']);
  });

  it('counts a gist never written since it was made', async () => {
    const gists = setupGistServer();
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });

    expect(await successOf(countGistRevisions(testClient(), id))).toBe(1);
  });

  it('counts every page up to the cap when the last of them has no next page', async () => {
    const gists = setupGistServer();
    const revisions = GIST_REVISION_PAGES * 100;
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' }, revisions });

    expect(await successOf(countGistRevisions(testClient(), id))).toBe(revisions);
    expect(gists.calls('GET /gists/:id/commits')).toBe(GIST_REVISION_PAGES);
  });

  it('leaves the count unknown once the cap is reached with a next page still to come', async () => {
    const gists = setupGistServer();
    const revisions = GIST_REVISION_PAGES * 100 + 1;
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' }, revisions });

    expect(await failureOf(countGistRevisions(testClient(), id))).toBeInstanceOf(
      GitHubValidationError,
    );
    expect(gists.calls('GET /gists/:id/commits')).toBe(GIST_REVISION_PAGES);
  });

  it.each([
    ['a page that is no list', () => HttpResponse.json({ total_count: 3 })],
    [
      'a page of more than 100',
      () =>
        HttpResponse.json(
          Array.from({ length: 101 }, (_, index) => ({ version: `v${String(index)}` })),
        ),
    ],
    [
      'a next page off the API',
      () =>
        HttpResponse.json([{ version: 'v2' }], {
          headers: {
            link: '<https://elsewhere.example.test/gists/abc123/commits?page=2>; rel="next"',
          },
        }),
    ],
  ])('leaves the count unknown for %s', async (_case, answer) => {
    server.use(http.get(`${TEST_API}/gists/abc123/commits`, answer));

    expect(await failureOf(countGistRevisions(testClient(), 'abc123'))).toBeInstanceOf(
      GitHubValidationError,
    );
  });

  it('leaves the count unknown when a later page fails', async () => {
    const gists = setupGistServer();
    const id = gists.seed({
      description: GIST_DESCRIPTION,
      files: { [META]: '{}' },
      revisions: 150,
    });
    gists.onRequest('GET /gists/:id/commits', (made) => {
      gists.failWith(made === 2 ? 500 : null);
    });

    expect(await failureOf(countGistRevisions(testClient(), id))).toBeInstanceOf(GitHubHttpError);
  });

  it('gives a failure for a missing gist and refuses a bad id without a request', async () => {
    const gists = setupGistServer();

    const missing = await failureOf(countGistRevisions(testClient(), 'abc123'));
    const bad = await failureOf(countGistRevisions(testClient(), '../user'));

    expect((missing as GitHubHttpError).status).toBe(404);
    expect(bad).toBeInstanceOf(GitHubValidationError);
    expect(gists.calls('GET /gists/:id/commits')).toBe(1);
  });
});

describe('deleteGist', () => {
  it('deletes the gist (204), and gives a 404 as an HTTP error', async () => {
    const gists = setupGistServer();
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });

    await successOf(deleteGist(testClient(), id));
    const again = await failureOf(deleteGist(testClient(), id));

    expect(gists.ids()).toEqual([]);
    expect((again as GitHubHttpError).status).toBe(404);
    expect(await failureOf(deleteGist(testClient(), '../x'))).toBeInstanceOf(GitHubValidationError);
  });
});
