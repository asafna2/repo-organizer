// Phase 8 (PRD 3.10, decision of 2026-11-19): the background syncs with the token the extension
// already holds (no separate slot). Without one nothing is requested and the state says why. The
// fix round removed the raw file reader: the client only ever reaches the API base.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { getDb } from '@/shared/db/db';
import { storedGistDeps, storedGistSync } from './gist-clients';
import { loadGistState } from './gist-state-store';

afterEach(async () => {
  // The shared database stays open for other tests of this file; only its rows go.
  await Promise.all([getDb().gistState.clear(), getDb().meta.clear()]);
});

describe('the stored Gist clients', () => {
  it('have no raw reader: the only host is the API base', async () => {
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

    expect(deps === null ? [] : Object.keys(deps)).not.toContain('raw');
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
