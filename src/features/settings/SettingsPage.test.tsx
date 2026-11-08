import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { defaultAnswers, playBackground } from '../../../tests/support/background';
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
