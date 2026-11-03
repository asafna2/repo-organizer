// The live links of one repository, in display order, from Dexie's liveQuery: an add, an edit or a
// move from any page shows at once. Null until the first read. Review M4: a failed read is
// reported, so the section says so instead of showing nothing.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { Link } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import type { LinkStore } from './link-store';

export interface LiveLinks {
  readonly links: readonly Link[] | null;
  readonly failed: boolean;
}

export function useLiveLinks(store: LinkStore, repoId: number): LiveLinks {
  const [state, setState] = useState<LiveLinks>({ links: null, failed: false });
  useEffect(() => {
    const subscription = liveQuery(() => store.listByOwner({ repoId })).subscribe({
      next: (links) => {
        setState({ links, failed: false });
      },
      error: () => {
        logger.warn('The links of a repository could not be read.');
        setState((current) => ({ ...current, failed: true }));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [store, repoId]);
  return state;
}
