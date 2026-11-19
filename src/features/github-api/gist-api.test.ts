// T8.02 (PRD 3.7, Gate G7 conservative branch, D61): the Gist endpoints of the sync. Create a
// secret gist (201), read it (200), update it, find the extension's gist by its description and
// meta file, and read a file whose content GitHub truncated through its raw URL, without the token
// and only on the allowed raw host. 401, 403 and 404 come back as typed errors.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { TEST_RAW_ORIGIN, setupGistServer } from '../../../tests/support/gist-server';
import { failureOf, successOf, testClient } from '../../../tests/support/github-client';
import { GitHubAuthError, GitHubHttpError, GitHubValidationError } from './errors';
import {
  GIST_DESCRIPTION,
  createGist,
  createRawReader,
  findGistByFile,
  getGist,
  readGistFile,
  updateGist,
} from './gist-api';

const META = 'repo-organizer.meta.json';
const raw = () => createRawReader({ origins: [TEST_RAW_ORIGIN] });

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

describe('findGistByFile', () => {
  it('finds the gist with the description and the meta file, and ignores others', async () => {
    const gists = setupGistServer();
    gists.seed({ description: 'Something else', files: { [META]: '{}' } });
    gists.seed({ description: GIST_DESCRIPTION, files: { 'notes.txt': 'x' } });
    const id = gists.seed({ description: GIST_DESCRIPTION, files: { [META]: '{}' } });

    const found = await successOf(findGistByFile(testClient(), META, GIST_DESCRIPTION));

    expect(found?.id).toBe(id);
  });

  it('gives null when there is no such gist, and a 403 as an HTTP error', async () => {
    const gists = setupGistServer();

    expect(await successOf(findGistByFile(testClient(), META, GIST_DESCRIPTION))).toBeNull();
    gists.failWith(403);
    const error = await failureOf(findGistByFile(testClient(), META, GIST_DESCRIPTION));
    expect((error as GitHubHttpError).status).toBe(403);
  });
});

describe('readGistFile', () => {
  it('uses the content when it is whole', async () => {
    const gists = setupGistServer();
    const id = gists.seed({ description: null, files: { [META]: '{"whole":true}' } });
    const gist = await successOf(getGist(testClient(), id));
    const file = gist.data.files.get(META);
    if (file === undefined) {
      throw new Error('The file is missing.');
    }

    expect(await successOf(readGistFile(file, raw()))).toBe('{"whole":true}');
    expect(gists.calls('GET raw')).toBe(0);
  });

  it('reads a truncated file through its raw URL, never trusting the truncated content', async () => {
    const gists = setupGistServer({ truncateAt: 10 });
    const content = JSON.stringify({ body: 'x'.repeat(50) });
    const id = gists.seed({ description: null, files: { [META]: content } });
    let authorization: string | null = 'unset';
    server.events.on('request:start', ({ request }) => {
      if (request.url.startsWith(TEST_RAW_ORIGIN)) {
        authorization = request.headers.get('authorization');
      }
    });
    const gist = await successOf(getGist(testClient(), id));
    const file = gist.data.files.get(META);
    if (file === undefined) {
      throw new Error('The file is missing.');
    }

    expect(file.truncated).toBe(true);
    expect(await successOf(readGistFile(file, raw()))).toBe(content);
    expect(authorization).toBeNull();
    server.events.removeAllListeners();
  });

  it('refuses a raw URL on another host, and a raw body over the cap', async () => {
    const file = {
      filename: META,
      size: 10,
      truncated: true,
      content: null,
      rawUrl: 'https://evil.example.test/raw/x',
    };
    const gists = setupGistServer({ truncateAt: 1 });
    const id = gists.seed({ description: null, files: { [META]: 'x'.repeat(100) } });
    const gist = await successOf(getGist(testClient(), id));
    const big = gist.data.files.get(META);
    if (big === undefined) {
      throw new Error('The file is missing.');
    }

    expect(await failureOf(readGistFile(file, raw()))).toBeInstanceOf(GitHubValidationError);
    const capped = createRawReader({ origins: [TEST_RAW_ORIGIN], maxBytes: 20 });
    expect(await failureOf(readGistFile(big, capped))).toBeInstanceOf(GitHubValidationError);
  });

  it('gives a raw 404 as an HTTP error', async () => {
    setupGistServer();
    const file = {
      filename: META,
      size: 10,
      truncated: true,
      content: null,
      rawUrl: `${TEST_RAW_ORIGIN}/example-user/gone/raw/1/${META}`,
    };

    const error = await failureOf(readGistFile(file, raw()));

    expect((error as GitHubHttpError).status).toBe(404);
  });
});
