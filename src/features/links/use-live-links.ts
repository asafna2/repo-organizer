// The live links of one owner, a repository or (Phase 4, T4.13) a folder, in display order, from
// Dexie's liveQuery: an add, an edit or a move from any page shows at once. Null until the first
// read.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { Link } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import type { LinkOwner, LinkStore } from './link-store';

export function useLiveLinks(store: LinkStore, owner: LinkOwner): readonly Link[] | null {
  const [links, setLinks] = useState<readonly Link[] | null>(null);
  const repoId = 'repoId' in owner ? owner.repoId : null;
  const folderId = 'folderId' in owner ? owner.folderId : null;
  useEffect(() => {
    const target: LinkOwner | null =
      folderId !== null ? { folderId } : repoId !== null ? { repoId } : null;
    if (target === null) {
      return undefined;
    }
    const subscription = liveQuery(() => store.listByOwner(target)).subscribe({
      next: setLinks,
      error: () => {
        logger.warn('The links of a repository or a folder could not be read.');
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [store, repoId, folderId]);
  return links;
}
