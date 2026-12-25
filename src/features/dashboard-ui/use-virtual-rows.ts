// The window virtualizer of the card grid and the compact list (D28): fixed-height rows, a buffer
// of rows before and after the window, and the focused row kept in the DOM.
import { useWindowVirtualizer, type Range } from '@tanstack/react-virtual';
import { useCallback, useState } from 'react';
import { keepInRange } from './grid-layout';

export interface VirtualRowsOptions {
  readonly count: number;
  readonly rowSize: number;
  readonly overscan: number;
  /** Where the list starts in the document (the scroll margin). */
  readonly offset: number;
  /** A row to render even outside the window, or null. */
  readonly keepRow: number | null;
  /** The room kept at the window's foot when a row is scrolled into view (review F). */
  readonly scrollPaddingEnd?: number;
}

export function useVirtualRows(options: VirtualRowsOptions) {
  const { count, rowSize, overscan, offset, keepRow, scrollPaddingEnd = 0 } = options;
  const rangeExtractor = useCallback((range: Range) => keepInRange(range, keepRow), [keepRow]);
  const [initialRect] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  return useWindowVirtualizer({
    count,
    estimateSize: () => rowSize,
    overscan,
    scrollMargin: offset,
    scrollPaddingEnd,
    rangeExtractor,
    initialRect,
    // Scroll updates render in the next frame instead of synchronously inside the event.
    useFlushSync: false,
  });
}
