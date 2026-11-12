// T7.09 (R32): the Diagnostics screen lists each missing anchor or color mode the content script
// reported, by surface, with how often and when last, and the list can be cleared.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createInjectDiagnosticsStore } from '@/features/inject/inject-settings';
import { I18nProvider } from '@/shared/i18n/use-t';
import { Diagnostics } from './Diagnostics';

function renderDiagnostics(locale: 'en' | 'he' = 'en') {
  const store = createInjectDiagnosticsStore({
    clock: { now: () => Date.parse('2026-11-03T12:00:00Z') },
  });
  const view = () =>
    render(
      <I18nProvider locale={locale}>
        <Diagnostics store={store} />
      </I18nProvider>,
    );
  return { store, view };
}

describe('Diagnostics', () => {
  it('says there is nothing to report', async () => {
    renderDiagnostics().view();

    expect(await screen.findByText('No problems so far.')).toBeTruthy();
  });

  it('lists a missing anchor by surface, with its count', async () => {
    const { store, view } = renderDiagnostics();
    const report = {
      surface: 'stars-tab',
      reason: 'missing-anchor',
      anchor: 'repo-cards',
    } as const;
    await store.record(report);
    await store.record(report);
    await store.record({ surface: 'any', reason: 'missing-color-mode', anchor: 'html-color-mode' });
    view();

    const list = await screen.findByRole('list', { name: 'Diagnostics' });
    expect(list.textContent).toContain('Stars tab');
    expect(list.textContent).toContain('The list of repositories was not found');
    expect(list.textContent).toContain('Seen 2 times');
    expect(list.textContent).toContain("GitHub's color mode was not found");
  });

  // Code review M1: a refused click is listed with the name of the check that refused it.
  it('lists a refused click with the property that refused it, apart by property', async () => {
    const { store, view } = renderDiagnostics();
    const refused = { surface: 'repo-page', reason: 'hidden-host', anchor: 'host' } as const;
    await store.record({ ...refused, property: 'filter' });
    await store.record({ ...refused, property: 'zoom' });
    view();

    const list = await screen.findByRole('list', { name: 'Diagnostics' });
    const text = list.textContent.replace(/[⁨⁩]/gu, '');
    expect(text).toContain('A click on Repo Organizer was refused');
    expect(text).toContain('Checked property: filter');
    expect(text).toContain('Checked property: zoom');
    expect(await store.list()).toHaveLength(2);
  });

  it('clears the list', async () => {
    const { store, view } = renderDiagnostics();
    await store.record({ surface: 'repo-page', reason: 'missing-anchor', anchor: 'repo-title' });
    view();

    fireEvent.click(await screen.findByRole('button', { name: 'Clear the list' }));

    expect(await screen.findByText('No problems so far.')).toBeTruthy();
    expect(await store.list()).toEqual([]);
  });

  // Code review M4: Clear goes away with the list, so the focus moves to what replaced it.
  it('moves the focus to the empty list message after Clear', async () => {
    const { store, view } = renderDiagnostics();
    await store.record({ surface: 'repo-page', reason: 'missing-anchor', anchor: 'repo-title' });
    view();
    const clear = await screen.findByRole('button', { name: 'Clear the list' });
    clear.focus();

    fireEvent.click(clear);

    // The focus moves after the commit that draws the message, so a busy run can see the text
    // before the focus: wait for the focus too.
    const none = await screen.findByText('No problems so far.');
    await waitFor(() => {
      expect(document.activeElement).toBe(none);
    });
  });

  it('speaks Hebrew', async () => {
    const { store, view } = renderDiagnostics('he');
    await store.record({ surface: 'owner-page', reason: 'missing-anchor', anchor: 'main' });
    view();

    const list = await screen.findByRole('list', { name: 'אבחון' });
    expect(list.textContent).toContain('דף של משתמש או ארגון');
  });
});
