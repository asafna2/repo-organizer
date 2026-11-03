// The pure merge of one page of a GitHub list into the stored records (PRD 3.3, 3.5). The sync
// writes only GitHub fields and its own bookkeeping (`sources`, `seen`, `status`), so user data
// in other tables is never touched. Records are matched by REST `id`, never by name: a rename or
// a transfer keeps the id and only changes `fullName`, `ownerLogin` and `htmlUrl` (A8).
import type { StarredRepo } from '@/features/github-api/schemas';
import type { GitHubRepoFields, IsoDateTime, Repo, RepoSeen, RepoSources } from '@/shared/db/types';

export type CorpusSource = 'starred' | 'owned';

export interface IncomingRepo {
  readonly fields: GitHubRepoFields;
  /** `starred_at` of a starred item; null for an owned item, which keeps the stored value. */
  readonly starredAt: IsoDateTime | null;
}

export interface MergeContext {
  readonly source: CorpusSource;
  /** The sync run that fetched the page; reconcile compares `seen` with it (PRD 3.5). */
  readonly runId: string;
}

const NO_SOURCES: RepoSources = { starred: false, owned: false };
const NOT_SEEN: RepoSeen = { starredRunId: null, ownedRunId: null };

export function fromStarred(items: readonly StarredRepo[]): readonly IncomingRepo[] {
  return items.map((item) => ({ fields: item.repo, starredAt: item.starredAt }));
}

export function fromOwned(items: readonly GitHubRepoFields[]): readonly IncomingRepo[] {
  return items.map((fields) => ({ fields, starredAt: null }));
}

/**
 * One item per id, in order; the first one wins. Pagination can repeat an item when the list
 * shifts during a run (a new star pushes the others down a page).
 */
export function dedupeById(incoming: readonly IncomingRepo[]): readonly IncomingRepo[] {
  // A Map keeps the last value of each key, so it is built from the end: the first index wins.
  const entries = incoming.map((item, index) => [item.fields.id, index] as const);
  const firstIndex = new Map(entries.toReversed());
  return incoming.filter((item, index) => firstIndex.get(item.fields.id) === index);
}

function withSource(sources: RepoSources, source: CorpusSource): RepoSources {
  return source === 'starred' ? { ...sources, starred: true } : { ...sources, owned: true };
}

function withSeen(seen: RepoSeen, context: MergeContext): RepoSeen {
  return context.source === 'starred'
    ? { ...seen, starredRunId: context.runId }
    : { ...seen, ownedRunId: context.runId };
}

function starredAtOf(
  stored: Repo | undefined,
  item: IncomingRepo,
  source: CorpusSource,
): IsoDateTime | null {
  const kept = stored?.starredAt ?? null;
  return source === 'starred' ? (item.starredAt ?? kept) : kept;
}

/** The record to write for one incoming item: fresh GitHub fields, merged bookkeeping. */
export function mergeRepo(
  stored: Repo | undefined,
  item: IncomingRepo,
  context: MergeContext,
): Repo {
  return {
    ...item.fields,
    // A list without node_id (G6) keeps the id the other list stored (review L5).
    nodeId: item.fields.nodeId ?? stored?.nodeId ?? null,
    starredAt: starredAtOf(stored, item, context.source),
    sources: withSource(stored?.sources ?? NO_SOURCES, context.source),
    seen: withSeen(stored?.seen ?? NOT_SEEN, context),
    // A list shows the repository, so it exists: a `gone` record comes back.
    status: 'active',
    goneAt: null,
  };
}

/**
 * A stored record that the run saw in its list but could not validate in full (review H1): only
 * `seen` changes, so reconcile does not count it as missing; its GitHub fields stay as they were.
 */
export function markSeen(stored: Repo, context: MergeContext): Repo {
  return { ...stored, seen: withSeen(stored.seen, context) };
}

/** The records to write for a page: one per distinct incoming id. Inputs are never changed. */
export function mergeRepos(
  existing: ReadonlyMap<number, Repo>,
  incoming: readonly IncomingRepo[],
  context: MergeContext,
): readonly Repo[] {
  return dedupeById(incoming).map((item) => mergeRepo(existing.get(item.fields.id), item, context));
}
