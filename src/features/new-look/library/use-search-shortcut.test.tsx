import { fireEvent, render } from '@testing-library/react';
import { useRef, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { isSearchShortcut, useSearchShortcut } from './use-search-shortcut';

function key(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init);
}

function Field(): ReactElement {
  const ref = useRef<HTMLInputElement>(null);
  useSearchShortcut(ref);
  return <input ref={ref} defaultValue="tauri" aria-label="search" />;
}

describe('isSearchShortcut', () => {
  it.each([
    [{ ctrlKey: true, key: 'k', code: 'KeyK' }, true],
    [{ metaKey: true, key: 'k', code: 'KeyK' }, true],
    [{ ctrlKey: true, key: 'K', code: 'KeyK' }, true],
    // A Hebrew keyboard sends its own letter on the K key.
    [{ ctrlKey: true, key: 'ל', code: 'KeyK' }, true],
    [{ ctrlKey: true, altKey: true, key: 'k', code: 'KeyK' }, false],
    [{ ctrlKey: true, shiftKey: true, key: 'K', code: 'KeyK' }, false],
    [{ key: 'k', code: 'KeyK' }, false],
    [{ ctrlKey: true, key: 'j', code: 'KeyJ' }, false],
  ])('%o is the shortcut: %s', (init, expected) => {
    expect(isSearchShortcut(key(init))).toBe(expected);
  });
});

describe('useSearchShortcut', () => {
  it('puts the focus on the search and selects its text, keeping the browser out of it', () => {
    const { getByRole } = render(<Field />);
    const input = getByRole('textbox') as HTMLInputElement;
    const event = key({ ctrlKey: true, key: 'k', code: 'KeyK', cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
  });

  it('leaves other keys alone', () => {
    const { getByRole } = render(<Field />);
    fireEvent.keyDown(window, { key: 'k', code: 'KeyK' });

    expect(document.activeElement).not.toBe(getByRole('textbox'));
  });
});
