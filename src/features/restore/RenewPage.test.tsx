import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { playBackground, type Answer } from '../../../tests/support/background';
import { gistOn, gistStatus, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { renderIn } from '../../../tests/support/ui';
import { AUTH_PROFILE_KEY } from '@/features/auth/token-schema';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { RenewPage } from './RenewPage';

// D62, R13: renewing the token from the library's alerts. The same card as the restore's first
// step; saving starts an incremental sync and, while the backup is on, a Gist sync, so the backup
// goes on with the new token.

function serveAccount(): void {
  server.use(
    http.get(`${TEST_API}/user`, () =>
      HttpResponse.json(
        { login: 'example-user', id: 501 },
        { headers: { 'github-authentication-token-expiration': '2027-03-24 12:00:00 UTC' } },
      ),
    ),
    http.get(`${TEST_API}/user/repos`, () => HttpResponse.json([])),
  );
}

function background(gist: GistStatusView, outcome: unknown = SYNCED_OUTCOME) {
  const answer: Answer = ({ type }) => {
    if (type === 'gist/status') {
      return { status: gist };
    }
    return type === 'gist/syncNow' ? { outcome, status: gist } : { accepted: true };
  };
  return playBackground(answer);
}

function types(seen: ReturnType<typeof playBackground>): readonly unknown[] {
  return seen.mock.calls.map(([message]) => message);
}

async function save(locale: 'he' | 'en' = 'he') {
  const c = locale === 'he' ? he : en;
  const onDone = vi.fn();
  renderIn(locale, <RenewPage onDone={onDone} />);
  const button = screen.getByRole<HTMLButtonElement>('button', { name: c['restore.renew.save'] });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(c['token.label']), { target: { value: TEST_TOKEN } });
  fireEvent.click(screen.getByRole('button', { name: c['token.check'] }));
  await waitFor(() => {
    expect(button.disabled).toBe(false);
  });
  fireEvent.click(button);
  return onDone;
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('RenewPage', () => {
  it('takes the focus on its heading and shows the steps of renewing, without the data loss', () => {
    renderIn('he', <RenewPage onDone={vi.fn()} />);

    const title = screen.getByRole('heading', { level: 1, name: he['restore.renew.title'] });
    expect(document.activeElement).toBe(title);
    expect(screen.getByText(he['restore.renew.intro'])).toBeDefined();
    expect(
      within(screen.getByRole('list', { name: he['token.steps.label'] })).getAllByRole('listitem'),
    ).toHaveLength(4);
    expect(screen.getByText(he['restore.card.warning'])).toBeDefined();
    expect(screen.queryByText(he['restore.lost.kicker'])).toBeNull();
    expect(screen.queryByText(he['restore.card.title'])).toBeNull();
  });

  it('saves the token, syncs anew and lets the backup go on while it is on', async () => {
    serveAccount();
    const seen = background(gistOn());
    const onDone = await save();

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    expect(types(seen)).toEqual([
      { type: 'sync/start', payload: { mode: 'incremental' } },
      { type: 'gist/status', payload: {} },
      { type: 'gist/syncNow', payload: {} },
    ]);
    const stored = await fakeBrowser.storage.local.get(AUTH_PROFILE_KEY);
    expect(stored[AUTH_PROFILE_KEY]).toMatchObject({
      login: 'example-user',
      expiresAt: '2027-03-24T12:00:00.000Z',
    });
  });

  // Review round 2 L4: a run with the old token may still hold the lock; the background answers
  // busy and runs the resume once that run is over, so the page asks once and goes on.
  it('goes on at once when a Gist run is under way, asking only once', async () => {
    serveAccount();
    const seen = background(gistOn(), { status: 'busy' });
    const onDone = await save('en');

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    const asked = types(seen).filter(
      (message) => (message as { type: string }).type === 'gist/syncNow',
    );
    expect(asked).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('starts no Gist sync while the backup is off', async () => {
    serveAccount();
    const seen = background(gistStatus());
    const onDone = await save('en');

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    expect(types(seen).map((message) => (message as { type: string }).type)).toEqual([
      'sync/start',
      'gist/status',
    ]);
  });

  it('reports a token that could not be saved and stays', async () => {
    serveAccount();
    background(gistOn());
    renderIn('en', <RenewPage onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(en['token.label']), { target: { value: TEST_TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: en['token.check'] }));
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: en['restore.renew.save'],
    });
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('quota'));

    fireEvent.click(button);

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.auth.storage']);
  });
});
