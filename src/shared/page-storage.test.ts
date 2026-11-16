// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { pageStorage } from './page-storage';

// Code review P-L9: the mirrors of the settings reach localStorage through one place, which gives
// null where there is none (the service worker) or where reaching it throws (blocked site data).

describe('pageStorage', () => {
  it('gives the page localStorage', () => {
    expect(pageStorage()).toBe(localStorage);
  });

  it('gives null when reaching localStorage throws', () => {
    const refused = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    });
    try {
      expect(pageStorage()).toBeNull();
    } finally {
      refused.mockRestore();
    }
  });

  it('gives null where there is no localStorage, as in a service worker', () => {
    const none = vi.spyOn(window, 'localStorage', 'get').mockReturnValue(undefined as never);
    try {
      expect(pageStorage()).toBeNull();
    } finally {
      none.mockRestore();
    }
  });
});
