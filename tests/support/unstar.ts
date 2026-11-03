import { HttpResponse, http } from 'msw';
import { beforeEach, expect } from 'vitest';
import type { BulkPlan } from '../../src/features/bulk/bulk-types';
import {
  runUnstar,
  type UnstarDeps,
  type UnstarReport,
} from '../../src/features/bulk/unstar-runner';
import { createRepoTagStore } from '../../src/features/tags/repo-tag-store';
import { createTagStore } from '../../src/features/tags/tag-store';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { sampleRepo } from '../fixtures/repos';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { planFor } from './bulk';
import { testClient } from './github-client';
import { testStoreDeps, type TestStoreDeps } from './user-data';

// The harness of the unstar runner tests (T6.07, T6.13): starred repositories 1 and 4, 2 also
// owned, 3 neither (so no plan unstars it), a tag on 1; a timer that advances the store clock;
// and the starred endpoint on the test host, which logs every DELETE and PUT.

export const STARRED_AT = '2026-09-01T10:00:00.000Z';

export interface StarRequest {
  readonly method: string;
  readonly name: string;
  readonly at: number;
}

export interface UnstarHarness {
  readonly deps: () => TestStoreDeps;
  /** The waits the runner asked for, in order. */
  readonly waits: () => readonly number[];
  /** The DELETE and PUT requests GitHub saw, in order, with the store clock's time. */
  readonly requests: () => readonly StarRequest[];
  readonly clearLog: () => void;
  readonly runnerDeps: (overrides?: Partial<UnstarDeps>) => UnstarDeps;
  /** 204 for every repository, or the status of `failures['DELETE owner/name']` and the like. */
  readonly starredEndpoint: (failures?: Readonly<Record<string, number>>, body?: string) => void;
  readonly unstarPlan: (keepSaved: boolean) => Promise<BulkPlan>;
  readonly run: (keepSaved: boolean, overrides?: Partial<UnstarDeps>) => Promise<UnstarReport>;
}

async function seed(db: RepoOrganizerDb, deps: TestStoreDeps): Promise<void> {
  const repo = (id: number, extra: Parameters<typeof sampleRepo>[0] = {}) =>
    sampleRepo({
      id,
      nodeId: `R_${String(id)}`,
      fullName: `example-org/repo-${String(id)}`,
      starredAt: STARRED_AT,
      ...extra,
    });
  await db.repos.bulkPut([
    repo(1),
    repo(2, { sources: { starred: true, owned: true } }),
    repo(3, { sources: { starred: false, owned: false }, starredAt: null }),
    repo(4),
  ]);
  const tag = await createTagStore(db, deps).create('keep me');
  await createRepoTagStore(db, deps).add(1, tag.success ? tag.data.id : '');
}

export function setupUnstarHarness(testDb: () => RepoOrganizerDb): UnstarHarness {
  let deps: TestStoreDeps | null = null;
  let waits: readonly number[] = [];
  let requests: readonly StarRequest[] = [];
  const current = (): TestStoreDeps => {
    if (deps === null) {
      throw new Error('The unstar harness gives deps only inside a test.');
    }
    return deps;
  };
  beforeEach(async () => {
    deps = testStoreDeps(testDb());
    waits = [];
    requests = [];
    await seed(testDb(), deps);
  });
  const runnerDeps = (overrides: Partial<UnstarDeps> = {}): UnstarDeps => ({
    ...current(),
    client: () => Promise.resolve(testClient()),
    canWriteStars: true,
    wait: (ms) => {
      waits = [...waits, ms];
      current().clock.advance(ms);
      return Promise.resolve();
    },
    ...overrides,
  });
  const starredEndpoint = (failures: Readonly<Record<string, number>> = {}, body = 'Error') => {
    const answer =
      (method: string) =>
      async ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
        const name = `${String(params.owner)}/${String(params.repo)}`;
        requests = [...requests, { method, name, at: current().clock.now() }];
        expect(await request.text()).toBe('');
        const status = failures[`${method} ${name}`];
        return status === undefined
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json({ message: body }, { status });
      };
    server.use(
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
      http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
    );
  };
  const unstarPlan = (keepSaved: boolean) =>
    planFor(testDb(), { kind: 'unstar', keepSaved }, [1, 2, 3, 4]);
  return {
    deps: current,
    waits: () => waits,
    requests: () => requests,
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
  };
}
