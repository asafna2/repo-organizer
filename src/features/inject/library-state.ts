// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel of a repository page shows at once. Whether the repository is in the library
// (annotations.ts `findLibraryEntries`: an active starred or owned row, or a live save), and the
// fork status of the user's item 17: the repository's own, when it is one of the viewer's forks,
// and the one of the viewer's fork of it, found by the upstream's name (`parentKey`). Only a
// status GitHub could compare counts, and only for a fork the viewer still owns. D59 (try-out
// 2026-11-12, the user's choice): for a repository in the library also the summary its head
// draws, when `mayName` allows it (security review R5-M1, a tab's budget of names): its first
// live folders (by their own names) and tags, and how many more there are, never which. D60
// (2026-11-13, the user's choice B+D): and what its note row and note card draw, in the same
// budget: the first 500 characters of the live note without the white space around it, whether
// it goes on, the first three live links in the order of links/listByOwner by id, host and title
// (security review M1: never the URL, its path or query), and how many live links there are. The
// whole note and every link still wait for "Show details" (annotations/get, links/listByOwner).
// D63 (the user's request of 2026-12-25): with the setting `forkTags` on, an own fork's summary
// also carries its original's tags (original-tags.ts) in the places its own folders and tags
// leave, "+N" counting the rest. The original's page names the viewer's fork, for the link to
// it, in the same budget: `mayName` is asked once per state, for a repository in the library or
// with a fork of the viewer, and its answer serves the summary and the fork's name alike. Security
// review LOW-3: only a fork name of GitHub's shape is sent, and none spends a slot of the budget.
import { linkHost, sentLinkTitle } from '@/features/links/link-schema';
import { listByOwner } from '@/features/links/link-store';
import { isOwnFork } from '@/features/search/fork-links';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, ForkStatus, Link, Note } from '@/shared/db/types';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { isGitHubFullName } from '@/shared/messaging/github-names';
import {
  SUMMARY_ITEMS_MAX,
  SUMMARY_LINKS_MAX,
  SUMMARY_MORE_MAX,
  SUMMARY_NOTE_MAX,
  summaryLinkSchema,
  type ForkView,
  type LibraryState,
  type LibrarySummary,
  type SummaryItem,
  type SummaryLink,
  type TagChip,
  type UpstreamFork,
} from '@/shared/messaging/protocol-inject';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { textStart } from '@/shared/text/text-start';
import { findLibraryEntries, type LibraryEntry } from './annotations';
import { inheritedTagsOf } from './original-tags';
import { tagsByRepo } from './tag-chips';

function viewOf(status: ForkStatus | undefined): ForkView | null {
  return status === undefined || status.state === null
    ? null
    : { state: status.state, aheadBy: status.aheadBy, behindBy: status.behindBy };
}

interface UpstreamOf {
  readonly view: ForkView;
  /** The fork's `owner/name`, or null for a name of another shape (security review LOW-3). */
  readonly fullName: string | null;
}

/** The viewer's own fork of `fullName` with a compared status, if any, and its name. */
async function upstreamForkOf(db: RepoOrganizerDb, fullName: string): Promise<UpstreamOf | null> {
  const statuses = await db.forkStatus.where('parentKey').equals(fullName.toLowerCase()).toArray();
  const rows = await db.repos.bulkGet(statuses.map((status) => status.repoId));
  const index = statuses.findIndex((status, at) => {
    const row = rows[at];
    return row !== undefined && isOwnFork(row) && status.state !== null;
  });
  const view = viewOf(statuses[index]);
  const name = rows[index]?.fullName ?? '';
  return view === null ? null : { view, fullName: isGitHubFullName(name) ? name : null };
}

/** D63: the fork's name joins how it stands only when the state may name repositories. */
function upstreamForkView(upstream: UpstreamOf | null, named: boolean): UpstreamFork | null {
  if (upstream === null) {
    return null;
  }
  return named && upstream.fullName !== null
    ? { ...upstream.view, fullName: upstream.fullName }
    : upstream.view;
}

/** The live folders that hold repository `repoId` through a live membership, by name. */
async function foldersOf(db: RepoOrganizerDb, repoId: number): Promise<readonly SummaryItem[]> {
  const items = await db.folderItems.where('repoId').equals(repoId).filter(isLive).toArray();
  const folders = await db.folders.bulkGet(items.map((item) => item.folderId));
  return folders
    .filter((folder): folder is Folder => folder !== undefined && isLive(folder))
    .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((folder) => ({ kind: 'folder', id: folder.id, name: folder.name }));
}

type NoteParts = Pick<LibrarySummary, 'noteStart' | 'noteCut'>;
type LinkParts = Pick<LibrarySummary, 'links' | 'linkCount'>;

/** D60: the start of a live note, without the white space around it, and whether it goes on. */
function noteOf(note: Note | undefined): NoteParts {
  const body = note !== undefined && isLive(note) ? note.body.trim() : '';
  const noteStart = body === '' ? null : textStart(body, SUMMARY_NOTE_MAX);
  return { noteStart, noteCut: noteStart !== null && noteStart.length < body.length };
}

/**
 * D60, security review M1: a link by id, host and title, never its URL. M2: a title that is an
 * address leaves as the host. L1 (code review L2): a host the answer would refuse (longer than a
 * DNS name) leaves as '', so one such link never fails the whole state.
 */
function drawnLink(link: Link): SummaryLink {
  const found = linkHost(link.url);
  const host = summaryLinkSchema.shape.host.safeParse(found).success ? found : '';
  return { id: link.id, host, title: sentLinkTitle(link.title, host) };
}

/** D60: the first live links, and how many there are. */
async function linksOf(db: RepoOrganizerDb, repoId: number): Promise<LinkParts> {
  const live = await listByOwner(db, { repoId });
  return {
    links: live.slice(0, SUMMARY_LINKS_MAX).map(drawnLink),
    linkCount: Math.min(live.length, USER_DATA_LIMITS.linksPerOwner),
  };
}

/** D63: an own fork's tags from its original, with the setting on; none otherwise. */
async function originalTagsOf(
  db: RepoOrganizerDb,
  entry: LibraryEntry,
  own: ReadonlyMap<number, readonly TagChip[]>,
  forkTags: boolean,
) {
  return forkTags ? (await inheritedTagsOf(db, [entry], own)).get(entry.repoId) : undefined;
}

/**
 * D59, D60, R5-M1: what the head and the note row of the repository of `entry` draw, nothing
 * more; D63: the original's tags in the places the own folders and tags leave.
 */
async function summaryOf(
  db: RepoOrganizerDb,
  entry: LibraryEntry,
  forkTags: boolean,
): Promise<LibrarySummary> {
  const { repoId } = entry;
  const [folders, tags, note, links] = await Promise.all([
    foldersOf(db, repoId),
    tagsByRepo(db, [repoId]),
    db.notes.get(repoId),
    linksOf(db, repoId),
  ]);
  const tagItems = (tags.get(repoId) ?? []).map((tag): SummaryItem => ({ kind: 'tag', ...tag }));
  const items = [...folders, ...tagItems].slice(0, SUMMARY_ITEMS_MAX);
  const inherited = await originalTagsOf(db, entry, tags, forkTags);
  const drawn = inherited?.tags.slice(0, SUMMARY_ITEMS_MAX - items.length) ?? [];
  const total = folders.length + tagItems.length + (inherited?.tags.length ?? 0);
  return {
    items,
    moreCount: Math.min(total - items.length - drawn.length, SUMMARY_MORE_MAX),
    ...noteOf(note),
    ...links,
    ...(inherited === undefined || drawn.length === 0
      ? {}
      : { inherited: { from: inherited.from, tags: drawn } }),
  };
}

/** Every table the state reads: Dexie refuses a read of a table outside the transaction. */
function stateTables(db: RepoOrganizerDb) {
  return [
    db.repos,
    db.savedRepos,
    db.forkStatus,
    db.folderItems,
    db.folders,
    db.repoTags,
    db.tags,
    db.notes,
    db.links,
  ];
}

export interface LibraryStateOptions {
  /** R5-M1: whether the tab may learn names now; it spends the tab's budget. */
  readonly mayName?: () => boolean;
  /** D63: own forks show their original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

/**
 * The library state of the repository `fullName` (see the file comment). `mayName` is asked only
 * for a repository in the library or with a fork of the viewer to name (D63), so a tab spends its
 * budget of names on those alone.
 */
export function loadLibraryState(
  db: RepoOrganizerDb,
  fullName: string,
  { mayName = () => true, forkTags = false }: LibraryStateOptions = {},
): Promise<LibraryState> {
  return db.transaction('r', stateTables(db), async () => {
    const [entry] = await findLibraryEntries(db, [fullName]);
    const ownFork = entry?.row !== undefined && entry.row !== null && isOwnFork(entry.row);
    const upstream = await upstreamForkOf(db, fullName);
    // Security review nit: no name slot is spent when no name would be sent.
    const sends = entry !== undefined || (upstream !== null && upstream.fullName !== null);
    const named = sends && mayName();
    return {
      inLibrary: entry !== undefined,
      fork: ownFork ? viewOf(await db.forkStatus.get(entry.repoId)) : null,
      upstreamFork: upstreamForkView(upstream, named),
      summary: entry !== undefined && named ? await summaryOf(db, entry, forkTags) : null,
    };
  });
}
