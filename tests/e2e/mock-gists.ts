// D62: the Gist endpoints of the e2e mock GitHub, in memory: list, create, read and update of
// secret gists, and their revisions (`GET /gists/{id}/commits`, one per write, paged by the
// server as GitHub pages that route: rel="next", "first" and "prev", never rel="last"). Enough
// for a real enable from the settings, the restore's probe and its "Restore everything". The
// extension never reads the raw file host, so contents are not truncated here. Synthetic ids and
// the synthetic user only.
import { z } from 'zod';

interface StoredGist {
  readonly id: string;
  readonly description: string | null;
  readonly isPublic: boolean;
  readonly files: ReadonlyMap<string, string>;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Revisions in GitHub's history: 1 when created, one more for each write. */
  readonly revisions: number;
}

/** A JSON answer, or a list the server pages (`per_page`, `page`, Link). */
export type GistReply =
  | { readonly status: number; readonly body: unknown }
  | {
      readonly page: readonly unknown[];
      /** GitHub's Link of `GET /gists/{id}/commits` has no rel="last" (checked on the live API). */
      readonly withoutLast?: boolean;
    };

export interface MockGists {
  /** Whether `path` is one of the Gist endpoints. */
  readonly handles: (path: string) => boolean;
  readonly answer: (method: string, path: string, body: string) => GistReply;
  /** How many gists there are now. */
  readonly count: () => number;
  /** The revisions GitHub would keep of each gist, oldest gist first. */
  readonly revisions: () => readonly number[];
}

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

const NOT_FOUND: GistReply = { status: 404, body: { message: 'Not Found' } };
const INVALID: GistReply = { status: 422, body: { message: 'Validation Failed' } };

/** GitHub's timestamps: whole seconds, UTC. */
function stamp(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

function applyFiles(
  current: ReadonlyMap<string, string>,
  changes: z.output<typeof writeFilesSchema>,
): ReadonlyMap<string, string> {
  const kept = [...current].filter(([name]) => !(name in changes));
  const written = Object.entries(changes).flatMap(([name, change]) =>
    change === null ? [] : [[name, change.content] as const],
  );
  return new Map([...kept, ...written]);
}

function gistJson(gist: StoredGist, withContent: boolean): unknown {
  const files = [...gist.files].map(
    ([name, content]) =>
      [
        name,
        {
          filename: name,
          type: 'application/json',
          language: 'JSON',
          size: new TextEncoder().encode(content).byteLength,
          ...(withContent ? { truncated: false, content } : {}),
        },
      ] as const,
  );
  return {
    id: gist.id,
    html_url: `https://gist.github.com/example-user/${gist.id}`,
    description: gist.description,
    public: gist.isPublic,
    created_at: gist.createdAt,
    updated_at: gist.updatedAt,
    truncated: false,
    files: Object.fromEntries(files),
  };
}

/** One commit per revision, newest first, as `GET /gists/{id}/commits` lists them. */
function commitsOf(gist: StoredGist): readonly unknown[] {
  return Array.from({ length: gist.revisions }, (_, index) => ({
    version: `v${String(gist.revisions - index)}`,
    committed_at: gist.updatedAt,
  }));
}

function parsed<T>(schema: z.ZodType<T>, body: string): T | null {
  try {
    const result = schema.safeParse(JSON.parse(body));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function createMockGists(): MockGists {
  let gists: ReadonlyMap<string, StoredGist> = new Map();
  let next = 1;
  const put = (gist: StoredGist): StoredGist => {
    gists = new Map([...gists, [gist.id, gist]]);
    return gist;
  };
  const create = (body: string): GistReply => {
    const input = parsed(createSchema, body);
    if (input === null) {
      return INVALID;
    }
    const id = (0xe2e00000 + next).toString(16).padStart(32, '0');
    next += 1;
    const at = stamp();
    const files = applyFiles(new Map(), input.files);
    const gist = { id, description: input.description ?? null, isPublic: input.public ?? false };
    const created = put({ ...gist, files, createdAt: at, updatedAt: at, revisions: 1 });
    return { status: 201, body: gistJson(created, true) };
  };
  const update = (gist: StoredGist, body: string): GistReply => {
    const input = parsed(updateSchema, body);
    if (input === null) {
      return INVALID;
    }
    const description = input.description ?? gist.description;
    const files = applyFiles(gist.files, input.files);
    const revisions = gist.revisions + 1;
    const updated = put({ ...gist, description, files, updatedAt: stamp(), revisions });
    return { status: 200, body: gistJson(updated, true) };
  };
  const one = (method: string, id: string, rest: string, body: string): GistReply => {
    const gist = gists.get(id);
    if (gist === undefined) {
      return NOT_FOUND;
    }
    if (rest === '/commits' && method === 'GET') {
      return { page: commitsOf(gist), withoutLast: true };
    }
    if (rest === '' && method === 'GET') {
      return { status: 200, body: gistJson(gist, true) };
    }
    return rest === '' && method === 'PATCH' ? update(gist, body) : NOT_FOUND;
  };
  return {
    handles: (path) => path === '/gists' || path.startsWith('/gists/'),
    answer: (method, path, body) => {
      if (path === '/gists') {
        if (method === 'POST') {
          return create(body);
        }
        const listed = [...gists.values()].toReversed().map((gist) => gistJson(gist, false));
        return method === 'GET' ? { page: listed } : NOT_FOUND;
      }
      const [, , id = '', ...rest] = path.split('/');
      return one(method, id, rest.length === 0 ? '' : `/${rest.join('/')}`, body);
    },
    count: () => gists.size,
    revisions: () => [...gists.values()].map((gist) => gist.revisions),
  };
}
