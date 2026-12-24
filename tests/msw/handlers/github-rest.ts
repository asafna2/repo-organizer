import { http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';

// Handler factories for the GitHub REST endpoints. Tests add them with `server.use(...)`.
// Synthetic hosts only: nothing here ever reaches api.github.com.
export const TEST_API = 'https://api.example.test';

export interface ListOptions {
  readonly baseUrl?: string;
  /** Overrides the client's `per_page`, so a few items can span several pages. */
  readonly perPage?: number;
  /** Called with every request, for assertions on URLs and headers. */
  readonly onRequest?: (request: Request) => void;
}

function pageUrl(url: URL, page: number): string {
  const params = new URLSearchParams([
    ...[...url.searchParams].filter(([name]) => name !== 'page'),
    ['page', String(page)],
  ]);
  return `${url.origin}${url.pathname}?${params.toString()}`;
}

/** GitHub-style pagination headers for `page` of `lastPage`. */
export function linkHeaders(url: URL, page: number, lastPage: number): Record<string, string> {
  const links = [
    page < lastPage ? `<${pageUrl(url, page + 1)}>; rel="next"` : null,
    page < lastPage ? `<${pageUrl(url, lastPage)}>; rel="last"` : null,
    page > 1 ? `<${pageUrl(url, 1)}>; rel="first"` : null,
    page > 1 ? `<${pageUrl(url, page - 1)}>; rel="prev"` : null,
  ].filter((link): link is string => link !== null);
  return links.length === 0 ? {} : { link: links.join(', ') };
}

export function rateLimitHeaders(
  remaining = 4999,
  resetSeconds = 1_900_000_000,
): Record<string, string> {
  return {
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': String(remaining),
    'x-ratelimit-used': String(5000 - remaining),
    'x-ratelimit-reset': String(resetSeconds),
    'x-ratelimit-resource': 'core',
  };
}

function pagedResponse(
  request: Request,
  items: readonly unknown[],
  options: ListOptions,
): Response {
  const url = new URL(request.url);
  const perPage = options.perPage ?? Number(url.searchParams.get('per_page') ?? '30');
  const page = Number(url.searchParams.get('page') ?? '1');
  const lastPage = Math.max(1, Math.ceil(items.length / perPage));
  const slice = items.slice((page - 1) * perPage, page * perPage);
  return HttpResponse.json(slice, {
    headers: { ...linkHeaders(url, page, lastPage), ...rateLimitHeaders() },
  });
}

/** A list endpoint served in pages with Link headers. */
export function pagedList(
  path: string,
  items: readonly unknown[],
  options: ListOptions = {},
): HttpHandler {
  return http.get(`${options.baseUrl ?? TEST_API}${path}`, ({ request }) => {
    options.onRequest?.(request);
    return pagedResponse(request, items, options);
  });
}

/** `GET /user/starred` (star+json items). */
export function starredHandler(items: readonly unknown[], options: ListOptions = {}): HttpHandler {
  return pagedList('/user/starred', items, options);
}

/**
 * `GET /user/repos`. Like GitHub, it answers 422 when `type` is combined with `affiliation` or
 * `visibility` (GNF Q6), and filters by `visibility=private|public`.
 */
export function userReposHandler(
  items: readonly unknown[],
  options: ListOptions = {},
): HttpHandler {
  return http.get(`${options.baseUrl ?? TEST_API}/user/repos`, ({ request }) => {
    options.onRequest?.(request);
    const params = new URL(request.url).searchParams;
    if (params.has('type') && (params.has('affiliation') || params.has('visibility'))) {
      return HttpResponse.json({ message: 'Validation Failed' }, { status: 422 });
    }
    const visibility = params.get('visibility') ?? 'all';
    const visible = items.filter(
      (item) => visibility === 'all' || isPrivateItem(item) === (visibility === 'private'),
    );
    return pagedResponse(request, visible, options);
  });
}

function isPrivateItem(item: unknown): boolean {
  return typeof item === 'object' && item !== null && 'private' in item && item.private === true;
}

/**
 * `GET /user` with an optional `x-oauth-scopes` header (classic tokens only) and an optional
 * `github-authentication-token-expiration` header, as GitHub writes it (D62).
 */
export function userHandler(
  user: JsonBodyType,
  options: {
    readonly baseUrl?: string;
    readonly scopes?: string;
    readonly expiresAt?: string;
  } = {},
): HttpHandler {
  return http.get(`${options.baseUrl ?? TEST_API}/user`, () =>
    HttpResponse.json(user, {
      headers: {
        ...rateLimitHeaders(),
        ...(options.scopes === undefined ? {} : { 'x-oauth-scopes': options.scopes }),
        ...(options.expiresAt === undefined
          ? {}
          : { 'github-authentication-token-expiration': options.expiresAt }),
      },
    }),
  );
}
