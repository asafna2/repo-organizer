// T4.08, FR-07, D19: the state of one triage session. The queue is the unsorted repositories of
// all sources (unsorted.ts), newest star first like the library, without those skipped in this
// session; skips live in memory only, so a reload brings them back. The current repository keeps
// its place by id; when it leaves the queue (it was tagged, filed or skipped) the next one takes
// its place. Phase 4 review M1: the place is pinned to the repository shown, during render, so a
// newer star sorting in above it (a sync, another tab) never swaps the card under the user's
// typing. Moving wraps around. The progress counts the repositories this session has seen in the
// queue and how many of them are no longer unsorted.
import { useMemo, useState } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { DEFAULT_SORT, sortRepos } from '@/features/search/sort';
import { unsortedRepos } from './unsorted';

export interface TriageQueue {
  readonly current: RepoView | null;
  /** The place of the current repository in the queue, from 1; 0 when the queue is empty. */
  readonly position: number;
  /** How many repositories wait in the queue now (the skipped ones not counted). */
  readonly length: number;
  /** How many repositories seen in this session are sorted now. */
  readonly sorted: number;
  /** How many repositories this session has seen in the queue. */
  readonly total: number;
  readonly skipped: number;
  readonly next: () => void;
  readonly previous: () => void;
  readonly skip: () => void;
  /** Brings the skipped repositories back. */
  readonly startOver: () => void;
}

interface Place {
  readonly id: number | null;
  readonly index: number;
}

const NONE: ReadonlySet<number> = new Set();

export function useTriageQueue(views: readonly RepoView[] | null): TriageQueue {
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(NONE);
  const [place, setPlace] = useState<Place>({ id: null, index: 0 });
  const [seen, setSeen] = useState<ReadonlySet<number>>(NONE);
  const unsorted = useMemo(() => sortRepos(unsortedRepos(views ?? []), DEFAULT_SORT), [views]);
  const queue = useMemo(
    () => unsorted.filter((view) => !skipped.has(view.id)),
    [unsorted, skipped],
  );
  const fresh = unsorted.filter((view) => !seen.has(view.id));
  if (fresh.length > 0) {
    setSeen(new Set([...seen, ...fresh.map((view) => view.id)]));
  }
  const found = queue.findIndex((view) => view.id === place.id);
  const index = found >= 0 ? found : Math.max(0, Math.min(place.index, queue.length - 1));
  const current = queue[index] ?? null;
  if (current !== null && (place.id !== current.id || place.index !== index)) {
    setPlace({ id: current.id, index });
  }
  const waiting = new Set(unsorted.map((view) => view.id));
  const moveTo = (to: number): void => {
    const count = queue.length;
    const wrapped = count === 0 ? 0 : ((to % count) + count) % count;
    setPlace({ id: queue[wrapped]?.id ?? null, index: wrapped });
  };
  return {
    ...{ current, length: queue.length, total: seen.size, skipped: skipped.size },
    position: current === null ? 0 : index + 1,
    sorted: [...seen].filter((id) => !waiting.has(id)).length,
    next: () => {
      moveTo(index + 1);
    },
    previous: () => {
      moveTo(index - 1);
    },
    skip: () => {
      if (current !== null) {
        setSkipped(new Set([...skipped, current.id]));
        setPlace({ id: null, index });
      }
    },
    startOver: () => {
      setSkipped(NONE);
      setPlace({ id: null, index: 0 });
    },
  };
}
