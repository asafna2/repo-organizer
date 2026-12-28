// Try-out 2026-11-21: after connecting a token the user left the first-sync step, came back to
// `#/onboarding` and saw Welcome again. A connected user resumes at the first sync, or goes to the
// library once it is done; a first-time user still starts at Welcome.
// D62: a computer whose extension data was deleted opens the restore instead, and a new device
// that finds a backup it can take whole is offered it right after connecting. Review F2: a lost
// token on a computer that still holds data only needs renewing, and a connected device without
// data whose backup waits on GitHub opens the restore at its backup step.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  defaultAnswers,
  playBackground,
  syncStatus,
  type Answer,
} from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { probeAnswer } from '../../../tests/support/restore-ui';
import { fixOriginalLook, stubElementWidth } from '../../../tests/support/ui';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { SYNCED_ONCE_KEY } from '@/features/gist-sync/synced-once';
import { tag } from '../../../tests/support/sync-data';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { DashboardApp } from './DashboardApp';
import { storeHebrew } from '../../../tests/support/settings';

const DONE_AT = '2026-11-20T09:00:00.000Z';
const DONE = { lastSuccessAt: DONE_AT };

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

function heading(name: string) {
  return screen.findByRole('heading', { level: 1, name });
}

beforeEach(async () => {
  fakeBrowser.reset();
  await storeHebrew();
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  server.use(
    http.get(`${TEST_API}/rate_limit`, () =>
      HttpResponse.json({ resources: { core: { limit: 5000, remaining: 5000, reset: 1 } } }),
    ),
  );
  window.history.replaceState(null, '', '#/onboarding');
  localStorage.clear();
  await getDb().repos.clear();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  await fixOriginalLook();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '#');
  await getDb().tags.clear();
});

describe('returning to #/onboarding', () => {
  it('keeps Welcome for a first-time user', async () => {
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['onboarding.welcome.title'])).toBeDefined();
  });

  it('resumes a connected user at the first sync while it runs, never at Welcome', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
    expect(screen.queryByText(he['onboarding.welcome.title'])).toBeNull();
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('resumes at the first sync when no sync has finished yet', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus()));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
  });

  it('stays on the first sync while its second source is still read', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true, starred: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('goes to the library when the first sync is done', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['head.all.title'])).toBeDefined();
    expect(screen.queryByText(he['onboarding.welcome.title'])).toBeNull();
  });

  it('goes to the library during a later sync, once both sources were read', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true, starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['head.all.title'])).toBeDefined();
  });

  it('still opens the token step to replace a token, also after the first sync', async () => {
    await connect();
    window.history.replaceState(null, '', '#/onboarding/token');
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.token.title'])).toBeDefined();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(window.location.hash).toBe('#/onboarding/token');
  });

  it('does not move a user who connects during the wizard off their step', async () => {
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);
    await heading(he['onboarding.welcome.title']);

    await connect();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });

    await waitFor(() => {
      expect(window.location.hash).toBe('#/onboarding');
    });
    expect(await heading(he['onboarding.welcome.title'])).toBeDefined();
  });
});

/** A token stored before the extension's IndexedDB was wiped: the key to read it is gone. */
async function loseLocalData(): Promise<void> {
  await connect();
  await getDb().meta.delete('obfuscationKey');
}

describe('a computer whose extension data was deleted (D62)', () => {
  it('opens the restore at its first step instead of Welcome', async () => {
    await loseLocalData();
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['restore.token.title'])).toBeDefined();
    expect(screen.queryByText(he['onboarding.welcome.title'])).toBeNull();
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('leads from the library to the restore', async () => {
    await loseLocalData();
    window.history.replaceState(null, '', '#/');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['restore.token.title'])).toBeDefined();
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('only renews the token on a computer that still holds data', async () => {
    await loseLocalData();
    await getDb().tags.put(tag('t-1', 'React'));
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['restore.renew.title'])).toBeDefined();
    expect(window.location.hash).toBe('#/onboarding/renew');
    expect(screen.queryByText(he['restore.token.title'])).toBeNull();
  });

  it('still opens the full token step on its own route', async () => {
    await loseLocalData();
    window.history.replaceState(null, '', '#/onboarding/token');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['onboarding.token.title'])).toBeDefined();
  });

  it('opens the restore at its backup step where the backup waits on GitHub', async () => {
    await connect();
    await createTokenStore().saveProfile({
      login: 'example-user',
      verifiedAt: DONE_AT,
      canReadPrivate: true,
      canWriteStars: false,
      canGists: true,
      canLists: false,
    });
    await fakeBrowser.storage.local.set({ [SYNCED_ONCE_KEY]: { login: 'example-user' } });
    const base = defaultAnswers(syncStatus({ starred: DONE, owned: DONE }));
    const seen = playBackground((message) =>
      message.type === 'gist/findBackup' ? probeAnswer() : base(message),
    );
    render(<DashboardApp />);

    expect(await heading(he['restore.backup.title'])).toBeDefined();
    expect(window.location.hash).toBe('#/onboarding');
    expect(seen).toHaveBeenCalledWith({ type: 'gist/findBackup', payload: {} });
  });

  it('offers a new device the backup it found once the token is connected', async () => {
    server.use(
      http.get(`${TEST_API}/user`, () => HttpResponse.json({ login: 'example-user', id: 501 })),
      http.get(`${TEST_API}/user/repos`, () => HttpResponse.json([])),
    );
    const base = defaultAnswers();
    const answer: Answer = (message) =>
      message.type === 'gist/findBackup' ? probeAnswer() : base(message);
    playBackground(answer);
    render(<DashboardApp />);
    await heading(he['onboarding.welcome.title']);

    fireEvent.click(screen.getByRole('button', { name: he['onboarding.start'] }));
    fireEvent.change(screen.getByLabelText(he['token.label']), { target: { value: TEST_TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: he['token.check'] }));
    const next = screen.getByRole<HTMLButtonElement>('button', { name: he['onboarding.continue'] });
    await waitFor(() => {
      expect(next.disabled).toBe(false);
    });
    fireEvent.click(next);

    expect(await heading(he['restore.backup.title'])).toBeDefined();
    expect(window.location.hash).toBe('#/onboarding');
  });
});
