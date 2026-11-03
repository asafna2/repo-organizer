// T2.17 (A3): a local stand-in for api.github.com with synthetic data, for the E2E build, which
// points WXT_GITHUB_API_BASE here (scripts/build-mode.ts). It answers the endpoints Phase 2 uses
// with Link pagination and rate limit headers, refuses any other token with 401, and sends
// permissive CORS headers, so the extension needs no extra host permission. Synthetic owners
// only (example-user, example-org); the fake token has no real token prefix.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { E2E_API_BASE } from '../../scripts/build-mode.ts';
import { ownedRepoJson, rateLimitJson, starredItemJson, type MockDataset } from './mock-data';

export { ownedRepoJson, starredItemJson, type MockDataset } from './mock-data';

export const MOCK_TOKEN = 'e2e_fake_token_for_the_mock_0001';

export interface MockGitHub {
  readonly origin: string;
  /** `METHOD /path` of every request so far, oldest first. */
  readonly requests: () => readonly string[];
  readonly close: () => Promise<void>;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'Authorization, Accept, X-GitHub-Api-Version, If-None-Match',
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

function linkHeader(url: URL, page: number, last: number): Record<string, string> {
  const at = (target: number) => {
    const params = new URLSearchParams(url.searchParams);
    params.set('page', String(target));
    return `${E2E_API_BASE}${url.pathname}?${params.toString()}`;
  };
  const links = [
    ...(page < last ? [`<${at(page + 1)}>; rel="next"`, `<${at(last)}>; rel="last"`] : []),
    ...(page > 1 ? [`<${at(1)}>; rel="first"`, `<${at(page - 1)}>; rel="prev"`] : []),
  ];
  return links.length === 0 ? {} : { link: links.join(', ') };
}

function sendPage(response: ServerResponse, url: URL, items: readonly unknown[]): void {
  const perPage = Math.min(100, Number(url.searchParams.get('per_page') ?? '30'));
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
  const last = Math.max(1, Math.ceil(items.length / perPage));
  send(
    response,
    200,
    items.slice((page - 1) * perPage, page * perPage),
    linkHeader(url, page, last),
  );
}

function ownedFor(dataset: MockDataset, url: URL): readonly unknown[] {
  const visibility = url.searchParams.get('visibility') ?? 'all';
  const all = Array.from({ length: dataset.owned }, (_, index) => ownedRepoJson(index, dataset));
  return all.filter((repo) => visibility === 'all' || repo.visibility === visibility);
}

function route(dataset: MockDataset, url: URL, response: ServerResponse): void {
  const path = url.pathname;
  if (path === '/user') {
    send(response, 200, { login: 'example-user', id: 501 });
  } else if (path === '/rate_limit') {
    send(response, 200, rateLimitJson());
  } else if (path === '/user/repos') {
    sendPage(response, url, ownedFor(dataset, url));
  } else if (path === '/user/starred') {
    sendPage(
      response,
      url,
      Array.from({ length: dataset.starred }, (_, i) => starredItemJson(i)),
    );
  } else if (path.startsWith('/user/starred/')) {
    send(response, 204, null);
  } else {
    send(response, 404, { message: 'Not Found' });
  }
}

function handler(dataset: MockDataset, seen: (line: string) => void) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    const url = new URL(request.url ?? '/', E2E_API_BASE);
    seen(`${request.method ?? 'GET'} ${url.pathname}`);
    if (request.method === 'OPTIONS') {
      send(response, 204, null);
    } else if (request.headers.authorization !== `Bearer ${MOCK_TOKEN}`) {
      send(response, 401, { message: 'Bad credentials' });
    } else {
      route(dataset, url, response);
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
  const server = createServer(
    handler(dataset, (line) => {
      lines = [...lines, line];
    }),
  );
  await listen(server);
  return {
    origin: E2E_API_BASE,
    requests: () => lines,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}
