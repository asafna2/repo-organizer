// The Gist sync of the background, with the stored token (PRD 3.10, decision of 2026-11-19: the
// user's existing fine-grained token, which now has "Gists: Read and write"; no separate slot).
// The REST client reads gist answers up to GIST_MAX_BODY_BYTES; the raw reader reaches only
// gist.githubusercontent.com (and, in E2E and development builds, the mock API's origin) and
// never carries the token. Without a stored token nothing is requested, and the state says so.
import { browser } from 'wxt/browser';
import { createTokenStore } from '@/features/auth/token-store';
import {
  GIST_MAX_BODY_BYTES,
  RAW_GIST_ORIGIN,
  createRawReader,
} from '@/features/github-api/gist-api';
import { DEFAULT_API_BASE, createGitHubClient } from '@/features/github-api/http-client';
import { getDb } from '@/shared/db/db';
import { getSyncMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock } from '@/shared/time/clock';
import type { GistSyncDeps } from './gist-run';
import { updateGistState } from './gist-state-store';
import type { GistSyncOutcome } from './gist-sync';

/** The raw origins a client on `baseUrl` may read. */
export function rawOrigins(baseUrl: string): readonly string[] {
  return baseUrl === DEFAULT_API_BASE
    ? [RAW_GIST_ORIGIN]
    : [RAW_GIST_ORIGIN, new URL(baseUrl).origin];
}

/** The sync's dependencies with the stored token, or null when none is stored. */
export async function storedGistDeps(): Promise<GistSyncDeps | null> {
  const token = await createTokenStore().loadToken();
  if (!token.success || token.data === null) {
    return null;
  }
  const client = createGitHubClient({ token: token.data, maxBodyBytes: GIST_MAX_BODY_BYTES });
  return {
    db: getDb(),
    client,
    raw: createRawReader({ origins: rawOrigins(client.baseUrl) }),
    meta: getSyncMeta(),
    clock: systemClock,
    appVersion: browser.runtime.getManifest().version,
  };
}

/** The outcome without a token: nothing requested, the state shows why. */
export async function noTokenOutcome(): Promise<GistSyncOutcome> {
  const error = {
    code: 'no-token',
    messageKey: 'errors.sync.noToken',
    at: new Date(systemClock.now()).toISOString(),
  } as const;
  await updateGistState(getDb(), (state) => ({
    ...state,
    phase: state.enabled ? 'error' : 'off',
    lastError: error,
  }));
  return { status: 'failed', error, disabled: false };
}

/** One sync with the stored token. */
export async function storedGistSync(
  run: (deps: GistSyncDeps) => Promise<GistSyncOutcome>,
): Promise<GistSyncOutcome> {
  const deps = await storedGistDeps();
  return deps === null ? noTokenOutcome() : run(deps);
}
