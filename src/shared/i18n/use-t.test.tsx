import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { en } from './en';
import { he } from './he';
import type { Locale } from './locale';
import { I18nProvider, useT } from './use-t';

function providerFor(locale: Locale) {
  return function Wrapper({ children }: { readonly children?: ReactNode }) {
    return <I18nProvider locale={locale}>{children}</I18nProvider>;
  };
}

function Probe() {
  const { t, dir, locale } = useT();
  return (
    <p data-testid="probe" data-dir={dir} data-locale={locale}>
      {t('app.tagline')}
    </p>
  );
}

describe('useT', () => {
  it('translates for the locale of the provider and exposes its direction', () => {
    const { result } = renderHook(() => useT(), { wrapper: providerFor('en') });

    expect(result.current.locale).toBe('en');
    expect(result.current.dir).toBe('ltr');
    expect(result.current.t('app.tagline')).toBe(en['app.tagline']);
  });

  it('follows a locale change at runtime', () => {
    const { rerender } = render(
      <I18nProvider locale="en">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe(en['app.tagline']);

    rerender(
      <I18nProvider locale="he">
        <Probe />
      </I18nProvider>,
    );

    const probe = screen.getByTestId('probe');
    expect(probe.textContent).toBe(he['app.tagline']);
    expect(probe.dataset.dir).toBe('rtl');
    expect(probe.dataset.locale).toBe('he');
  });

  it('keeps the same translator while the locale stays the same', () => {
    const { result, rerender } = renderHook(() => useT(), { wrapper: providerFor('he') });
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it('fails clearly outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useT())).toThrow(/I18nProvider/);
  });
});
