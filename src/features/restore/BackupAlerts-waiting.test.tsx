import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { playBackground, syncStatus } from '../../../tests/support/background';
import { connectGistToken, gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { tag } from '../../../tests/support/sync-data';
import { renderIn } from '../../../tests/support/ui';
import type { AuthProfile } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { INITIAL_GIST_STATE, saveGistState } from '@/features/gist-sync/gist-state-store';
import { SYNCED_ONCE_KEY } from '@/features/gist-sync/synced-once';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { useGistStatus } from '@/features/gist-ui/use-gist-status';
import { BackupAlerts, type BackupAlertsProps } from './BackupAlerts';

// D62, review F2: a connected device without a single record whose sync is off, where this
// account's backup was made (the marker names the profile's login), is told the backup waits on
// GitHub, in place of "the backup is off", and is led back to the restore. The alert hides while
// GitHub refuses the token, and goes away once the sync is on. Review round 2 M3: a device whose
// Gist state was wiped and that gained records since is told the same, and led to the settings,
// whose enable takes the gist in with those records after its acknowledgement.

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const FAILED_AT = '2026-12-24T08:00:00.000Z';
/** A refusal of the token in use, saved at PROFILE.verifiedAt. */
const REFUSED_AT = '2026-12-24T09:30:00.000Z';

const PROFILE: AuthProfile = {
  login: 'example-user',
  verifiedAt: '2026-12-24T09:00:00.000Z',
  canReadPrivate: true,
  canWriteStars: false,
  canGists: true,
  canLists: false,
  expiresAt: null,
};

function sync(authFailed = false): SyncStatusState {
  const lastError = authFailed
    ? { code: 'auth', message: 'Bad credentials', at: REFUSED_AT }
    : null;
  return {
    progress: null,
    status: syncStatus({ starred: { lastError } }),
    error: null,
    authFailed,
    start: vi.fn(),
    cancel: vi.fn(),
  };
}

/** The Gist state the background answers; a test may change it. */
let answered: GistStatusView = gistStatus();

async function setUp(markerLogin = 'example-user', gist = gistStatus()): Promise<void> {
  answered = gist;
  await connectGistToken();
  await createTokenStore().saveProfile(PROFILE);
  await fakeBrowser.storage.local.set({ [SYNCED_ONCE_KEY]: { login: markerLogin } });
  playBackground(({ type }) =>
    type === 'gist/status' ? { status: answered } : { accepted: true },
  );
}

/** The library's banners pass their Gist state to the alerts (DashboardScreen.tsx). */
function Alerts(props: Omit<BackupAlertsProps, 'gist'>) {
  return <BackupAlerts {...props} gist={useGistStatus()} />;
}

function show(locale: 'he' | 'en', authFailed = false) {
  const onNavigate = vi.fn();
  renderIn(locale, <Alerts sync={sync(authFailed)} now={NOW} onNavigate={onNavigate} />);
  return onNavigate;
}

async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await getDb().tags.clear();
  await getDb().gistState.clear();
});

describe('BackupAlerts: the backup waits on GitHub', () => {
  it('says so on a device without data, and leads back to the restore', async () => {
    await setUp();
    const onNavigate = show('he');

    const alert = await screen.findByRole('status');
    expect(alert.textContent).toContain(he['restore.alert.waiting']);
    expect(alert.textContent).toContain(he['restore.alert.waitingBody']);
    fireEvent.click(screen.getByRole('button', { name: he['restore.alert.restore'] }));
    expect(onNavigate).toHaveBeenCalledWith('/onboarding');
  });

  it('takes the place of the backup that is off', async () => {
    const failed = { code: 'race', messageKey: 'errors.gist.race', at: FAILED_AT } as const;
    await setUp('example-user', gistStatus({ lastError: failed }));
    show('en');

    const alert = await screen.findByRole('status');
    expect(alert.textContent).toContain(en['restore.alert.waiting']);
    await settle();
    expect(screen.queryByText(en['restore.alert.off'])).toBeNull();
  });

  it("says nothing of another account's backup", async () => {
    await setUp('someone-else');
    show('en');

    await settle();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('hides while GitHub refuses the token', async () => {
    await setUp();
    show('en', true);

    expect((await screen.findByRole('alert')).textContent).toContain(en['auth.invalid.title']);
    await settle();
    expect(screen.queryByText(en['restore.alert.waiting'])).toBeNull();
  });

  it('leads to the settings instead once the device has data', async () => {
    await setUp();
    show('en');
    await screen.findByText(en['restore.alert.waitingBody']);

    await getDb().tags.put(tag('t-1', 'React'));

    expect(await screen.findByText(en['restore.alert.waitingBodyMerge'])).toBeDefined();
    expect(screen.queryByRole('button', { name: en['restore.alert.restore'] })).toBeNull();
  });

  it('goes away once the sync is on', async () => {
    await setUp();
    show('en');
    await screen.findByText(en['restore.alert.waiting']);

    answered = gistOn();
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle' });

    await waitFor(() => {
      expect(screen.queryByText(en['restore.alert.waiting'])).toBeNull();
    });
  });
});

describe('BackupAlerts: the backup waits for a wiped device that gained records', () => {
  it('says so, and leads to the settings to turn the backup on', async () => {
    await setUp();
    await getDb().tags.put(tag('t-1', 'React'));
    const onNavigate = show('he');

    const alert = await screen.findByRole('status');
    expect(alert.textContent).toContain(he['restore.alert.waiting']);
    expect(alert.textContent).toContain(he['restore.alert.waitingBodyMerge']);
    fireEvent.click(screen.getByRole('button', { name: he['restore.alert.turnOn'] }));
    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });

  it('takes the place of the backup that is off', async () => {
    const failed = { code: 'race', messageKey: 'errors.gist.race', at: FAILED_AT } as const;
    await setUp('example-user', gistStatus({ lastError: failed }));
    await getDb().tags.put(tag('t-1', 'React'));
    show('en');

    expect(await screen.findByText(en['restore.alert.waitingBodyMerge'])).toBeDefined();
    await settle();
    expect(screen.queryByText(en['restore.alert.off'])).toBeNull();
  });

  it('says nothing where a sync was recorded, since then the sync was turned off here', async () => {
    await setUp('example-user', gistStatus({ lastSyncedAt: '2026-12-20T10:00:00.000Z' }));
    await getDb().tags.put(tag('t-1', 'React'));
    show('en');

    await settle();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('hides while GitHub refuses the token', async () => {
    await setUp();
    await getDb().tags.put(tag('t-1', 'React'));
    show('en', true);

    expect((await screen.findByRole('alert')).textContent).toContain(en['auth.invalid.title']);
    await settle();
    expect(screen.queryByText(en['restore.alert.waiting'])).toBeNull();
  });
});
