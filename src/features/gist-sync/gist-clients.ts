// The Gist sync of the background, with the stored token (PRD 3.10, decision of 2026-11-19: the
// user's existing fine-grained token, which now has "Gists: Read and write"; no separate slot).
// The REST client reads gist answers up to GIST_MAX_BODY_BYTES and only ever reaches the API base:
// the raw file host is never contacted (fix round decision 1). Without a stored token nothing is
// requested, and the state says so. Review round 2 L4: the deps carry when the token was loaded,
// so GitHub's refusal of it dates from then.
import { browser } from 'wxt/browser';
import { createTokenStore } from '@/features/auth/token-store';
import { GIST_MAX_BODY_BYTES } from '@/features/github-api/gist-api';
import { createGitHubClient } from '@/features/github-api/http-client';
import { getDb } from '@/shared/db/db';
import { getSyncMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock } from '@/shared/time/clock';
import type { GistSyncDeps } from './gist-run';
import { updateGistState } from './gist-state-store';
import type { GistSyncOutcome } from './gist-sync';

/** The sync's dependencies with the stored token, or null when none is stored. */
export async function storedGistDeps(): Promise<GistSyncDeps | null> {
  const tokenLoadedAt = systemClock.now();
  const token = await createTokenStore().loadToken();
  if (!token.success || token.data === null) {
    return null;
  }
  return {
    db: getDb(),
    client: createGitHubClient({ token: token.data, maxBodyBytes: GIST_MAX_BODY_BYTES }),
    meta: getSyncMeta(),
    clock: systemClock,
    appVersion: browser.runtime.getManifest().version,
    tokenLoadedAt,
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

/** One sync (or a restore of the backup gist, D62) with the stored token. */
export async function storedGistSync<T>(
  run: (deps: GistSyncDeps) => Promise<T>,
): Promise<T | GistSyncOutcome> {
  const deps = await storedGistDeps();
  return deps === null ? noTokenOutcome() : run(deps);
}
