import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { en, type Messages } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { App } from './App';

/** The visible label, then the explanation for screen readers (WCAG 2.5.3, label in name). */
function toggleName(catalog: Messages): string {
  return `${catalog['language.toggle.label']} ${catalog['language.toggle.aria']}`;
}

function rootAttributes() {
  const root = document.documentElement;
  return {
    lang: root.getAttribute('lang'),
    dir: root.getAttribute('dir'),
    theme: root.getAttribute('data-theme'),
  };
}

function cards(): readonly HTMLElement[] {
  return within(screen.getByRole('list', { name: he['demo.title'] })).getAllByRole('listitem', {
    name: /\//,
  });
}

describe('dashboard App', () => {
  beforeEach(() => {
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'Repo Organizer for GitHub',
      version: '0.1.0',
    });
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('starts in Hebrew, right to left, following the system theme', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      he['dashboard.placeholder.title'],
    );
    expect(screen.getByText(he['app.shortName'])).toBeDefined();
    // The version is a string parameter, so it sits in a bidi isolate (U+2068 ... U+2069).
    expect(screen.getByText('גרסה ⁨0.1.0⁩')).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: he['theme.system'] }).checked).toBe(
      true,
    );
    // jsdom has no matchMedia, so the system counts as light.
    expect(rootAttributes()).toEqual({ lang: 'he', dir: 'rtl', theme: 'light' });
  });

  it('switches to English and back with the language toggle', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: toggleName(he) }));

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      en['dashboard.placeholder.title'],
    );
    expect(screen.getByText('3 repositories')).toBeDefined();
    expect(rootAttributes()).toMatchObject({ lang: 'en', dir: 'ltr' });

    fireEvent.click(screen.getByRole('button', { name: toggleName(en) }));

    expect(rootAttributes()).toMatchObject({ lang: 'he', dir: 'rtl' });
  });

  it('marks only the visible toggle label with the language it switches to', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: toggleName(he) });
    const label = within(toggle).getByText(he['language.toggle.label']);

    expect(label.getAttribute('lang')).toBe('en');
    expect(within(toggle).getByText(he['language.toggle.aria']).className).toContain('sr-only');
    expect(toggle.hasAttribute('lang')).toBe(false);
    expect(toggle.hasAttribute('aria-label')).toBe(false);
  });

  it('writes the chosen theme as data-theme on the root', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('radio', { name: he['theme.dark'] }));
    expect(rootAttributes().theme).toBe('dark');

    fireEvent.click(screen.getByRole('radio', { name: he['theme.light'] }));
    expect(rootAttributes().theme).toBe('light');

    fireEvent.click(screen.getByRole('radio', { name: he['theme.system'] }));
    expect(rootAttributes().theme).toBe('light');
  });

  it('shows sample index cards with mono identifiers, stickers and one selected card', () => {
    render(<App />);

    const shown = cards();
    expect(shown).toHaveLength(3);
    expect(shown.map((card) => card.dataset.selected)).toEqual(['true', undefined, undefined]);
    // Selected means the bulk selection (FR-10), which is not the card open in the details pane.
    expect(shown.filter((card) => card.hasAttribute('aria-current'))).toEqual([]);
    expect(within(shown[0] ?? document.body).getByRole('heading').textContent).toBe(
      'example-org/repo-organizer',
    );
    expect(screen.getAllByText(he['demo.tag.toTry'])).toHaveLength(2);
    expect(
      screen.getByText(he['demo.due.today']).closest('[data-due]')?.getAttribute('data-due'),
    ).toBe('today');
  });
});
