import { http, HttpResponse, type JsonBodyType } from 'msw';
import { z } from 'zod';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';

// An in-memory mock of the Gist endpoints (Phase 8, T8.02, T8.06, T8.10): list, create, read and
// update of secret gists, with GitHub's truncation of large file contents and the raw file host.
// D62: each gist counts its revisions, and `GET /gists/{id}/commits` pages them as GitHub does
// (checked on the live API): by per_page and page, with rel="next" while more remain and "first"
// and "prev" past the first page, never rel="last"; one page that holds them all has no Link
// header, and a page past the end is empty. Synthetic hosts only: nothing here ever reaches
// api.github.com or gist.githubusercontent.com.

export const TEST_RAW_ORIGIN = 'https://gist.example.test';

interface StoredGist {
  readonly id: string;
  readonly description: string | null;
  readonly isPublic: boolean;
  readonly files: ReadonlyMap<string, string>;
  readonly version: number;
  readonly created: number;
  /** Revisions in GitHub's history: 1 when created, one more for each write. */
  readonly revisions: number;
}

export interface GistServerOptions {
  /** Contents longer than this many characters come back truncated, as GitHub does past 1 MB. */
  readonly truncateAt?: number;
  /** The first `updated_at`; every write moves it on by one second. */
  readonly start?: number;
  /** `updated_at` never moves, as for writes within one second (it has a one-second precision). */
  readonly sameSecond?: boolean;
}

export interface GistServer {
  /** The stored files of a gist, or null when it does not exist. */
  readonly files: (id: string) => ReadonlyMap<string, string> | null;
  readonly ids: () => readonly string[];
  /** Adds a gist as another client would; returns its id. */
  readonly seed: (input: {
    readonly description: string | null;
    readonly files: Readonly<Record<string, string>>;
    readonly isPublic?: boolean;
    /** Revisions in GitHub's history already; 1 by default, as for a gist just made. */
    readonly revisions?: number;
  }) => string;
  /** Replaces files as another device would, between two requests of the code under test. */
  readonly write: (id: string, files: Readonly<Record<string, string | null>>) => void;
  readonly remove: (id: string) => void;
  /** Every gist request answers this status until cleared (null). */
  readonly failWith: (status: number | null) => void;
  /**
   * Runs `run` with the request's number (1 first) before each request of `kind` is answered, so a
   * test can write as another device in between (a race); null removes it.
   */
  readonly onRequest: (kind: string, run: Hook | null) => void;
  /** How many requests of each kind were made, for example `PATCH /gists/:id`. */
  readonly calls: (kind: string) => number;
  /** The file names of every PATCH body so far, null entries included, oldest first. */
  readonly patchedNames: () => readonly (readonly string[])[];
}

/** A test's step before a request is answered; it may wait (an edit made while a sync runs). */
type Hook = (count: number) => void | Promise<void>;

const writeFilesSchema = z.record(
  z.string(),
  z.union([z.object({ content: z.string() }), z.null()]),
);
const createSchema = z.object({
  description: z.string().nullable().optional(),
  public: z.boolean().optional(),
  files: writeFilesSchema,
});
const updateSchema = z.object({ description: z.string().optional(), files: writeFilesSchema });

function applyFiles(
  current: ReadonlyMap<string, string>,
  changes: z.output<typeof writeFilesSchema>,
): ReadonlyMap<string, string> {
  const entries = [...current].filter(([name]) => !(name in changes));
  const written = Object.entries(changes).flatMap(([name, change]) =>
    change === null ? [] : [[name, change.content] as const],
  );
  return new Map([...entries, ...written]);
}

/** One page of a gist's revisions, newest first, paged as GitHub pages this route. */
function commitsPage(gist: StoredGist, url: URL): Response {
  const perPage = Math.min(Number(url.searchParams.get('per_page') ?? '30') || 30, 100);
  const page = Math.max(Number(url.searchParams.get('page') ?? '1') || 1, 1);
  const first = (page - 1) * perPage;
  const shown = Math.max(Math.min(perPage, gist.revisions - first), 0);
  const commits = Array.from({ length: shown }, (_, index) => ({
    version: `v${String(gist.revisions - first - index)}`,
    committed_at: '2026-11-19T09:00:00Z',
  }));
  const pageUrl = (n: number) =>
    `<${TEST_API}/gists/${gist.id}/commits?per_page=${String(perPage)}&page=${String(n)}>`;
  const links = [
    ...(first + perPage < gist.revisions ? [`${pageUrl(page + 1)}; rel="next"`] : []),
    ...(page > 1 ? [`${pageUrl(1)}; rel="first"`, `${pageUrl(page - 1)}; rel="prev"`] : []),
  ];
  return HttpResponse.json(commits, {
    headers: links.length === 0 ? {} : { link: links.join(', ') },
  });
}

export function setupGistServer(options: GistServerOptions = {}): GistServer {
  const truncateAt = options.truncateAt ?? 1024 * 1024;
  const start = options.start ?? Date.parse('2026-11-19T09:00:00Z');
  let gists: ReadonlyMap<string, StoredGist> = new Map();
  let next = 1;
  let clockTick = 0;
  let failure: number | null = null;
  let hooks: ReadonlyMap<string, Hook> = new Map();
  let counts: ReadonlyMap<string, number> = new Map();
  let patched: readonly (readonly string[])[] = [];

  const count = async (kind: string): Promise<void> => {
    const made = (counts.get(kind) ?? 0) + 1;
    counts = new Map([...counts, [kind, made]]);
    await hooks.get(kind)?.(made);
  };
  const tick = () => {
    clockTick += 1;
    return clockTick;
  };
  const step = options.sameSecond === true ? 0 : 1000;
  const updatedAt = (version: number) =>
    new Date(start + version * step).toISOString().replace('.000', '');
  const put = (gist: StoredGist) => {
    gists = new Map([...gists, [gist.id, gist]]);
  };
  const newGist = (
    description: string | null,
    isPublic: boolean,
    files: ReadonlyMap<string, string>,
    revisions = 1,
  ) => {
    const id = `${String(next).padStart(4, '0')}abcdef0123456789abcdef0123456`.slice(0, 32);
    next += 1;
    const version = tick();
    const gist = { id, description, isPublic, files, version, created: version, revisions };
    put(gist);
    return gist;
  };
  const fileJson = (gist: StoredGist, name: string, content: string, withContent: boolean) => {
    const truncated = content.length > truncateAt;
    return {
      filename: name,
      type: 'application/json',
      language: 'JSON',
      raw_url: `${TEST_RAW_ORIGIN}/example-user/${gist.id}/raw/${String(gist.version)}/${name}`,
      size: new TextEncoder().encode(content).byteLength,
      ...(withContent
        ? { truncated, content: truncated ? content.slice(0, truncateAt) : content }
        : {}),
    };
  };
  const gistJson = (gist: StoredGist, withContent: boolean): JsonBodyType => ({
    id: gist.id,
    html_url: `https://gist.github.com/example-user/${gist.id}`,
    description: gist.description,
    public: gist.isPublic,
    created_at: new Date(start + gist.created * 1000).toISOString().replace('.000', ''),
    updated_at: updatedAt(gist.version),
    truncated: false,
    files: Object.fromEntries(
      [...gist.files].map(([name, content]) => [name, fileJson(gist, name, content, withContent)]),
    ),
  });
  const failed = () =>
    failure === null ? null : HttpResponse.json({ message: 'Failure' }, { status: failure });

  server.use(
    http.get(`${TEST_API}/gists`, async () => {
      await count('GET /gists');
      return failed() ?? HttpResponse.json([...gists.values()].map((g) => gistJson(g, false)));
    }),
    http.post(`${TEST_API}/gists`, async ({ request }) => {
      await count('POST /gists');
      const refused = failed();
      if (refused !== null) {
        return refused;
      }
      const body = createSchema.parse(await request.json());
      const files = applyFiles(new Map(), body.files);
      const gist = newGist(body.description ?? null, body.public ?? false, files);
      return HttpResponse.json(gistJson(gist, true), { status: 201 });
    }),
    http.get(`${TEST_API}/gists/:id`, async ({ params }) => {
      await count('GET /gists/:id');
      const gist = gists.get(String(params.id));
      return (
        failed() ??
        (gist === undefined
          ? HttpResponse.json({ message: 'Not Found' }, { status: 404 })
          : HttpResponse.json(gistJson(gist, true)))
      );
    }),
    http.delete(`${TEST_API}/gists/:id`, async ({ params }) => {
      await count('DELETE /gists/:id');
      const id = String(params.id);
      if (!gists.has(id)) {
        return HttpResponse.json({ message: 'Not Found' }, { status: 404 });
      }
      gists = new Map([...gists].filter(([key]) => key !== id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.patch(`${TEST_API}/gists/:id`, async ({ params, request }) => {
      await count('PATCH /gists/:id');
      const refused = failed();
      if (refused !== null) {
        return refused;
      }
      const gist = gists.get(String(params.id));
      if (gist === undefined) {
        return HttpResponse.json({ message: 'Not Found' }, { status: 404 });
      }
      const body = updateSchema.parse(await request.json());
      patched = [...patched, Object.keys(body.files)];
      const updated = {
        ...gist,
        files: applyFiles(gist.files, body.files),
        version: tick(),
        revisions: gist.revisions + 1,
      };
      put(updated);
      return HttpResponse.json(gistJson(updated, true));
    }),
    http.get(`${TEST_API}/gists/:id/commits`, async ({ params, request }) => {
      await count('GET /gists/:id/commits');
      const gist = gists.get(String(params.id));
      if (gist === undefined) {
        return failed() ?? HttpResponse.json({ message: 'Not Found' }, { status: 404 });
      }
      return failed() ?? commitsPage(gist, new URL(request.url));
    }),
    http.get(`${TEST_RAW_ORIGIN}/:user/:id/raw/:version/:name`, async ({ params }) => {
      await count('GET raw');
      const content = gists.get(String(params.id))?.files.get(String(params.name));
      return content === undefined
        ? new HttpResponse('Not Found', { status: 404 })
        : new HttpResponse(content, { headers: { 'content-type': 'text/plain' } });
    }),
  );

  return {
    files: (id) => gists.get(id)?.files ?? null,
    ids: () => [...gists.keys()],
    seed: (input) =>
      newGist(
        input.description,
        input.isPublic ?? false,
        new Map(Object.entries(input.files)),
        input.revisions,
      ).id,
    write: (id, files) => {
      const gist = gists.get(id);
      if (gist !== undefined) {
        const changes = Object.fromEntries(
          Object.entries(files).map(([name, content]) => [
            name,
            content === null ? null : { content },
          ]),
        );
        put({
          ...gist,
          files: applyFiles(gist.files, changes),
          version: tick(),
          revisions: gist.revisions + 1,
        });
      }
    },
    remove: (id) => {
      gists = new Map([...gists].filter(([key]) => key !== id));
    },
    failWith: (status) => {
      failure = status;
    },
    onRequest: (kind, run) => {
      hooks = new Map([
        ...[...hooks].filter(([key]) => key !== kind),
        ...(run === null ? [] : [[kind, run] as const]),
      ]);
    },
    calls: (kind) => counts.get(kind) ?? 0,
    patchedNames: () => patched,
  };
}
