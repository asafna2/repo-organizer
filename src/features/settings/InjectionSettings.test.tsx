// T7.09: the settings page turns the injection on github.com off everywhere or per surface, saved in
// `inject.v1`, and says how many pages were hidden from their own "Hide" button.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createInjectSettingsStore } from '@/features/inject/inject-settings';
import { I18nProvider } from '@/shared/i18n/use-t';
import { InjectionSettings } from './InjectionSettings';

function renderSettings() {
  const store = createInjectSettingsStore();
  render(
    <I18nProvider locale="en">
      <InjectionSettings store={store} />
    </I18nProvider>,
  );
  return store;
}

describe('InjectionSettings', () => {
  // Security review L-3: the quiet UI is easy to imitate on the page to ask for a token.
  it('says the injected UI never shows the token and never asks for it', async () => {
    renderSettings();

    expect(
      await screen.findByText(/never shows your token there, and never asks for it/u),
    ).toBeTruthy();
  });

  it('turns a surface off and saves it', async () => {
    const store = renderSettings();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Your stars tab' }));

    await screen.findByRole('checkbox', { name: 'Your stars tab', checked: false });
    expect((await store.load()).surfaces['stars-tab']).toBe(false);
    expect((await store.load()).surfaces['repo-page']).toBe(true);
  });

  it('turns the injection off everywhere and disables the surfaces', async () => {
    const store = renderSettings();

    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Show Repo Organizer on github.com' }),
    );

    const surface = await screen.findByRole('checkbox', { name: 'Repository pages' });
    await screen.findByRole('checkbox', {
      name: 'Show Repo Organizer on github.com',
      checked: false,
    });
    expect(surface.closest('fieldset')?.disabled).toBe(true);
    expect((await store.load()).enabled).toBe(false);
  });

  it('counts the pages hidden with their own button', async () => {
    const store = createInjectSettingsStore();
    await store.setPageHidden('stars:example-user', true);
    await store.setPageHidden('repo:example-org/toolkit', true);
    render(
      <I18nProvider locale="en">
        <InjectionSettings store={store} />
      </I18nProvider>,
    );

    expect(await screen.findByText(/^2 pages are hidden\./u)).toBeTruthy();
  });

  it('says when a switch could not be saved', async () => {
    const failing = {
      ...createInjectSettingsStore(),
      save: () => Promise.reject(new Error('quota')),
    };
    render(
      <I18nProvider locale="en">
        <InjectionSettings store={failing} />
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Your repositories tab' }));

    expect((await screen.findByRole('alert')).textContent).toContain('could not be saved');
  });
});
