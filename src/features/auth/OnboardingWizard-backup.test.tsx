import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground, type Answer } from '../../../tests/support/background';
import { gistOn, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { BACKUP, probeAnswer } from '../../../tests/support/restore-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { OnboardingWizard } from './OnboardingWizard';

// D62, R8: a new device looks for a backup right after the token is connected. A backup it can
// take whole (the sync off, nothing of its own on this device) is offered as a restore; anything
// else goes on to the first sync as before. Review F3: a Gist sync that is on runs at once with
// the new token.

function serveAccount(): void {
  server.use(
    http.get(`${TEST_API}/user`, () => HttpResponse.json({ login: 'example-user', id: 501 })),
    http.get(`${TEST_API}/user/repos`, () => HttpResponse.json([])),
  );
}

/** The default background, with `probe` as the answer of `gist/findBackup`. */
function background(probe: unknown) {
  const base = defaultAnswers();
  const answer: Answer = (message) => (message.type === 'gist/findBackup' ? probe : base(message));
  return playBackground(answer);
}

async function connect(onBackupFound?: (backup: typeof BACKUP) => void): Promise<void> {
  renderIn('en', <OnboardingWizard onDone={vi.fn()} onBackupFound={onBackupFound} />);
  fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));
  fireEvent.change(screen.getByLabelText(en['token.label']), { target: { value: TEST_TOKEN } });
  fireEvent.click(screen.getByRole('button', { name: en['token.check'] }));
  const next = screen.getByRole<HTMLButtonElement>('button', { name: en['onboarding.continue'] });
  await waitFor(() => {
    expect(next.disabled).toBe(false);
  });
  fireEvent.click(next);
}

function types(seen: ReturnType<typeof playBackground>): readonly string[] {
  return seen.mock.calls.map(([message]) => message.type).filter((type) => type !== 'sync/status');
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  serveAccount();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('OnboardingWizard: a backup for a new device', () => {
  it('looks for a backup after starting the first sync, with the button saying so', async () => {
    const seen = background(new Promise(() => undefined));
    await connect(vi.fn());

    const searching = await screen.findByRole<HTMLButtonElement>('button', {
      name: en['restore.offer.searching'],
    });
    expect(searching.disabled).toBe(true);
    expect(types(seen)).toEqual(['sync/start', 'gist/status', 'gist/findBackup']);
  });

  it('offers the backup it can restore whole', async () => {
    background(probeAnswer());
    const onBackupFound = vi.fn();
    await connect(onBackupFound);

    await waitFor(() => {
      expect(onBackupFound).toHaveBeenCalledWith(BACKUP);
    });
    expect(screen.queryByRole('heading', { name: en['onboarding.sync.title'] })).toBeNull();
  });

  it.each([
    ['no backup', probeAnswer({ backup: null })],
    ['a sync that is on', probeAnswer({ syncOn: true })],
    ['data of its own', probeAnswer({ localEmpty: false })],
    ['a failed look', 'errors.gist.permission'],
  ])('goes on to the first sync with %s', async (_case, probe) => {
    background(probe);
    const onBackupFound = vi.fn();
    await connect(onBackupFound);

    expect(
      await screen.findByRole('heading', { level: 1, name: en['onboarding.sync.title'] }),
    ).toBeDefined();
    expect(onBackupFound).not.toHaveBeenCalled();
  });

  it('runs the Gist sync that is on with the new token, and only then', async () => {
    const base = defaultAnswers();
    const on = playBackground((message) => {
      if (message.type === 'gist/status') {
        return { status: gistOn() };
      }
      return message.type === 'gist/syncNow'
        ? { outcome: SYNCED_OUTCOME, status: gistOn() }
        : base(message);
    });
    await connect();

    await waitFor(() => {
      expect(on).toHaveBeenCalledWith({ type: 'gist/syncNow', payload: {} });
    });
  });

  it('asks no Gist sync while it is off', async () => {
    const seen = background(probeAnswer());
    await connect();

    await screen.findByRole('heading', { level: 1, name: en['onboarding.sync.title'] });
    await act(async () => {
      await Promise.resolve();
    });
    expect(types(seen)).toContain('gist/status');
    expect(types(seen)).not.toContain('gist/syncNow');
  });

  it('does not look when nobody takes the offer', async () => {
    const seen = background(probeAnswer());
    await connect();

    expect(
      await screen.findByRole('heading', { level: 1, name: en['onboarding.sync.title'] }),
    ).toBeDefined();
    await act(async () => {
      await Promise.resolve();
    });
    expect(types(seen)).toContain('sync/start');
    expect(types(seen)).not.toContain('gist/findBackup');
  });
});
