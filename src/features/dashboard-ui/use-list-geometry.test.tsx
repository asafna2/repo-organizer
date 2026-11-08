import { act, render, screen } from '@testing-library/react';
import { useRef, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useListGeometry } from './use-list-geometry';

function Probe(): ReactElement {
  const ref = useRef<HTMLUListElement>(null);
  const { offset } = useListGeometry(ref);
  return <ul ref={ref} aria-label={`offset ${String(offset)}`} />;
}

function rectAt(top: number): DOMRect {
  return {
    width: 900,
    height: 0,
    top,
    left: 0,
    right: 900,
    bottom: top,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}

/** A ResizeObserver whose callbacks for the root element the test can run. */
function stubResizeObserver(): () => void {
  let rootCallbacks: readonly (() => void)[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe(element: Element): void {
        if (element === document.documentElement) {
          rootCallbacks = [...rootCallbacks, this.callback];
        }
      }
      disconnect(): void {
        rootCallbacks = [];
      }
    },
  );
  return () => {
    rootCallbacks.forEach((callback) => {
      callback();
    });
  };
}

// Review L9: a banner or a wrapped header above the list moves it without resizing it.
describe('useListGeometry', () => {
  it('measures the offset again when the page above the list changes height', () => {
    const pageResized = stubResizeObserver();
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    rect.mockReturnValue(rectAt(100));
    render(<Probe />);
    expect(screen.getByRole('list', { name: 'offset 100' })).toBeDefined();

    rect.mockReturnValue(rectAt(160));
    act(() => {
      pageResized();
    });

    expect(screen.getByRole('list', { name: 'offset 160' })).toBeDefined();
  });
});
