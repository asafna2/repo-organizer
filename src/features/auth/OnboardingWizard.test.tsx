import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { restRepoJson } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground } from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { OnboardingWizard } from './OnboardingWizard';
import { AUTH_PROFILE_KEY, AUTH_TOKEN_KEY } from './token-schema';

function serveAccount(repos: readonly unknown[] = [], status = 200) {
  server.use(
    http.get(`${TEST_API}/user`, () =>
      status === 200
        ? HttpResponse.json({ login: 'example-user', id: 501 })
        : HttpResponse.json({ message: 'Bad credentials' }, { status }),
    ),
    http.get(`${TEST_API}/user/repos`, () => HttpResponse.json(repos)),
  );
}

function currentStep(): HTMLElement | undefined {
  return within(screen.getByRole('list', { name: en['onboarding.steps'] }))
    .getAllByRole('listitem')
    .find((step) => step.getAttribute('aria-current') === 'step');
}

async function checkToken(value: string): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));
  fireEvent.change(screen.getByLabelText(en['token.label']), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: en['token.check'] }));
  await waitFor(() => {
    expect(screen.queryByText(en['token.checking'])).toBeNull();
  });
}

beforeEach(() => {
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('OnboardingWizard', () => {
  it('walks from the welcome step to the token step, marking the current step', () => {
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      en['onboarding.welcome.title'],
    );
    expect(currentStep()?.textContent).toContain(en['onboarding.step.welcome']);
    expect(currentStep()?.getAttribute('data-state')).toBe('active');

    fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      en['onboarding.token.title'],
    );
    expect(currentStep()?.textContent).toContain(en['onboarding.step.token']);
  });

  it('lists the token permissions of the G4 interim default, optional ones marked', () => {
    renderIn('he', <OnboardingWizard onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: he['onboarding.start'] }));

    const table = screen.getByRole('table', { name: he['perm.title'] });
    const text = table.textContent;
    ['Starring', 'Repository access', 'All repositories', 'Metadata', 'Contents', 'Gists'].forEach(
      (name) => {
        expect(text).toContain(name);
      },
    );
    expect(within(table).getAllByText(he['perm.optional'])).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: new RegExp(he['token.steps.createLink']) }),
    ).toBeDefined();
  });

  it('refuses a value that is not a token, without asking GitHub', async () => {
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);

    await checkToken('not a token');

    expect(screen.getByRole('alert').textContent).toBe(en['errors.auth.tokenFormat']);
  });

  it('checks the token and shows what it can read', async () => {
    serveAccount([]);
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);

    await checkToken(TEST_TOKEN);

    const results = screen.getByRole('list', { name: en['token.results'] });
    expect(plain(results.textContent)).toContain('Signed in as example-user');
    expect(results.textContent).toContain(en['token.result.publicOnly']);
    expect(results.textContent).toContain(en['token.result.starWrite']);
  });

  it('says so when private repos come back', async () => {
    serveAccount([restRepoJson(7, { private: true, visibility: 'private' })]);
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);

    await checkToken(TEST_TOKEN);

    expect(screen.getByRole('list', { name: en['token.results'] }).textContent).toContain(
      en['token.result.private'],
    );
  });

  it("shows GitHub's refusal of the token", async () => {
    serveAccount([], 401);
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);

    await checkToken(TEST_TOKEN);

    expect(screen.getByRole('alert').textContent).toBe(en['errors.github.auth']);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: en['onboarding.continue'] }).disabled,
    ).toBe(true);
  });

  it('saves the token hidden with its profile, starts the first sync and opens the library', async () => {
    serveAccount([]);
    const seen = playBackground(defaultAnswers());
    const onDone = vi.fn();
    renderIn('en', <OnboardingWizard onDone={onDone} />);
    await checkToken(TEST_TOKEN);

    fireEvent.click(screen.getByRole('button', { name: en['onboarding.continue'] }));

    expect(
      await screen.findByRole('heading', { level: 1, name: en['onboarding.sync.title'] }),
    ).toBeDefined();
    const stored = await fakeBrowser.storage.local.get([AUTH_TOKEN_KEY, AUTH_PROFILE_KEY]);
    expect(stored[AUTH_TOKEN_KEY]).toBeDefined();
    expect(JSON.stringify(stored)).not.toContain(TEST_TOKEN);
    expect(stored[AUTH_PROFILE_KEY]).toMatchObject({
      login: 'example-user',
      canReadPrivate: false,
    });
    expect(seen).toHaveBeenCalledWith({ type: 'sync/start', payload: { mode: 'full' } });

    fireEvent.click(screen.getByRole('button', { name: en['onboarding.sync.open'] }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
