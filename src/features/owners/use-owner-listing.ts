// The repositories of an owner for the import route (T7.22, FR-19, PRD 3.2): read through
// `owner/listRepos`, a page of at most 100 rows per message, while GitHub says there is a next page,
// up to five pages: 500 rows, the most one import takes (USER_DATA_LIMITS.importItems, R31). The
// background asks GitHub with the stored token and marks the rows already starred or saved.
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
    }
  | { readonly kind: 'failed'; readonly messageKey: MessageKey };

type Ready = Extract<OwnerListing, { kind: 'ready' }>;

async function loadFrom(login: string, page: number, before: Ready | null): Promise<OwnerListing> {
  const answer = await sendMessage('owner/listRepos', { login, page });
  if (!answer.success) {
    return { kind: 'failed', messageKey: answer.error };
  }
  const { ownerType, rows, hasNext, skipped, canWriteStars } = answer.data;
  const listing: Ready = {
    kind: 'ready',
    ownerType,
    rows: [...(before?.rows ?? []), ...rows],
    canWriteStars,
    skipped: (before?.skipped ?? 0) + skipped,
  };
  return hasNext && page < OWNER_LISTING_PAGES ? loadFrom(login, page + 1, listing) : listing;
}

const LOADING: OwnerListing = { kind: 'loading' };

/**
 * The owner's rows; a new `reload` reads them again (after an import the states change). A read
 * is keyed by the owner and `reload`, so an older answer never shows for a newer request.
 */
export function useOwnerListing(login: string, reload: number): OwnerListing {
  const key = `${login}#${String(reload)}`;
  const [read, setRead] = useState<{ readonly key: string; readonly listing: OwnerListing }>();
  useEffect(() => {
    let active = true;
    void loadFrom(login, 1, null).then((listing) => {
      if (active) {
        setRead({ key, listing });
      }
    });
    return () => {
      active = false;
    };
  }, [login, key]);
  return read?.key === key ? read.listing : LOADING;
}
