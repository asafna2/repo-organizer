import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { App } from './App';

function rootAttributes() {
  const root = document.documentElement;
  return { lang: root.getAttribute('lang'), dir: root.getAttribute('dir') };
}

describe('dashboard App', () => {
  beforeEach(() => {
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'Repo Organizer for GitHub',
      version: '0.1.0',
    });
  });

  it('starts in Hebrew, right to left, with every text from the catalog', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(he['app.name']);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      he['dashboard.placeholder.title'],
    );
    expect(screen.getByText('גרסה 0.1.0')).toBeDefined();
    expect(rootAttributes()).toEqual({ lang: 'he', dir: 'rtl' });
  });

  it('switches to English and back with the language toggle', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: he['language.toggle.aria'] }));

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      en['dashboard.placeholder.title'],
    );
    expect(screen.getByText('0 repositories')).toBeDefined();
    expect(rootAttributes()).toEqual({ lang: 'en', dir: 'ltr' });

    fireEvent.click(screen.getByRole('button', { name: en['language.toggle.aria'] }));

    expect(rootAttributes()).toEqual({ lang: 'he', dir: 'rtl' });
  });

  it('marks the toggle label with the language it switches to', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: he['language.toggle.aria'] });

    expect(toggle.getAttribute('lang')).toBe('en');
    expect(toggle.textContent).toBe(he['language.toggle.label']);
  });
});
