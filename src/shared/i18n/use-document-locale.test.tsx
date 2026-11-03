import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Locale } from './locale';
import { useDocumentLocale } from './use-document-locale';

interface Props {
  readonly locale: Locale;
  readonly target?: Element;
}

function renderDocumentLocale(initialProps: Props) {
  return renderHook(
    ({ locale, target }: Props) => {
      useDocumentLocale(locale, target);
    },
    { initialProps },
  );
}

describe('useDocumentLocale', () => {
  it('sets lang and dir on the document root and follows changes', () => {
    const root = document.documentElement;
    const { rerender } = renderDocumentLocale({ locale: 'en' });

    expect(root.getAttribute('lang')).toBe('en');
    expect(root.getAttribute('dir')).toBe('ltr');

    rerender({ locale: 'he' });

    expect(root.getAttribute('lang')).toBe('he');
    expect(root.getAttribute('dir')).toBe('rtl');
  });

  it('can target another element, such as the host of injected UI', () => {
    const host = document.createElement('div');

    renderDocumentLocale({ locale: 'he', target: host });

    expect(host.getAttribute('lang')).toBe('he');
    expect(host.getAttribute('dir')).toBe('rtl');
  });
});
