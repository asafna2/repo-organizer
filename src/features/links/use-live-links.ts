// The live links of one owner, a repository or (Phase 4, T4.13) a folder, in display order, from
// Dexie's liveQuery: an add, an edit or a move from any page shows at once. Null until the first
// read. Review M4: a failed read is reported, so the section says so instead of showing nothing.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import type { Link } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import type { LinkOwner, LinkStore } from './link-store';

export interface LiveLinks {
  readonly links: readonly Link[] | null;
  readonly failed: boolean;
}

export function useLiveLinks(store: LinkStore, owner: LinkOwner): LiveLinks {
  const [state, setState] = useState<LiveLinks>({ links: null, failed: false });
  const repoId = 'repoId' in owner ? owner.repoId : null;
  const folderId = 'folderId' in owner ? owner.folderId : null;
  useEffect(() => {
    const target: LinkOwner | null =
      folderId !== null ? { folderId } : repoId !== null ? { repoId } : null;
    if (target === null) {
      return undefined;
    }
    const subscription = liveQuery(() => store.listByOwner(target)).subscribe({
      next: (links) => {
        setState({ links, failed: false });
      },
      error: () => {
        logger.warn('The links of a repository or a folder could not be read.');
        setState((current) => ({ ...current, failed: true }));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [store, repoId, folderId]);
  return state;
}
