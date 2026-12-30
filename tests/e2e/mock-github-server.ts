// T2.17 (A3): a local stand-in for api.github.com with synthetic data, for the E2E build, which
// points WXT_GITHUB_API_BASE here (scripts/build-mode.ts). It answers the endpoints Phase 2 uses
// with Link pagination and rate limit headers, refuses any other token with 401, and sends
// permissive CORS headers. D62: the Gist endpoints too (mock-gists.ts), and the token's expiry on
// `/user`, which GitHub does not expose to CORS: the extension reads it by its host permission,
// as it does on api.github.com (the e2e build adds the mock's origin, wxt.config.ts). Synthetic
// owners only (example-user, example-org); the fake token has no real token prefix. D63: a
// dataset may star the upstreams of the owned forks too (mock-data.ts `forkUpstreams`).
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { E2E_API_BASE } from '../../scripts/build-mode.ts';
import {
  SAVABLE_REPOS,
  TEAM_OWNER,
  ownedRepoJson,
  rateLimitJson,
  datasetNodeJson,
  savableNodeJson,
  starredItems,
  teamRepoJson,
  type MockDataset,
} from './mock-data';
import { createMockGists, type GistReply, type MockGists } from './mock-gists';

export { SAVABLE_REPOS, ownedRepoJson, starredItemJson, type MockDataset } from './mock-data';

export const MOCK_TOKEN = 'e2e_fake_token_for_the_mock_0001';

export interface MockGitHub {
  readonly origin: string;
  /** `METHOD /path` of every request so far, oldest first. */
  readonly requests: () => readonly string[];
  /** T7.25: the repositories a PUT starred that the dataset does not star, lower case. */
  readonly starsAdded: () => readonly string[];
  /** D62: how many gists the mock holds now. */
  readonly gistCount: () => number;
  /** D62: the revisions of each gist the mock holds, oldest gist first. */
  readonly gistRevisions: () => readonly number[];
  readonly close: () => Promise<void>;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  // Phase 3: POST for GraphQL (saved repositories, T3.24, T3.26) and PUT for a star (T3.25).
  // Phase 6: DELETE for a bulk unstar (T6.11); T7.25: DELETE also for the unstar of an owner
  // import's undo. D62: PATCH for a gist write.
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers':
    'Authorization, Accept, Content-Type, X-GitHub-Api-Version, If-None-Match',
  'access-control-allow-private-network': 'true',
  'access-control-expose-headers':
    'Link, ETag, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Used, X-RateLimit-Reset, X-RateLimit-Resource, X-OAuth-Scopes, Retry-After',
  'access-control-max-age': '600',
};

const RATE_HEADERS = {
  'x-ratelimit-limit': '5000',
  'x-ratelimit-remaining': '4990',
  'x-ratelimit-used': '10',
  'x-ratelimit-reset': '1900000000',
  'x-ratelimit-resource': 'core',
};

function send(response: ServerResponse, status: number, body: unknown, headers = {}): void {
  response.writeHead(status, {
    ...CORS_HEADERS,
    ...RATE_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    ...headers,
  });
  response.end(body === null ? undefined : JSON.stringify(body));
}

/** GitHub's Link of a page; some routes (a gist's commits) give no rel="last". */
function linkHeader(
  url: URL,
  page: number,
  last: number,
  withLast: boolean,
): Record<string, string> {
  const at = (target: number) => {
    const params = new URLSearchParams(url.searchParams);
    params.set('page', String(target));
    return `${E2E_API_BASE}${url.pathname}?${params.toString()}`;
  };
  const links = [
    ...(page < last ? [`<${at(page + 1)}>; rel="next"`] : []),
    ...(page < last && withLast ? [`<${at(last)}>; rel="last"`] : []),
    ...(page > 1 ? [`<${at(1)}>; rel="first"`, `<${at(page - 1)}>; rel="prev"`] : []),
  ];
  return links.length === 0 ? {} : { link: links.join(', ') };
}

function sendPage(
  response: ServerResponse,
  url: URL,
  items: readonly unknown[],
  withLast = true,
): void {
  const perPage = Math.min(100, Number(url.searchParams.get('per_page') ?? '30'));
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
  const last = Math.max(1, Math.ceil(items.length / perPage));
  send(
    response,
    200,
    items.slice((page - 1) * perPage, page * perPage),
    linkHeader(url, page, last, withLast),
  );
}

function ownedFor(dataset: MockDataset, url: URL): readonly unknown[] {
  const visibility = url.searchParams.get('visibility') ?? 'all';
  const all = Array.from({ length: dataset.owned }, (_, index) => ownedRepoJson(index, dataset));
  return all.filter((repo) => visibility === 'all' || repo.visibility === visibility);
}

const GRAPHQL_RATE = { cost: 1, remaining: 4999, resetAt: '2030-01-01T00:00:00Z' };

/** Like GitHub: a known repository's node, or null with a NOT_FOUND error at its path. */
function graphqlAnswer(dataset: MockDataset, body: string): unknown {
  const parsed = JSON.parse(body) as { readonly variables?: Readonly<Record<string, unknown>> };
  const variables = parsed.variables ?? {};
  const known = SAVABLE_REPOS.map((name) => savableNodeJson(name));
  const { ids } = variables;
  const entries: readonly (readonly [string | number, unknown])[] = Array.isArray(ids)
    ? ids.map((id, index) => [index, known.find((node) => node?.id === id) ?? null] as const)
    : Object.keys(variables)
        .filter((key) => /^o\d+$/u.test(key))
        .map((key) => {
          const index = key.slice(1);
          const fullName = `${String(variables[key])}/${String(variables[`n${index}`])}`;
          const node = savableNodeJson(fullName) ?? datasetNodeJson(dataset, fullName);
          return [`r${index}`, node] as const;
        });
  const errors = entries.flatMap(([at, node]) =>
    node === null ? [{ type: 'NOT_FOUND', path: Array.isArray(ids) ? ['nodes', at] : [at] }] : [],
  );
  const data = Array.isArray(ids)
    ? { rateLimit: GRAPHQL_RATE, nodes: entries.map(([, node]) => node) }
    : { rateLimit: GRAPHQL_RATE, ...Object.fromEntries(entries) };
  return errors.length === 0 ? { data } : { data, errors };
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      text += chunk;
    });
    request.on('end', () => {
      resolve(text);
    });
    request.on('error', reject);
  });
}

/** A star a PUT gave a repository the dataset does not star (T7.25), and when. */
interface AddedStar {
  readonly key: string;
  readonly at: number;
}

/**
 * Phase 6 (T6.11): the stars the user removed through the mock (DELETE), until a PUT gives them
 * back; T7.25: the stars a PUT gave other repositories (an owner import), until a DELETE takes
 * them. The starred list follows both, and the check of one star answers by them.
 */
interface StarState {
  readonly isStarred: (fullName: string) => boolean;
  /** The added stars, newest first. */
  readonly added: () => readonly AddedStar[];
  readonly write: (method: string, fullName: string) => void;
}

function createStarState(dataset: MockDataset): StarState {
  const base: ReadonlySet<string> = new Set(
    starredItems(dataset).map((item) => item.repo.full_name.toLowerCase()),
  );
  let unstarred: ReadonlySet<string> = new Set();
  let added: readonly AddedStar[] = [];
  const isBase = (key: string) => base.has(key);
  return {
    isStarred: (fullName) => {
      const key = fullName.toLowerCase();
      return isBase(key) ? !unstarred.has(key) : added.some((star) => star.key === key);
    },
    added: () => added,
    write: (method, fullName) => {
      const key = fullName.toLowerCase();
      const others = added.filter((star) => star.key !== key);
      if (method === 'DELETE') {
        unstarred = new Set([...unstarred, key]);
        added = others;
      } else if (method === 'PUT') {
        unstarred = new Set([...unstarred].filter((name) => name !== key));
        added = isBase(key) ? others : [{ key, at: Date.now() }, ...others];
      }
    },
  };
}

/** The starred list, newest first: the added stars of TEAM_OWNER, then the dataset's. */
function starredFor(dataset: MockDataset, stars: StarState): readonly unknown[] {
  const team = Array.from({ length: dataset.team ?? 0 }, (_, i) => teamRepoJson(i));
  const added = stars.added().flatMap(({ key, at }) => {
    const repo = team.find((each) => each.full_name.toLowerCase() === key);
    return repo === undefined ? [] : [{ starred_at: new Date(at).toISOString(), repo }];
  });
  const listed = starredItems(dataset).filter((item) => stars.isStarred(item.repo.full_name));
  return [...added, ...listed];
}

/** `PUT`, `DELETE` or `GET /user/starred/:owner/:repo`: a star write, or whether it is starred. */
function starRoute(method: string, path: string, stars: StarState, response: ServerResponse) {
  const fullName = decodeURIComponent(path.slice('/user/starred/'.length));
  stars.write(method, fullName);
  const starred = method !== 'GET' || stars.isStarred(fullName);
  send(response, starred ? 204 : 404, starred ? null : { message: 'Not Found' });
}

function route(dataset: MockDataset, request: RouteRequest, response: ServerResponse): void {
  const { url, method, stars } = request;
  const path = url.pathname;
  if (path === '/user') {
    const scopes = dataset.starWrite === true ? { 'x-oauth-scopes': 'public_repo' } : {};
    const expiry =
      dataset.tokenExpiresAt === undefined
        ? {}
        : { 'github-authentication-token-expiration': dataset.tokenExpiresAt };
    send(response, 200, { login: 'example-user', id: 501 }, { ...scopes, ...expiry });
  } else if (path === '/rate_limit') {
    send(response, 200, rateLimitJson());
  } else if (path === '/user/repos') {
    sendPage(response, url, ownedFor(dataset, url));
  } else if (path === '/user/starred') {
    sendPage(response, url, starredFor(dataset, stars));
  } else if (path.startsWith('/user/starred/')) {
    starRoute(method, path, stars, response);
  } else if (!teamRoute(dataset, url, response) && !forkRoute(dataset, url, response)) {
    send(response, 404, { message: 'Not Found' });
  }
}

/**
 * Round 3 (the user's item 17): an owned fork of the dataset as `GET /repos/{fork}`, with its
 * upstream example-org/<same name>, and the compare of the two, two commits behind; else false.
 */
function forkRoute(dataset: MockDataset, url: URL, response: ServerResponse): boolean {
  const forks = Array.from({ length: dataset.owned }, (_, index) =>
    ownedRepoJson(index, dataset),
  ).filter((repo) => repo.fork);
  const fork = forks.find((repo) => url.pathname === `/repos/${repo.full_name}`);
  if (fork !== undefined) {
    const parent = { ...fork, full_name: `example-org/${fork.name}`, default_branch: 'main' };
    send(response, 200, { ...fork, default_branch: 'main', parent });
    return true;
  }
  const upstream = forks.find((repo) =>
    url.pathname.startsWith(`/repos/example-org/${repo.name}/compare/`),
  );
  if (upstream !== undefined) {
    send(response, 200, {
      status: 'behind',
      ahead_by: 0,
      behind_by: 2,
      total_commits: 0,
      commits: [],
    });
    return true;
  }
  return false;
}

interface RouteRequest {
  readonly url: URL;
  readonly method: string;
  readonly stars: StarState;
}

/** T7.25: the owner TEAM_OWNER as `GET /users/{owner}` and its public repositories; else false. */
function teamRoute(dataset: MockDataset, url: URL, response: ServerResponse): boolean {
  if (url.pathname === `/users/${TEAM_OWNER}`) {
    // Round 3 (D56): `public_repos`, the M of the owner bar's "N of M".
    const publicRepos = dataset.team ?? 0;
    send(response, 200, {
      login: TEAM_OWNER,
      id: 503,
      type: 'Organization',
      public_repos: publicRepos,
    });
    return true;
  }
  if (url.pathname === `/orgs/${TEAM_OWNER}/repos`) {
    sendPage(
      response,
      url,
      Array.from({ length: dataset.team ?? 0 }, (_, i) => teamRepoJson(i)),
    );
    return true;
  }
  return false;
}

function sendGist(response: ServerResponse, url: URL, reply: GistReply): void {
  if ('page' in reply) {
    sendPage(response, url, reply.page, reply.withoutLast !== true);
  } else {
    send(response, reply.status, reply.body);
  }
}

interface MockState {
  readonly stars: StarState;
  readonly gists: MockGists;
}

function handler(dataset: MockDataset, state: MockState, seen: (line: string) => void) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    const url = new URL(request.url ?? '/', E2E_API_BASE);
    const method = request.method ?? 'GET';
    seen(`${method} ${url.pathname}`);
    if (method === 'OPTIONS') {
      send(response, 204, null);
    } else if (request.headers.authorization !== `Bearer ${MOCK_TOKEN}`) {
      send(response, 401, { message: 'Bad credentials' });
    } else if (method === 'POST' && url.pathname === '/graphql') {
      void readBody(request).then((body) => {
        send(response, 200, graphqlAnswer(dataset, body));
      });
    } else if (state.gists.handles(url.pathname)) {
      void readBody(request).then((body) => {
        sendGist(response, url, state.gists.answer(method, url.pathname, body));
      });
    } else {
      route(dataset, { url, method, stars: state.stars }, response);
    }
  };
}

function listen(server: Server): Promise<void> {
  const { hostname, port } = new URL(E2E_API_BASE);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(port), hostname, () => {
      resolve();
    });
  });
}

/** Starts the mock on the E2E base (fixed: the E2E build has it baked in). */
export async function startMockGitHub(dataset: MockDataset): Promise<MockGitHub> {
  let lines: readonly string[] = [];
  const stars = createStarState(dataset);
  const gists = createMockGists();
  const server = createServer(
    handler(dataset, { stars, gists }, (line) => {
      lines = [...lines, line];
    }),
  );
  await listen(server);
  return {
    origin: E2E_API_BASE,
    requests: () => lines,
    starsAdded: () => stars.added().map((star) => star.key),
    gistCount: () => gists.count(),
    gistRevisions: () => gists.revisions(),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}
