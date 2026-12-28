import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { defaultAnswers, playBackground } from '../../../tests/support/background';
import { storeHebrew } from '../../../tests/support/settings';
import { he } from '@/shared/i18n/he';
import { OptionsApp } from './OptionsApp';
import { createSettingsStore } from './settings-store';

beforeEach(storeHebrew);

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-look');
  localStorage.clear();
});

describe('OptionsApp (T2.19)', () => {
  it('shows the settings and applies a theme saved on another page at once', async () => {
    playBackground(defaultAnswers());
    render(<OptionsApp />);
    expect(
      await screen.findByRole('heading', { level: 1, name: he['settings.title'] }),
    ).toBeDefined();

    await act(async () => {
      await createSettingsStore().save({ theme: 'dark' });
    });

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
  });

  it('applies and saves a theme chosen on the options page', async () => {
    playBackground(defaultAnswers());
    render(<OptionsApp />);

    fireEvent.click(await screen.findByRole('radio', { name: he['theme.light'] }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    await waitFor(async () => {
      expect((await createSettingsStore().load()).theme).toBe('light');
    });
    expect(
      screen.getByRole('link', { name: he['settings.openDashboard'] }).getAttribute('href'),
    ).toMatch(/dashboard\.html#\/$/);
  });

  // D64: the options page follows the look chosen on another page, as it follows the theme.
  it('follows a look switched on another page', async () => {
    playBackground(defaultAnswers());
    render(<OptionsApp />);
    await screen.findByRole('heading', { level: 1, name: he['settings.title'] });
    expect(document.documentElement.getAttribute('data-look')).toBe('new');

    await act(async () => {
      await createSettingsStore().save({ look: 'original' });
    });

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('original');
    });
  });

  // Review L: a switch on the options page is said, and the focus follows it, as on the dashboard.
  it('says which look is on after a switch on the options page, the focus on the switch', async () => {
    playBackground(defaultAnswers());
    render(<OptionsApp />);
    await screen.findByRole('heading', { level: 1, name: he['settings.title'] });

    fireEvent.click(screen.getByRole('button', { name: he['look.switch.toOriginal'] }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('original');
    });
    const said = screen.getAllByRole('status').map((region) => region.textContent);
    expect(said).toContain(he['look.switched.original']);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: he['look.switch.toNew'] }),
    );
  });

  // Review M7: a save that fails is said, not silently undone.
  it('says so when a setting could not be saved', async () => {
    playBackground(defaultAnswers());
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('The disk is full.'));
    render(<OptionsApp />);

    fireEvent.click(await screen.findByRole('radio', { name: he['theme.dark'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(he['errors.settings.storage']);
  });
});
