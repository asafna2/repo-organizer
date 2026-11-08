import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import type { Locale } from '@/shared/i18n/locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import type { ThemeSetting } from './theme';
import { ThemeSwitch } from './ThemeSwitch';

function renderSwitch(value: ThemeSetting, locale: Locale = 'en') {
  const onChange = vi.fn<(next: ThemeSetting) => void>();
  render(
    <I18nProvider locale={locale}>
      <ThemeSwitch value={value} onChange={onChange} />
    </I18nProvider>,
  );
  return onChange;
}

function radio(name: string): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('radio', { name });
}

describe('ThemeSwitch', () => {
  it('offers light, dark and system in one labelled group', () => {
    renderSwitch('system');

    const group = screen.getByRole('group', { name: en['theme.legend'] });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    expect(radio(en['theme.light']).checked).toBe(false);
    expect(radio(en['theme.dark']).checked).toBe(false);
    expect(radio(en['theme.system']).checked).toBe(true);
  });

  it('reports the theme the user picks', () => {
    const onChange = renderSwitch('system');

    fireEvent.click(radio(en['theme.dark']));

    expect(onChange).toHaveBeenCalledWith('dark');
  });

  it('shows the current value', () => {
    renderSwitch('light');

    expect(radio(en['theme.light']).checked).toBe(true);
  });

  it('speaks Hebrew', () => {
    renderSwitch('dark', 'he');

    expect(screen.getByRole('group', { name: he['theme.legend'] })).toBeDefined();
    expect(radio(he['theme.dark']).checked).toBe(true);
  });
});
