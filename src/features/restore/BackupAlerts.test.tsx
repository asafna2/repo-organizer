import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { playBackground, syncStatus } from '../../../tests/support/background';
import { connectGistToken, gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { AUTH_PROFILE_KEY, type AuthProfile } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { formatDayMonthTime } from '@/shared/time/day-month';
import { useGistStatus } from '@/features/gist-ui/use-gist-status';
import { BackupAlerts, type BackupAlertsProps } from './BackupAlerts';

// D62, R14 (Alerts.dc.html): the alerts above the library when the backup is at risk, each with
// the one action that helps, and R9: a profile from before the expiry was read learns it once.
// Review F3: a refusal of a token replaced since shows nothing.

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const SYNCED_AT = '2026-12-23T13:10:00.000Z';
const DAY = 86_400_000;

const PROFILE: AuthProfile = {
  login: 'example-user',
  verifiedAt: '2026-11-03T09:30:00.000Z',
  canReadPrivate: true,
  canWriteStars: false,
  canGists: true,
  canLists: false,
  expiresAt: null,
};

/** The corpus sync's state, with GitHub's 401 at `refusedAt` when given. */
function sync(refusedAt: string | null = null): SyncStatusState {
  const lastError =
    refusedAt === null ? null : { code: 'auth', message: 'Bad credentials', at: refusedAt };
  return {
    progress: null,
    status: syncStatus({ starred: { lastError } }),
    error: null,
    authFailed: refusedAt !== null,
    start: vi.fn(),
    cancel: vi.fn(),
  };
}

async function setUp(profile: Partial<AuthProfile>, gist: GistStatusView): Promise<void> {
  await connectGistToken();
  await createTokenStore().saveProfile({ ...PROFILE, ...profile });
  playBackground(({ type }) => (type === 'gist/status' ? { status: gist } : { accepted: true }));
}

/** The library's banners pass their Gist state to the alerts (DashboardScreen.tsx). */
function Alerts(props: Omit<BackupAlertsProps, 'gist'>) {
  return <BackupAlerts {...props} gist={useGistStatus()} />;
}

function show(locale: 'he' | 'en', refusedAt: string | null = null) {
  const onNavigate = vi.fn();
  renderIn(locale, <Alerts sync={sync(refusedAt)} now={NOW} onNavigate={onNavigate} />);
  return onNavigate;
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('BackupAlerts', () => {
  it('reminds a few days before the token expires, and leads to renewing it', async () => {
    await setUp({ expiresAt: new Date(NOW + 5 * DAY).toISOString() }, gistOn());
    const onNavigate = show('he');

    const alert = await screen.findByRole('status');
    expect(plain(alert.textContent)).toContain('הטוקן יפוג בעוד 5 ימים');
    expect(alert.textContent).toContain(he['restore.alert.expiringBody']);
    fireEvent.click(screen.getByRole('button', { name: he['restore.alert.renew'] }));
    expect(onNavigate).toHaveBeenCalledWith('/onboarding/renew');
  });

  it.each([
    [1, 'הטוקן יפוג מחר'],
    [2, 'הטוקן יפוג בעוד יומיים'],
  ])('says it in Hebrew for %s days', async (days, title) => {
    await setUp({ expiresAt: new Date(NOW + days * DAY).toISOString() }, gistOn());
    show('he');

    expect((await screen.findByRole('status')).textContent).toContain(title);
  });

  it('says the backup stopped since its last save when GitHub refuses the token', async () => {
    await setUp({}, gistOn({ lastSyncedAt: SYNCED_AT }));
    const onNavigate = show('he', SYNCED_AT);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(he['restore.alert.stopped']);
    const time = formatDayMonthTime(SYNCED_AT, 'he');
    expect(plain(alert.textContent)).toContain(`מה ששיניתם מאז ${time} שמור רק במחשב הזה.`);
    expect(screen.queryByText(he['auth.invalid.title'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: he['restore.alert.renew'] }));
    expect(onNavigate).toHaveBeenCalledWith('/onboarding/renew');
  });

  it('says the new changes stay here when the backup never saved', async () => {
    await setUp({}, gistOn({ lastSyncedAt: null }));
    show('en', SYNCED_AT);

    expect((await screen.findByRole('alert')).textContent).toContain(
      en['restore.alert.stoppedBody'],
    );
  });

  it("shows today's token banner while the backup is off, leading to renewing the token", async () => {
    await setUp({}, gistStatus());
    const onNavigate = show('he', SYNCED_AT);

    expect((await screen.findByRole('alert')).textContent).toContain(he['auth.invalid.title']);
    fireEvent.click(screen.getByRole('button', { name: he['auth.invalid.action'] }));
    expect(onNavigate).toHaveBeenCalledWith('/onboarding/renew');
  });

  it('says the backup is off after a failure, and leads to the settings', async () => {
    const failed = {
      code: 'permission',
      messageKey: 'errors.gist.permission',
      at: SYNCED_AT,
    } as const;
    await setUp({}, gistStatus({ lastError: failed }));
    const onNavigate = show('en');

    const alert = await screen.findByRole('status');
    expect(alert.textContent).toContain(en['restore.alert.off']);
    expect(alert.textContent).toContain(en['restore.alert.offBody']);
    fireEvent.click(screen.getByRole('button', { name: en['restore.alert.turnOn'] }));
    expect(onNavigate).toHaveBeenCalledWith('/settings');
  });

  it('shows nothing for the refusals of a token renewed since (review F3)', async () => {
    const before = '2026-12-24T08:00:00.000Z';
    const old = { code: 'token', messageKey: 'errors.gist.tokenRefused', at: before } as const;
    await setUp(
      { verifiedAt: '2026-12-24T09:00:00.000Z' },
      gistOn({ phase: 'error', lastError: old }),
    );
    show('he', before);

    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows nothing while all is well', async () => {
    await setUp({}, gistOn());
    show('en');

    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks GitHub once for the expiry of a token connected before it was read', async () => {
    const older: AuthProfile = {
      login: PROFILE.login,
      verifiedAt: PROFILE.verifiedAt,
      canReadPrivate: PROFILE.canReadPrivate,
      canWriteStars: PROFILE.canWriteStars,
      canGists: PROFILE.canGists,
      canLists: PROFILE.canLists,
    };
    await connectGistToken();
    await fakeBrowser.storage.local.set({ [AUTH_PROFILE_KEY]: older });
    playBackground(() => ({ accepted: true }));
    const asked = vi.fn();
    server.use(
      http.get(`${TEST_API}/user`, () => {
        asked();
        return HttpResponse.json(
          { login: 'example-user', id: 501 },
          { headers: { 'github-authentication-token-expiration': '2026-12-26 10:00:00 UTC' } },
        );
      }),
    );
    show('he');

    expect((await screen.findByRole('status')).textContent).toContain('הטוקן יפוג בעוד יומיים');
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('does not ask GitHub for a profile that knows its expiry', async () => {
    await setUp({ expiresAt: null }, gistOn());
    const asked = vi.fn();
    server.use(
      http.get(`${TEST_API}/user`, () => {
        asked();
        return HttpResponse.json({ login: 'example-user', id: 501 });
      }),
    );
    show('en');

    await waitFor(() => {
      expect(screen.queryByRole('status')).toBeNull();
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(asked).not.toHaveBeenCalled();
  });
});
