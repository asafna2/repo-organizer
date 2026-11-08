// The end of the owner picker's list (T7.22, UI security review L-4, code review L5): "Load more"
// while GitHub has another page within the five, and past them the line that says the list stops
// at 500. Code review L-D: when "Load more" leaves after the last page or the cap, the focus it had
// goes to the first new row that can be picked (L6: or the list, when none can), or to the cap
// message, never to the body.
import { useEffect, useRef, type ReactElement, type RefObject } from 'react';
import { takeLostFocus } from '@/shared/hooks/use-focus-return';
import { useT } from '@/shared/i18n/use-t';
import { canLoadMore, isCapped, type ReadyListing } from './use-owner-listing';

/** The first checkbox that can be picked among the rows from `from` on. */
function firstOpenBox(list: HTMLUListElement | null, from: number): HTMLInputElement | null {
  const rows = Array.from(list?.children ?? []).slice(from);
  const boxes = rows.map((row) =>
    row.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:disabled)'),
  );
  return boxes.find((box) => box !== null) ?? null;
}

/**
 * The refs of the list and of the cap message, and the "Load more" that remembers where the new
 * rows start, so the focus can go there once the page lands and the button left.
 */
export function useLoadMoreFocus(
  listing: ReadyListing,
  shownCount: number,
  onLoadMore: () => void,
) {
  const listRef = useRef<HTMLUListElement>(null);
  const capRef = useRef<HTMLParagraphElement>(null);
  const from = useRef<number | null>(null);
  useEffect(() => {
    const start = from.current;
    if (start === null || listing.loadingMore) {
      return;
    }
    from.current = null;
    if (isCapped(listing)) {
      takeLostFocus(capRef.current);
    } else if (!canLoadMore(listing)) {
      // Code review L6: with no new row to pick, the list itself takes the focus.
      takeLostFocus(firstOpenBox(listRef.current, start) ?? listRef.current);
    }
  }, [listing]);
  const loadMore = (): void => {
    from.current = shownCount;
    onLoadMore();
  };
  return { listRef, capRef, loadMore };
}

export interface PickerMoreRowsProps {
  readonly listing: ReadyListing;
  readonly onLoadMore: () => void;
  readonly capRef: RefObject<HTMLParagraphElement | null>;
}

export function PickerMoreRows({
  listing,
  onLoadMore,
  capRef,
}: PickerMoreRowsProps): ReactElement | null {
  const { t } = useT();
  if (isCapped(listing)) {
    return (
      <p
        ref={capRef}
        tabIndex={-1}
        className="py-2 text-sm text-ink2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame"
      >
        {t('ownerImport.capped')}
      </p>
    );
  }
  if (!canLoadMore(listing)) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2">
      <button
        type="button"
        aria-disabled={listing.loadingMore}
        onClick={listing.loadingMore ? undefined : onLoadMore}
        className="min-h-11 cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink aria-disabled:cursor-wait aria-disabled:text-ink3"
      >
        {t(listing.loadingMore ? 'ownerImport.loadingMore' : 'ownerImport.loadMore')}
      </button>
      {listing.moreError === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(listing.moreError)}
        </p>
      )}
    </div>
  );
}
