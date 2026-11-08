// The repositories of an owner for the import route (T7.22, FR-19, PRD 3.2): read through
// `owner/listRepos`, a page of at most 100 rows per message, up to five pages: 500 rows, the most
// one import takes (USER_DATA_LIMITS.importItems, R31). The background asks GitHub with the stored
// token and marks the rows already starred or saved. UI security review L-4: opening the route
// reads page 1 only; each further page waits for the person's click ("Load more"). Code review
// L5: the listing keeps GitHub's `hasNext`, so the route can say that the list stops at 500.
import { useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { OwnerRepoRow } from '@/shared/messaging/protocol-owners';

export const OWNER_LISTING_PAGES = 5;

export type OwnerListing =
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'ready';
      readonly ownerType: 'User' | 'Organization';
      readonly rows: readonly OwnerRepoRow[];
      readonly canWriteStars: boolean;
      /** Rows GitHub sent that failed validation. */
      readonly skipped: number;
      /** GitHub has rows after these. */
      readonly hasNext: boolean;
      /** The pages read so far, at most OWNER_LISTING_PAGES. */
      readonly pages: number;
      /** A further page is on its way. */
      readonly loadingMore: boolean;
      /** Why the last further page could not be read; null when it could. */
      readonly moreError: MessageKey | null;
    }
  | { readonly kind: 'failed'; readonly messageKey: MessageKey };

export type ReadyListing = Extract<OwnerListing, { kind: 'ready' }>;

/** Whether "Load more" may read another page: GitHub has one, and the five pages are not read. */
export function canLoadMore(listing: ReadyListing): boolean {
  return listing.hasNext && listing.pages < OWNER_LISTING_PAGES;
}

/** Whether the owner has more rows than the five pages one import may list. */
export function isCapped(listing: ReadyListing): boolean {
  return listing.hasNext && listing.pages >= OWNER_LISTING_PAGES;
}

async function loadPage(
  login: string,
  page: number,
  before: ReadyListing | null,
): Promise<OwnerListing> {
  const answer = await sendMessage('owner/listRepos', { login, page });
  if (!answer.success) {
    return before === null
      ? { kind: 'failed', messageKey: answer.error }
      : { ...before, loadingMore: false, moreError: answer.error };
  }
  const { ownerType, rows, hasNext, skipped, canWriteStars } = answer.data;
  return {
    kind: 'ready',
    ownerType,
    rows: [...(before?.rows ?? []), ...rows],
    canWriteStars,
    skipped: (before?.skipped ?? 0) + skipped,
    hasNext,
    pages: page,
    loadingMore: false,
    moreError: null,
  };
}

const LOADING: OwnerListing = { kind: 'loading' };

interface Read {
  readonly key: string;
  readonly listing: OwnerListing;
}

export interface OwnerListingState {
  readonly listing: OwnerListing;
  /** Reads the next page, from a click; nothing while one is on its way or none is left. */
  readonly loadMore: () => void;
}

/**
 * The owner's rows; a new `reload` reads them again (after an import the states change). A read
 * is keyed by the owner and `reload`, so an older answer never shows for a newer request.
 */
export function useOwnerListing(login: string, reload: number): OwnerListingState {
  const key = `${login}#${String(reload)}`;
  const [read, setRead] = useState<Read>();
  useEffect(() => {
    let active = true;
    void loadPage(login, 1, null).then((listing) => {
      if (active) {
        setRead({ key, listing });
      }
    });
    return () => {
      active = false;
    };
  }, [login, key]);
  const listing = read?.key === key ? read.listing : LOADING;
  const loadMore = (): void => {
    if (listing.kind !== 'ready' || listing.loadingMore || !canLoadMore(listing)) {
      return;
    }
    setRead({ key, listing: { ...listing, loadingMore: true } });
    void loadPage(login, listing.pages + 1, listing).then((next) => {
      setRead((current) => (current?.key === key ? { key, listing: next } : current));
    });
  };
  return { listing, loadMore };
}
