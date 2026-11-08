// T4.15: the folders closed in the sidebar tree, kept in `ui.collapsedFolders` (storage.local), so
// a closed folder stays closed after a reload and on every open dashboard page. A change applies
// at once and is then saved; a ref holds the newest set, so two changes in one event both count.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadCollapsedFolders,
  saveCollapsedFolders,
  watchCollapsedFolders,
} from './collapsed-folders';

export interface CollapsedFolders {
  /** The ids of the collapsed folders. */
  readonly collapsed: ReadonlySet<string>;
  /** False until the stored state has been read once. */
  readonly ready: boolean;
  readonly setExpanded: (id: string, expanded: boolean) => void;
}

const NONE: ReadonlySet<string> = new Set();

export function useCollapsedFolders(): CollapsedFolders {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(NONE);
  const [ready, setReady] = useState(false);
  const newest = useRef<ReadonlySet<string>>(NONE);

  useEffect(() => {
    let live = true;
    // A change seen before the first read finishes is newer than that read.
    let changed = false;
    const apply = (ids: readonly string[]): void => {
      newest.current = new Set(ids);
      setCollapsed(newest.current);
    };
    const stop = watchCollapsedFolders((ids) => {
      if (live) {
        changed = true;
        apply(ids);
      }
    });
    void loadCollapsedFolders().then((ids) => {
      if (live) {
        if (!changed) {
          apply(ids);
        }
        setReady(true);
      }
    });
    return () => {
      live = false;
      stop();
    };
  }, []);

  const setExpanded = useCallback((id: string, expanded: boolean) => {
    const current = newest.current;
    if (current.has(id) !== expanded) {
      return;
    }
    const next = expanded
      ? new Set([...current].filter((each) => each !== id))
      : new Set([...current, id]);
    newest.current = next;
    setCollapsed(next);
    void saveCollapsedFolders([...next]);
  }, []);

  return { collapsed, ready, setExpanded };
}
