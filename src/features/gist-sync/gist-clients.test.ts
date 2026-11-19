// Phase 8 (PRD 3.10, decision of 2026-11-19): the background syncs with the token the extension
// already holds (no separate slot). Without one nothing is requested and the state says why; the
// raw reader reaches gist.githubusercontent.com only, and a mock API's origin in test builds.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { RAW_GIST_ORIGIN } from '@/features/github-api/gist-api';
import { DEFAULT_API_BASE } from '@/features/github-api/http-client';
import { getDb } from '@/shared/db/db';
import { rawOrigins, storedGistDeps, storedGistSync } from './gist-clients';
import { loadGistState } from './gist-state-store';

afterEach(async () => {
  // The shared database stays open for other tests of this file; only its rows go.
  await Promise.all([getDb().gistState.clear(), getDb().meta.clear()]);
});

describe('the stored Gist clients', () => {
  it('read raw files on the gist host only, and on a mock API origin in test builds', () => {
    expect(rawOrigins(DEFAULT_API_BASE)).toEqual([RAW_GIST_ORIGIN]);
    expect(rawOrigins('http://localhost:4010')).toEqual([RAW_GIST_ORIGIN, 'http://localhost:4010']);
  });

  it('request nothing without a stored token, and keep the reason in the state', async () => {
    const run = vi.fn();

    const outcome = await storedGistSync(run);

    expect(run).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ status: 'failed', disabled: false });
    expect((await loadGistState(getDb())).lastError?.messageKey).toBe('errors.sync.noToken');
  });

  it('build the sync on the stored token', async () => {
    const token = parseToken('fake_token_for_tests_0001');
    if (!token.success) {
      throw new Error('The test token must parse.');
    }
    await createTokenStore().saveToken(token.data);
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'Repo Organizer for GitHub',
      version: '0.1.0',
    });

    const deps = await storedGistDeps();

    expect(deps?.db).toBe(getDb());
    expect(deps?.appVersion).toMatch(/^\d/u);
  });
});
