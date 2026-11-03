import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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

    expect(screen.getByRole('status').textContent).toBe(en['errors.auth.tokenFormat']);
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

    expect(screen.getByRole('status').textContent).toBe(en['errors.github.auth']);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: en['onboarding.continue'] }).disabled,
    ).toBe(true);
  });

  // Review M3: Start and Continue unmount the focused button; the new step takes the focus.
  it('moves the focus to the heading of each new step, not on the first one', () => {
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));

    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  // Review M3: a region that is there before the check is announced when its text changes.
  it('reports the check in one status region that exists before the check starts', async () => {
    serveAccount([]);
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('');

    fireEvent.change(screen.getByLabelText(en['token.label']), { target: { value: TEST_TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: en['token.check'] }));

    expect(region.textContent).toBe(en['token.checking']);
    await waitFor(() => {
      expect(plain(region.textContent)).toContain('Signed in as example-user');
    });
  });

  // Review M6: a check that finishes after the field changed must not verify the new value.
  it('ignores the result of a check for a value that was edited meanwhile', async () => {
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.get(`${TEST_API}/user`, async () => {
        await answered;
        return HttpResponse.json({ login: 'example-user', id: 501 });
      }),
      http.get(`${TEST_API}/user/repos`, () => HttpResponse.json([])),
    );
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));
    const field = screen.getByLabelText(en['token.label']);
    fireEvent.change(field, { target: { value: TEST_TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: en['token.check'] }));

    fireEvent.change(field, { target: { value: `${TEST_TOKEN}9` } });
    await act(async () => {
      answer();
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });

    expect(screen.queryByRole('list', { name: en['token.results'] })).toBeNull();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: en['onboarding.continue'] }).disabled,
    ).toBe(true);
  });

  // Review L2: React mirrors a controlled value into the value attribute, in plain text.
  it('keeps the pasted token out of the markup of the page', () => {
    renderIn('en', <OnboardingWizard onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en['onboarding.start'] }));

    fireEvent.change(screen.getByLabelText(en['token.label']), { target: { value: TEST_TOKEN } });

    expect(document.body.outerHTML).not.toContain(TEST_TOKEN);
  });

  // Review L3: the reset time in the language of the interface, without seconds.
  it('tells when the request limit resets in the interface language, to the minute', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600;
    server.use(
      http.get(`${TEST_API}/user`, () =>
        HttpResponse.json(
          { message: 'API rate limit exceeded' },
          {
            status: 403,
            headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) },
          },
        ),
      ),
    );
    renderIn('he', <OnboardingWizard onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: he['onboarding.start'] }));
    fireEvent.change(screen.getByLabelText(he['token.label']), { target: { value: TEST_TOKEN } });
    fireEvent.click(screen.getByRole('button', { name: he['token.check'] }));

    const time = new Intl.DateTimeFormat('he', { hour: '2-digit', minute: '2-digit' }).format(
      reset * 1000,
    );
    await waitFor(() => {
      expect(plain(document.body.textContent)).toContain(`אחרי ${time}.`);
    });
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
