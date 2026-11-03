import { HttpResponse, http } from 'msw';
import type { GitHubAccess } from '../../src/features/dashboard-ui/library-services';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { testClient } from './github-client';

// Shared helpers for the tests of runs on GitHub (T6.13, Phase 6 UI review H1, M1, M2): the
// page's wait between two star writes, which a test can hold to see a run halfway, and a starred
// endpoint on the test host that records every write.

export interface StarRunHarness {
  /** The page's GitHub access: the test client and the held wait. */
  readonly github: GitHubAccess;
  /** The star writes so far, as `DELETE owner/name` or `PUT owner/name`. */
  readonly writes: () => readonly string[];
  /** How many waits are held now. */
  readonly heldCount: () => number;
  /** Holds every later wait until release(). */
  readonly hold: () => void;
  readonly release: () => void;
}

export function createStarRunHarness(): StarRunHarness {
  let writes: readonly string[] = [];
  let holding = false;
  let held: readonly (() => void)[] = [];
  const wait = (): Promise<void> =>
    holding
      ? new Promise((resolve) => {
          held = [...held, resolve];
        })
      : Promise.resolve();
  const answer = (method: string) => (info: { readonly params: Record<string, unknown> }) => {
    writes = [...writes, `${method} ${String(info.params.owner)}/${String(info.params.repo)}`];
    return new HttpResponse(null, { status: 204 });
  };
  server.use(
    http.delete(`${TEST_API}/user/starred/:owner/:repo`, answer('DELETE')),
    http.put(`${TEST_API}/user/starred/:owner/:repo`, answer('PUT')),
  );
  return {
    github: {
      rest: () => Promise.resolve(testClient()),
      graphql: () => Promise.resolve(null),
      wait,
    },
    writes: () => writes,
    heldCount: () => held.length,
    hold: () => {
      holding = true;
    },
    release: () => {
      holding = false;
      held.forEach((resolve) => {
        resolve();
      });
      held = [];
    },
  };
}
