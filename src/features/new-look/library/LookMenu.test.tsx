import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { LookMenu, type LookMenuProps } from './LookMenu';

function props(overrides: Partial<LookMenuProps> = {}): LookMenuProps {
  return {
    theme: 'dark',
    locale: 'he',
    look: 'new',
    onThemeChange: vi.fn(),
    onLocaleChange: vi.fn(),
    onLookChange: vi.fn(),
    onSettings: vi.fn(),
    onHistory: vi.fn(),
    ...overrides,
  };
}

function openMenu(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: he['look.menu.label'] }));
  return screen.getByRole('menu', { name: he['look.menu.label'] });
}

describe('LookMenu', () => {
  it('is a menu button, closed until pressed', () => {
    renderIn('he', <LookMenu {...props()} />);
    const button = screen.getByRole('button', { name: he['look.menu.label'] });

    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();

    const menu = openMenu();

    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(menu.id);
  });

  it('offers the theme in the settings order and the language, the current ones checked', () => {
    renderIn('he', <LookMenu {...props()} />);
    openMenu();

    const themes = screen.getByRole('group', { name: he['theme.legend'] });
    const names = Array.from(themes.querySelectorAll('[role="menuitemradio"]')).map(
      (item) => item.textContent,
    );
    // Round 21: light, dark, system, as Settings lists them (THEME_SETTINGS).
    expect(names).toEqual([he['theme.light'], he['theme.dark'], he['theme.system']]);
    expect(
      screen.getByRole('menuitemradio', { name: he['theme.dark'] }).getAttribute('aria-checked'),
    ).toBe('true');
    const english = screen.getByRole('menuitemradio', { name: 'English' });
    expect(english.getAttribute('lang')).toBe('en');
    expect(english.getAttribute('aria-checked')).toBe('false');
  });

  it('puts the focus on the checked choice and moves it with the arrows, Home and End', () => {
    renderIn('he', <LookMenu {...props()} />);
    const menu = openMenu();
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]'));

    expect(document.activeElement).toBe(
      screen.getByRole('menuitemradio', { name: he['theme.dark'] }),
    );
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
  });

  it('moves along a row of choices with Left and Right, as it reads (review S)', () => {
    renderIn('he', <LookMenu {...props()} />);
    openMenu();
    const themes = Array.from(
      screen
        .getByRole('group', { name: he['theme.legend'] })
        .querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );
    expect(document.activeElement).toBe(themes[1]);

    // Right to left: the next choice is on the left; the row wraps at its ends.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(themes[2]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(themes[0]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(themes[2]);
  });

  it('moves along a row with Right to the next choice in English', () => {
    renderIn('en', <LookMenu {...props({ locale: 'en' })} />);
    fireEvent.click(screen.getByRole('button', { name: en['look.menu.label'] }));
    const themes = Array.from(
      screen
        .getByRole('group', { name: en['theme.legend'] })
        .querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(themes[2]);
  });

  it('closes on Escape and gives the focus back to its button', () => {
    renderIn('he', <LookMenu {...props()} />);
    const menu = openMenu();

    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: he['look.menu.label'] }),
    );
  });

  it('closes on Tab and on a press outside', () => {
    renderIn('he', <LookMenu {...props()} />);
    fireEvent.keyDown(openMenu(), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();

    openMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('changes the theme and the language, and leaves for the settings and the history', () => {
    const given = props();
    renderIn('he', <LookMenu {...given} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: he['theme.light'] }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'English' }));
    expect(given.onThemeChange).toHaveBeenCalledWith('light');
    expect(given.onLocaleChange).toHaveBeenCalledWith('en');

    fireEvent.click(screen.getByRole('menuitem', { name: he['header.settings'] }));
    expect(given.onSettings).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: he['bulk.undo.history'] }));
    expect(given.onHistory).toHaveBeenCalledOnce();
  });

  it('switches back to the original look in one press, saying the data stays', () => {
    const given = props();
    renderIn('he', <LookMenu {...given} />);
    openMenu();

    const back = screen.getByRole('menuitem', { name: /חזרה לעיצוב המקורי/ });
    expect(back.textContent).toContain(he['look.switch.keeps']);
    fireEvent.click(back);

    expect(given.onLookChange).toHaveBeenCalledExactlyOnceWith('original');
  });

  it('reads in English too', () => {
    renderIn('en', <LookMenu {...props({ locale: 'en' })} />);
    fireEvent.click(screen.getByRole('button', { name: en['look.menu.label'] }));

    expect(screen.getByRole('menuitem', { name: /Back to the original look/ })).toBeTruthy();
    expect(
      screen.getByRole('menuitemradio', { name: 'English' }).getAttribute('aria-checked'),
    ).toBe('true');
  });
});
