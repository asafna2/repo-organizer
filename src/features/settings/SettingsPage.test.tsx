import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  defaultAnswers,
  playBackground,
  playGistBackground,
} from '../../../tests/support/background';
import { connectGistToken, gistStatus } from '../../../tests/support/gist-ui';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { plain, renderIn } from '../../../tests/support/ui';
import { parseToken, AUTH_TOKEN_KEY } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { PrivacyStatement } from './PrivacyStatement';
import { DEFAULT_SETTINGS } from './settings-schema';
import { SettingsPage } from './SettingsPage';

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  const store = createTokenStore();
  await store.saveToken(token.data);
  await store.saveProfile({
    login: 'example-user',
    verifiedAt: '2026-11-03T10:00:00Z',
    canReadPrivate: true,
    canWriteStars: false,
    canGists: false,
    canLists: false,
  });
}

describe('PrivacyStatement', () => {
  it.each([
    ['en', en],
    ['he', he],
  ] as const)(
    'says there is no server and no analytics, and that the token is hidden, not secret (%s)',
    (locale, catalog) => {
      renderIn(locale, <PrivacyStatement />);

      expect(screen.getByText(catalog['privacy.noServer'])).toBeDefined();
      expect(screen.getByText(catalog['privacy.tokenBody'])).toBeDefined();
      expect(
        screen.getByRole('link', { name: new RegExp(catalog['privacy.manage']) }),
      ).toBeDefined();
    },
  );

  it('says the token is hidden, not secret, in so many words', () => {
    expect(en['privacy.noServer']).toMatch(/^No server and no analytics\./);
    expect(en['privacy.tokenBody']).toContain('hidden, not secret');
    expect(he['privacy.noServer']).toMatch(/^אין שרת ואין analytics\./);
    expect(he['privacy.tokenBody']).toContain('מוסתר, לא סודי');
  });
});

describe('SettingsPage', () => {
  it('changes the theme, the dashboard view and the language', () => {
    const onChange = vi.fn();
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={onChange} onNavigate={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('radio', { name: en['theme.dark'] }));
    expect(onChange).toHaveBeenLastCalledWith({ theme: 'dark' });

    fireEvent.click(screen.getByRole('button', { name: en['view.compact'] }));
    expect(onChange).toHaveBeenLastCalledWith({ listMode: 'compact' });

    fireEvent.click(screen.getByRole('radio', { name: en['settings.language.en'] }));
    expect(onChange).toHaveBeenLastCalledWith({ locale: 'en' });
  });

  // D64: the look in the appearance section, one press each way; the stored look says which.
  it.each([
    ['new', 'look.switch.toOriginal', 'original'],
    ['original', 'look.switch.toNew', 'new'],
  ] as const)('switches the look from %s in one press (D64)', (look, label, next) => {
    const onChange = vi.fn();
    renderIn(
      'he',
      <SettingsPage
        settings={{ ...DEFAULT_SETTINGS, look }}
        onChange={onChange}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText(he['look.settings.body'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: he[label] }));

    expect(onChange).toHaveBeenLastCalledWith({ look: next });
  });

  // D63: the forks section comes right after the appearance, with one switch whose text says
  // what it does; the switch saves at once, as the other settings do.
  it('puts the forks section right after the appearance (D63)', () => {
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={vi.fn()} />,
    );

    const titles = screen.getAllByRole('heading', { level: 2 }).map((each) => each.textContent);
    expect(titles.slice(0, 2)).toEqual([en['settings.appearance'], en['settings.forks.title']]);
    const section = screen.getByRole('region', { name: en['settings.forks.title'] });
    expect(within(section).getByText(en['settings.forks.intro'])).toBeDefined();
  });

  it.each([
    ['en', en],
    ['he', he],
  ] as const)('turns the original tags on forks off and on (D63, %s)', (locale, catalog) => {
    const onChange = vi.fn();
    const view = renderIn(
      locale,
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={onChange} onNavigate={vi.fn()} />,
    );
    const toggle = screen.getByRole('checkbox', { name: catalog['settings.forks.tags'] });

    expect((toggle as HTMLInputElement).checked).toBe(true);
    expect(toggle.getAttribute('aria-describedby')).not.toBeNull();
    const hint = document.getElementById(toggle.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toBe(catalog['settings.forks.tagsHint']);
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith({ forkTags: false });

    view.rerender(
      <SettingsPage
        settings={{ ...DEFAULT_SETTINGS, forkTags: false }}
        onChange={onChange}
        onNavigate={vi.fn()}
      />,
    );
    const off = screen.getByRole('checkbox', { name: catalog['settings.forks.tags'] });
    expect((off as HTMLInputElement).checked).toBe(false);
    fireEvent.click(off);
    expect(onChange).toHaveBeenLastCalledWith({ forkTags: true });
  });

  it('words the forks section as the design canvas does (D63)', () => {
    expect(he['settings.forks.title']).toBe('Forks');
    expect(he['settings.forks.intro']).toBe('ה-forks שנוצרו מריפוזיטוריז של אחרים.');
    expect(he['settings.forks.tags']).toBe('התגים של המקור מופיעים גם על ה-forks שלי');
    expect(he['settings.forks.tagsHint']).toBe(
      'תג שמוסיפים למקור מופיע גם על ה-fork, במסגרת מקווקווה, וה-fork נמצא בחיפוש ובסינון לפי ' +
        'התג. כשהאפשרות כבויה, כל fork מראה רק את התגים שלו.',
    );
    expect(en['settings.forks.title']).toBe('Forks');
    expect(en['settings.forks.intro']).toBe("The forks you made of other people's repositories.");
    expect(en['settings.forks.tags']).toBe("Show the original's tags on my forks");
    expect(en['settings.forks.tagsHint']).toBe(
      'A tag you add to the original also shows on the fork, with a dashed border, and search ' +
        'and the tag filter find the fork. When this is off, each fork shows only its own tags.',
    );
  });

  // Round 29: the tags' shelf's "Manage the tags" opens the page at its tags: their heading
  // takes the focus and the top of the screen.
  it('opens at the tags when asked, their heading focused at the top', async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderIn(
      'en',
      <SettingsPage
        settings={DEFAULT_SETTINGS}
        onChange={vi.fn()}
        onNavigate={vi.fn()}
        section="tags"
      />,
    );

    const tags = screen.getByRole('heading', { level: 2, name: en['tags.manager.title'] });
    await waitFor(() => {
      expect(document.activeElement).toBe(tags);
    });
    expect(scrolled.mock.contexts).toContain(tags);
    expect(scrolled).toHaveBeenCalledWith({ block: 'start' });
  });

  // Round 29: in a development build StrictMode runs each effect twice; the sync's first step
  // took the focus on its second run, from the tags heading (GistEnableSteps.tsx).
  it('keeps the focus on the tags heading under StrictMode', async () => {
    await connectGistToken();
    playGistBackground(gistStatus(), () => 'errors.messaging.unsupported');
    renderIn(
      'en',
      <StrictMode>
        <SettingsPage
          settings={DEFAULT_SETTINGS}
          onChange={vi.fn()}
          onNavigate={vi.fn()}
          section="tags"
        />
      </StrictMode>,
    );
    const tags = screen.getByRole('heading', { level: 2, name: en['tags.manager.title'] });
    await screen.findByRole('heading', { level: 3, name: en['gistUi.what.title'] });

    await waitFor(() => {
      expect(document.activeElement).toBe(tags);
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(document.activeElement).toBe(tags);
  });

  it('leaves the focus alone without a section', () => {
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={vi.fn()} />,
    );

    const tags = screen.getByRole('heading', { level: 2, name: en['tags.manager.title'] });
    expect(document.activeElement).not.toBe(tags);
  });

  it('offers to connect a token when none is stored', async () => {
    const onNavigate = vi.fn();
    renderIn(
      'he',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={onNavigate} />,
    );

    fireEvent.click(await screen.findByRole('button', { name: he['settings.account.connect'] }));

    expect(screen.getByText(he['settings.account.none'])).toBeDefined();
    expect(onNavigate).toHaveBeenCalledWith('/onboarding');
  });

  it('replaces the token on the token step of the onboarding (review L7)', async () => {
    await connect();
    const onNavigate = vi.fn();
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={onNavigate} />,
    );

    fireEvent.click(await screen.findByRole('button', { name: en['settings.account.replace'] }));

    expect(onNavigate).toHaveBeenCalledWith('/onboarding/token');
  });

  /** The account's status region (the backup panel keeps its own, review M4). */
  function accountStatus(): HTMLElement {
    return within(screen.getByRole('region', { name: en['settings.account'] })).getByRole('status');
  }

  // Review L8 (and M3): a failed removal is said; the removal note is in a status region that is
  // there from the start, and it goes away once a token is connected again.
  it('says so when the token could not be removed, and drops the note after a reconnect', async () => {
    await connect();
    playBackground(defaultAnswers());
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={vi.fn()} />,
    );
    const disconnect = await screen.findByRole('button', {
      name: en['settings.account.disconnect'],
    });
    expect(accountStatus().textContent).toBe('');
    vi.spyOn(fakeBrowser.storage.local, 'remove').mockRejectedValueOnce(new Error('locked'));

    fireEvent.click(disconnect);
    expect(await screen.findByRole('alert')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: en['settings.account.disconnect'] }));
    await waitFor(() => {
      expect(accountStatus().textContent).toBe(en['settings.account.disconnected']);
    });
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => {
      await connect();
    });
    await waitFor(() => {
      expect(accountStatus().textContent).toBe('');
    });
  });

  it('shows the connected account, and forgets the token and stops a running sync', async () => {
    await connect();
    const seen = playBackground(defaultAnswers());
    renderIn(
      'en',
      <SettingsPage settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNavigate={vi.fn()} />,
    );

    expect(plain((await screen.findByText(/^Connected as/)).textContent)).toBe(
      'Connected as example-user',
    );
    expect(screen.getByText(en['settings.account.private'])).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: en['settings.account.disconnect'] }));

    expect(await screen.findByText(en['settings.account.disconnected'])).toBeDefined();
    expect((await fakeBrowser.storage.local.get(AUTH_TOKEN_KEY))[AUTH_TOKEN_KEY]).toBeUndefined();
    await waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'sync/cancel', payload: {} });
    });
  });
});
