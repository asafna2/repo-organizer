import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LOOK_ATTRIBUTE, type Look } from './look';
import { useLook } from './use-look';

afterEach(() => {
  document.documentElement.removeAttribute(LOOK_ATTRIBUTE);
});

describe('useLook (D64)', () => {
  it('writes the look to data-look on the document element', () => {
    renderHook(() => {
      useLook('original');
    });

    expect(document.documentElement.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
  });

  it('follows a change of the setting at once', () => {
    const { rerender } = renderHook(
      ({ look }: { readonly look: Look }) => {
        useLook(look);
      },
      { initialProps: { look: 'new' } },
    );
    expect(document.documentElement.getAttribute(LOOK_ATTRIBUTE)).toBe('new');

    rerender({ look: 'original' });

    expect(document.documentElement.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
  });

  it('writes to the root it is given', () => {
    const root = document.createElement('div');

    renderHook(() => {
      useLook('original', root);
    });

    expect(root.getAttribute(LOOK_ATTRIBUTE)).toBe('original');
    expect(document.documentElement.hasAttribute(LOOK_ATTRIBUTE)).toBe(false);
  });
});
