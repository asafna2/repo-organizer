import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { playBackground, syncStatus, type Answer } from '../../../tests/support/background';
import { gistOn, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { BACKUP, probeAnswer } from '../../../tests/support/restore-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { AUTH_PROFILE_KEY, AUTH_TOKEN_KEY } from '@/features/auth/token-schema';
import { SYNCED_ONCE_KEY } from '@/features/gist-sync/synced-once';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { TOKEN_SETTINGS_URL } from './restore-parts';
import { RestoreWizard } from './RestoreWizard';

// D62, R3, R4 (Main.dc.html): after the extension's data on this computer was deleted, three
// steps lead back: renew the token, restore the backup, and see what came back.

function serveAccount(): void {
  server.use(
    http.get(`${TEST_API}/user`, () => HttpResponse.json({ login: 'example-user', id: 501 })),
    http.get(`${TEST_API}/user/repos`, () => HttpResponse.json([])),
  );
}

/** A background that knows the restore's messages. */
function background(probe: unknown = probeAnswer()) {
  const answer: Answer = ({ type }) => {
    if (type === 'gist/findBackup') {
      return probe;
    }
    if (type === 'gist/restore') {
      return { outcome: SYNCED_OUTCOME, status: gistOn() };
    }
    return type === 'sync/status' ? syncStatus({ running: true }) : { accepted: true };
  };
  return playBackground(answer);
}

function stepStates(name: string): readonly (string | null)[] {
  return within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((step) => step.getAttribute('aria-current'));
}

async function verifyToken(locale: 'he' | 'en' = 'he'): Promise<void> {
  const c = locale === 'he' ? he : en;
  fireEvent.change(screen.getByLabelText(c['token.label']), { target: { value: TEST_TOKEN } });
  fireEvent.click(screen.getByRole('button', { name: c['token.check'] }));
  await waitFor(() => {
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: c['restore.token.continue'] }).disabled,
    ).toBe(false);
  });
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('RestoreWizard: step 1, the token', () => {
  it('says the data was deleted and that the backup can bring it back, when one was made', async () => {
    // Review F5a: the marker names the account of the profile that stayed in storage.local.
    await fakeBrowser.storage.local.set({
      [SYNCED_ONCE_KEY]: { login: 'example-user' },
      [AUTH_PROFILE_KEY]: { login: 'example-user' },
    });
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: he['restore.token.titleKnown'] }),
    ).toBeDefined();
    expect(screen.getByText(he['restore.lost.kicker']).className).toContain('text-danger');
    expect(screen.getByText(he['restore.token.introKnown'])).toBeDefined();
    expect(stepStates(he['restore.steps'])).toEqual(['step', null, null]);
  });

  it('promises nothing when no backup of this account is known to this computer', async () => {
    await fakeBrowser.storage.local.set({
      [SYNCED_ONCE_KEY]: { login: 'someone-else' },
      [AUTH_PROFILE_KEY]: { login: 'example-user' },
    });
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: he['restore.token.title'] }),
    ).toBeDefined();
    expect(screen.getByText(he['restore.lost.kicker'])).toBeDefined();
    expect(screen.getByText(he['restore.token.intro'])).toBeDefined();
  });

  it("walks through renewing the token on GitHub's token page", async () => {
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);

    const card = await screen.findByRole('heading', { level: 2, name: he['restore.card.title'] });
    expect(card.parentElement?.textContent).toContain(he['restore.card.intro']);
    const steps = within(screen.getByRole('list', { name: he['token.steps.label'] }))
      .getAllByRole('listitem')
      .map((step) => plain(step.textContent));
    expect(steps).toEqual([
      `1${he['restore.card.open']}${he['restore.card.openLink']}${he['common.newTab']}`,
      '2לוחצים על הטוקן ששמו מתחיל ב-Repo Organizer',
      '3לוחצים Regenerate token, בוחרים תוקף, ולוחצים שוב Regenerate token',
      `4${he['restore.card.paste']}`,
    ]);
    expect(document.querySelectorAll('bdi')).toHaveLength(3);
    const open = screen.getByRole('link', { name: new RegExp(he['restore.card.openLink']) });
    expect(open.getAttribute('href')).toBe(TOKEN_SETTINGS_URL);
    expect(open.getAttribute('target')).toBe('_blank');
    expect(open.getAttribute('rel')).toContain('noreferrer');
  });

  it('warns not to share the token and leads to a new token for a token not in the list', async () => {
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);

    expect(await screen.findByText(he['restore.card.warning'])).toBeDefined();
    const create = screen.getByRole('link', { name: he['restore.card.createLink'] });
    expect(create.getAttribute('href')).toBe('#/onboarding/token');
    expect(plain(create.parentElement?.textContent)).toBe(
      'אין ברשימה טוקן כזה? יצירת טוקן חדש, עם ההרשאות שהתוסף צריך.',
    );
  });

  // The E2E steps find the token field by a part of its label, as on the onboarding token step.
  it.each(['en', 'he'] as const)(
    'keeps the token label to the token field alone in %s',
    (locale) => {
      const c = locale === 'en' ? en : he;
      renderIn(locale, <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);

      const named = screen.getAllByLabelText(new RegExp(c['token.label'], 'iu'));
      expect(named.map((element) => element.tagName)).toEqual(['INPUT']);
    },
  );

  it('continues only with a verified token, then saves it and starts the full sync', async () => {
    serveAccount();
    const seen = background(new Promise(() => undefined));
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);
    const next = screen.getByRole<HTMLButtonElement>('button', {
      name: he['restore.token.continue'],
    });
    expect(next.disabled).toBe(true);
    await verifyToken();

    fireEvent.click(next);

    expect(
      await screen.findByRole('heading', { level: 1, name: he['restore.backup.searching'] }),
    ).toBeDefined();
    const stored = await fakeBrowser.storage.local.get([AUTH_TOKEN_KEY, AUTH_PROFILE_KEY]);
    expect(stored[AUTH_PROFILE_KEY]).toMatchObject({ login: 'example-user' });
    expect(JSON.stringify(stored)).not.toContain(TEST_TOKEN);
    expect(seen).toHaveBeenCalledWith({ type: 'sync/start', payload: { mode: 'full' } });
    expect(stepStates(he['restore.steps'])).toEqual([null, 'step', null]);
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    });
  });

  // Review L6: the second click of a double click finds the save under way.
  it('saves once on a double click of the button', async () => {
    serveAccount();
    const seen = background(new Promise(() => undefined));
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);
    await verifyToken();
    const next = screen.getByRole('button', { name: he['restore.token.continue'] });

    fireEvent.click(next);
    fireEvent.click(next);

    await screen.findByRole('heading', { level: 1, name: he['restore.backup.searching'] });
    const starts = seen.mock.calls.filter(([message]) => message.type === 'sync/start');
    expect(starts).toHaveLength(1);
  });

  it('reports a token that could not be saved and stays on the step', async () => {
    serveAccount();
    background();
    renderIn('en', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} />);
    await verifyToken('en');
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('quota'));

    fireEvent.click(screen.getByRole('button', { name: en['restore.token.continue'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.auth.storage']);
    expect(stepStates(en['restore.steps'])).toEqual(['step', null, null]);
  });
});

describe('RestoreWizard: from the backup to the end', () => {
  it('restores the backup, then shows what came back and opens the library', async () => {
    serveAccount();
    background();
    const onDone = vi.fn();
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={onDone} />);
    await verifyToken();
    fireEvent.click(screen.getByRole('button', { name: he['restore.token.continue'] }));
    fireEvent.click(await screen.findByRole('button', { name: he['restore.backup.restore'] }));

    const done = await screen.findByRole('heading', { level: 1, name: he['restore.done.title'] });
    await waitFor(() => {
      expect(document.activeElement).toBe(done);
    });
    expect(stepStates(he['restore.steps'])).toEqual([null, null, 'step']);
    expect(plain(document.body.textContent)).toContain(
      'חזרו מהגיבוי: 24 תגים, 26 הערות, 16 קישורים, 68 ריפוזיטוריז שמורים, תיקייה אחת.',
    );
    fireEvent.click(screen.getByRole('button', { name: he['onboarding.sync.open'] }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('starts at the backup a new device found, with the token step done, and takes the focus', async () => {
    const seen = background();
    renderIn('he', <RestoreWizard onOpenSettings={vi.fn()} onDone={vi.fn()} found={BACKUP} />);

    const title = screen.getByRole('heading', { level: 1, name: he['restore.backup.title'] });
    expect(document.activeElement).toBe(title);
    expect(stepStates(he['restore.steps'])).toEqual([null, 'step', null]);
    await act(async () => {
      await Promise.resolve();
    });
    expect(seen.mock.calls.filter(([message]) => message.type === 'gist/findBackup')).toEqual([]);
  });

  it('opens the library without restoring', () => {
    background();
    const onDone = vi.fn();
    renderIn('en', <RestoreWizard onOpenSettings={vi.fn()} onDone={onDone} found={BACKUP} />);

    fireEvent.click(screen.getByRole('button', { name: en['restore.backup.skip'] }));

    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
