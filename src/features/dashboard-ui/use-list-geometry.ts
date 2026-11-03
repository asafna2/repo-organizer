// Measurements the virtual lists need: the width of the list (the grid's columns follow it, D52)
// and where the list starts in the document (the window virtualizer's scroll margin). jsdom and
// old engines without ResizeObserver fall back to the window's resize event.
import { useLayoutEffect, useState, type RefObject } from 'react';

function observeSize(element: Element, onResize: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') {
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }
  const observer = new ResizeObserver(onResize);
  observer.observe(element);
  window.addEventListener('resize', onResize);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', onResize);
  };
}

export interface ListGeometry {
  readonly width: number;
  /** The distance from the top of the document to the top of the list. */
  readonly offset: number;
}

const EMPTY: ListGeometry = { width: 0, offset: 0 };

/** The width of `ref` and its offset in the document, updated when the list resizes. */
export function useListGeometry(ref: RefObject<HTMLElement | null>): ListGeometry {
  const [geometry, setGeometry] = useState<ListGeometry>(EMPTY);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return undefined;
    }
    const measure = (): void => {
      const rect = element.getBoundingClientRect();
      const next = { width: rect.width, offset: rect.top + window.scrollY };
      setGeometry((current) =>
        current.width === next.width && current.offset === next.offset ? current : next,
      );
    };
    measure();
    return observeSize(element, measure);
  }, [ref]);

  return geometry;
}
