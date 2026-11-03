// Which repositories have an open follow-up, for the corpus cleanup of PRD 3.5.
import type { RepoOrganizerDb } from '@/shared/db/db';

/** The tables `reposWithLiveFollowUp` reads; a transaction around it must cover them. */
export const FOLLOW_UP_PROBE_TABLES = ['followUps'] as const;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const reposWithLiveFollowUp: (
  db: RepoOrganizerDb,
  ids: readonly number[],
) => Promise<ReadonlySet<number>> = notImplemented;
