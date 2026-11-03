// The live links of one repository, in display order, from Dexie's liveQuery: an add, an edit or a
// move from any page shows at once. Null until the first read.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { Link } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import type { LinkStore } from './link-store';

export function useLiveLinks(store: LinkStore, repoId: number): readonly Link[] | null {
  const [links, setLinks] = useState<readonly Link[] | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => store.listByOwner({ repoId })).subscribe({
      next: setLinks,
      error: () => {
        logger.warn('The links of a repository could not be read.');
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [store, repoId]);
  return links;
}
