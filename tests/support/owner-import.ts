import { http, HttpResponse } from 'msw';
import { beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  createWriteThrottle,
  type WriteThrottle,
} from '../../src/features/github-api/write-throttle';
import { createImportBatchStore } from '../../src/features/owners/import-batch-store';
import {
  planImport,
  type ImportChoice,
  type ImportPlan,
} from '../../src/features/owners/import-plan';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import type { GitHubRepoFields, ImportBatch } from '../../src/shared/db/types';
import { createLogger } from '../../src/shared/logger';
import { repoFields, restRepoJson } from '../fixtures/corpus';
import { TEST_API, linkHeaders } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { testStoreDeps, type TestStoreDeps } from './user-data';

// The harness of the owner import tests (T7.23, FR-19): the repositories of `example-org` (or a
// user) on the test API host, the star endpoint that logs every PUT and DELETE with the store
// clock's time, and a write bucket on the fake storage.local whose waits move that clock.

export const quiet = createLogger({ dev: false });

export interface StarRequest {
  readonly method: string;
  readonly name: string;
  readonly at: number;
}

/** The GitHub fields of `owner/repo-<id>`. */
export function ownerRepo(id: number, owner = 'example-org'): GitHubRepoFields {
  return repoFields({
    id,
    nodeId: `R_${String(id)}`,
    fullName: `${owner}/repo-${String(id)}`,
    ownerLogin: owner,
    htmlUrl: `https://github.com/${owner}/repo-${String(id)}`,
    topics: ['hardware'],
    language: 'HTML',
  });
}

export function listedOf(...ids: readonly number[]): ReadonlyMap<number, GitHubRepoFields> {
  return new Map(ids.map((id) => [id, ownerRepo(id)]));
}

export interface OwnerServer {
  /** Every list request, as path and query. */
  readonly lists: () => readonly string[];
}

/** `GET /users/{login}` and its listing: repositories 1 to `total`, forks and archived marked. */
export function serveOwner(
  login: string,
  type: 'User' | 'Organization',
  total: number,
  flags: { readonly forks?: readonly number[]; readonly archived?: readonly number[] } = {},
): OwnerServer {
  let lists: readonly string[] = [];
  const repos = Array.from({ length: total }, (_, index) =>
    restRepoJson(index + 1, {
      node_id: `R_${String(index + 1)}`,
      full_name: `${login}/repo-${String(index + 1)}`,
      owner: { login, id: 7, type },
      html_url: `https://github.com/${login}/repo-${String(index + 1)}`,
      fork: flags.forks?.includes(index + 1) ?? false,
      archived: flags.archived?.includes(index + 1) ?? false,
    }),
  );
  const list = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    lists = [...lists, `${url.pathname}${url.search}`];
    const page = Number(url.searchParams.get('page') ?? '1');
    return HttpResponse.json(repos.slice((page - 1) * 100, page * 100), {
      headers: linkHeaders(url, page, Math.max(1, Math.ceil(total / 100))),
    });
  };
  server.use(
    http.get(`${TEST_API}/users/${login}`, () => HttpResponse.json({ login, id: 7, type })),
    http.get(`${TEST_API}/orgs/${login}/repos`, list),
    http.get(`${TEST_API}/users/${login}/repos`, list),
  );
  return { lists: () => lists };
}

export interface ImportHarness {
  readonly deps: () => TestStoreDeps;
  readonly waits: () => readonly number[];
  readonly requests: () => readonly StarRequest[];
  readonly clearLog: () => void;
  /** A bucket on the fake storage.local whose waits move the store clock. */
  readonly throttle: () => WriteThrottle;
  /**
   * 204 for every star and unstar, or the answer of `answers['PUT owner/name']`: a status, or a
   * status with headers and a message.
   */
  readonly starEndpoint: (answers?: Readonly<Record<string, StarAnswer>>) => void;
  /** Plans `choices` against the listing of `ids` and confirms it. */
  readonly confirm: (
    choices: readonly ImportChoice[],
    options?: { readonly listed?: readonly number[]; readonly canWriteStars?: boolean },
  ) => Promise<ImportBatch>;
}

export type StarAnswer =
  | number
  | {
      readonly status: number;
      readonly message?: string;
      readonly headers?: Readonly<Record<string, string>>;
    };

function answerOf(answer: StarAnswer | undefined): Response {
  if (answer === undefined) {
    return new HttpResponse(null, { status: 204 });
  }
  const spec = typeof answer === 'number' ? { status: answer } : answer;
  return HttpResponse.json(
    { message: spec.message ?? 'Error' },
    { status: spec.status, headers: { ...spec.headers } },
  );
}

export function planOrThrow(
  choices: readonly ImportChoice[],
  listed: ReadonlyMap<number, GitHubRepoFields>,
  canWriteStars = true,
): ImportPlan {
  const plan = planImport({
    ownerLogin: 'example-org',
    choices,
    listed,
    inLibrary: new Set(),
    folders: [],
    canWriteStars,
  });
  if (!plan.success) {
    throw new Error(`Expected a plan, got ${plan.error.code}.`);
  }
  return plan.data;
}

export function setupImportHarness(testDb: () => RepoOrganizerDb): ImportHarness {
  let deps: TestStoreDeps | null = null;
  let waits: readonly number[] = [];
  let requests: readonly StarRequest[] = [];
  const current = (): TestStoreDeps => {
    if (deps === null) {
      throw new Error('The import harness gives deps only inside a test.');
    }
    return deps;
  };
  beforeEach(() => {
    deps = testStoreDeps(testDb());
    waits = [];
    requests = [];
  });
  const throttle = () =>
    createWriteThrottle({
      storage: fakeBrowser.storage.local,
      clock: current().clock,
      wait: (ms) => {
        waits = [...waits, ms];
        current().clock.advance(ms);
        return Promise.resolve();
      },
      logger: quiet,
    });
  const starEndpoint = (answers: Readonly<Record<string, StarAnswer>> = {}) => {
    const answer =
      (method: string) =>
      ({ params }: { params: Record<string, unknown> }) => {
        const name = `${String(params.owner)}/${String(params.repo)}`;
        requests = [...requests, { method, name, at: current().clock.now() }];
        return answerOf(answers[`${method} ${name}`]);
      };
    server.use(
      http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
    );
  };
  const confirm: ImportHarness['confirm'] = async (choices, options = {}) => {
    const ids = options.listed ?? choices.map((choice) => choice.id);
    const plan = planOrThrow(choices, listedOf(...ids), options.canWriteStars ?? true);
    const created = await createImportBatchStore(testDb(), current()).create(plan);
    if (!created.success) {
      throw new Error(`Expected a batch, got ${created.error.messageKey}.`);
    }
    return created.data;
  };
  return {
    deps: current,
    waits: () => waits,
    requests: () => requests,
    clearLog: () => {
      waits = [];
      requests = [];
    },
    throttle,
    starEndpoint,
    confirm,
  };
}
