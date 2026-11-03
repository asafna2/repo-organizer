import { HttpResponse, http } from 'msw';
import { beforeEach, expect } from 'vitest';
import type { BulkPlan } from '../../src/features/bulk/bulk-types';
import {
  runUnstar,
  type UnstarDeps,
  type UnstarReport,
} from '../../src/features/bulk/unstar-runner';
import { createSyncLock, type SyncLock } from '../../src/features/corpus/sync-lock';
import { createRepoTagStore } from '../../src/features/tags/repo-tag-store';
import { createTagStore } from '../../src/features/tags/tag-store';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { sampleRepo } from '../fixtures/repos';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { itemsOf, planFor } from './bulk';
import { testClient } from './github-client';
import { testStoreDeps, type TestStoreDeps } from './user-data';

// The harness of the unstar runner tests (T6.07, T6.13): starred repositories 1 and 4, 2 also
// owned, 3 neither (so no plan unstars it), a tag on 1; a timer that advances the store clock;
// a lock of its own per test; and the starred endpoint on the test host, which logs every
// DELETE, PUT and GET (the check of whether a repository is starred).

export const STARRED_AT = '2026-09-01T10:00:00.000Z';

/** A status, or `network` for a request that never gets an answer. */
export type StarAnswer = number | 'network';

export interface StarRequest {
  readonly method: string;
  readonly name: string;
  readonly at: number;
}

export interface UnstarHarness {
  readonly deps: () => TestStoreDeps;
  /** The waits the runner asked for, in order. */
  readonly waits: () => readonly number[];
  /** The DELETE, PUT and GET requests GitHub saw, in order, with the store clock's time. */
  readonly requests: () => readonly StarRequest[];
  /** The DELETE and PUT requests only, as `METHOD owner/name`. */
  readonly writes: () => readonly string[];
  readonly clearLog: () => void;
  readonly runnerDeps: (overrides?: Partial<UnstarDeps>) => UnstarDeps;
  /**
   * 204 for every write and every check (still starred), or the answer of
   * `answers['DELETE owner/name']`, `answers['GET owner/name']` and the like; `GET /rate_limit`
   * (the check that GitHub can be reached at all) answers a budget unless `answers['GET
   * /rate_limit']` says otherwise.
   */
  readonly starredEndpoint: (answers?: Readonly<Record<string, StarAnswer>>, body?: string) => void;
  readonly unstarPlan: (keepSaved: boolean) => Promise<BulkPlan>;
  readonly run: (keepSaved: boolean, overrides?: Partial<UnstarDeps>) => Promise<UnstarReport>;
  /** The repositories an unstar entry would star again, in order. */
  readonly restarIds: (entryId: string | null) => Promise<readonly number[]>;
}

export function starredRepo(id: number, extra: Parameters<typeof sampleRepo>[0] = {}) {
  return sampleRepo({
    id,
    nodeId: `R_${String(id)}`,
    fullName: `example-org/repo-${String(id)}`,
    starredAt: STARRED_AT,
    ...extra,
  });
}

async function seed(db: RepoOrganizerDb, deps: TestStoreDeps): Promise<void> {
  await db.repos.bulkPut([
    starredRepo(1),
    starredRepo(2, { sources: { starred: true, owned: true } }),
    starredRepo(3, { sources: { starred: false, owned: false }, starredAt: null }),
    starredRepo(4),
  ]);
  const tag = await createTagStore(db, deps).create('keep me');
  await createRepoTagStore(db, deps).add(1, tag.success ? tag.data.id : '');
}

interface HarnessState {
  readonly deps: TestStoreDeps;
  readonly lock: SyncLock;
}

export function setupUnstarHarness(testDb: () => RepoOrganizerDb): UnstarHarness {
  let state: HarnessState | null = null;
  let waits: readonly number[] = [];
  let requests: readonly StarRequest[] = [];
  const current = (): HarnessState => {
    if (state === null) {
      throw new Error('The unstar harness gives deps only inside a test.');
    }
    return state;
  };
  beforeEach(async () => {
    state = {
      deps: testStoreDeps(testDb()),
      lock: createSyncLock({ name: `bulk-stars-test-${crypto.randomUUID()}` }),
    };
    waits = [];
    requests = [];
    await seed(testDb(), state.deps);
  });
  const runnerDeps = (overrides: Partial<UnstarDeps> = {}): UnstarDeps => ({
    ...current().deps,
    client: () => Promise.resolve(testClient()),
    canWriteStars: true,
    lock: current().lock,
    wait: (ms) => {
      waits = [...waits, ms];
      current().deps.clock.advance(ms);
      return Promise.resolve();
    },
    ...overrides,
  });
  const starredEndpoint = (answers: Readonly<Record<string, StarAnswer>> = {}, body = 'Error') => {
    const answer =
      (method: string) =>
      async ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
        const name = `${String(params.owner)}/${String(params.repo)}`;
        requests = [...requests, { method, name, at: current().deps.clock.now() }];
        expect(await request.text()).toBe('');
        const status = answers[`${method} ${name}`];
        if (status === 'network') {
          return HttpResponse.error();
        }
        return status === undefined
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json({ message: body }, { status });
      };
    const budget = answers['GET /rate_limit'];
    server.use(
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
      http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
      http.get(`${TEST_API}/user/starred/:owner/:repo`, answer('GET')),
      http.get(`${TEST_API}/rate_limit`, () =>
        budget === 'network'
          ? HttpResponse.error()
          : HttpResponse.json({
              resources: { core: { limit: 5000, remaining: 4990, reset: 1_900_000_000 } },
            }),
      ),
    );
  };
  const unstarPlan = (keepSaved: boolean) =>
    planFor(testDb(), { kind: 'unstar', keepSaved }, [1, 2, 3, 4]);
  return {
    deps: () => current().deps,
    waits: () => waits,
    requests: () => requests,
    writes: () =>
      requests
        .filter((request) => request.method !== 'GET')
        .map((request) => `${request.method} ${request.name}`),
    clearLog: () => {
      waits = [];
      requests = [];
    },
    runnerDeps,
    starredEndpoint,
    unstarPlan,
    run: async (keepSaved, overrides = {}) => {
      const plan = await unstarPlan(keepSaved);
      const result = await runUnstar(testDb(), plan, runnerDeps(overrides));
      if (!result.success) {
        throw new Error(`Expected a run, got ${result.error.code}.`);
      }
      return result.data;
    },
    restarIds: async (entryId) => {
      const items = entryId === null ? [] : await itemsOf(testDb(), entryId);
      return items.flatMap((item) => (item.restar === null ? [] : [item.restar.repoId]));
    },
  };
}
