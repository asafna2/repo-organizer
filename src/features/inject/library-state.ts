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
import { linkHost, sentLinkTitle } from '@/features/links/link-schema';
import { listByOwner } from '@/features/links/link-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, ForkStatus, Link, Note, Repo } from '@/shared/db/types';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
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
} from '@/shared/messaging/protocol-inject';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { textStart } from '@/shared/text/text-start';
import { findLibraryEntries, tagsByRepo } from './annotations';

function isOwnFork(row: Repo | null | undefined): row is Repo {
  return (
    row !== null && row !== undefined && row.status === 'active' && row.sources.owned && row.isFork
  );
}

function viewOf(status: ForkStatus | undefined): ForkView | null {
  return status === undefined || status.state === null
    ? null
    : { state: status.state, aheadBy: status.aheadBy, behindBy: status.behindBy };
}

/** The viewer's own fork of `fullName` with a compared status, if any. */
async function upstreamForkOf(db: RepoOrganizerDb, fullName: string): Promise<ForkView | null> {
  const statuses = await db.forkStatus.where('parentKey').equals(fullName.toLowerCase()).toArray();
  const rows = await db.repos.bulkGet(statuses.map((status) => status.repoId));
  const own = statuses.find((status, index) => isOwnFork(rows[index]) && status.state !== null);
  return viewOf(own);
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

/** D59, D60, R5-M1: what the head and the note row of repository `repoId` draw, nothing more. */
async function summaryOf(db: RepoOrganizerDb, repoId: number): Promise<LibrarySummary> {
  const [folders, tags, note, links] = await Promise.all([
    foldersOf(db, repoId),
    tagsByRepo(db, [repoId]),
    db.notes.get(repoId),
    linksOf(db, repoId),
  ]);
  const tagItems = (tags.get(repoId) ?? []).map((tag): SummaryItem => ({ kind: 'tag', ...tag }));
  const items = [...folders, ...tagItems];
  return {
    items: items.slice(0, SUMMARY_ITEMS_MAX),
    moreCount: Math.min(Math.max(items.length - SUMMARY_ITEMS_MAX, 0), SUMMARY_MORE_MAX),
    ...noteOf(note),
    ...links,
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

/**
 * The library state of the repository `fullName` (see the file comment). `mayName` is asked only
 * for a repository in the library, so a tab spends its budget of names on those alone.
 */
export function loadLibraryState(
  db: RepoOrganizerDb,
  fullName: string,
  mayName: () => boolean = () => true,
): Promise<LibraryState> {
  return db.transaction('r', stateTables(db), async () => {
    const [entry] = await findLibraryEntries(db, [fullName]);
    const ownFork = entry !== undefined && isOwnFork(entry.row);
    return {
      inLibrary: entry !== undefined,
      fork: ownFork ? viewOf(await db.forkStatus.get(entry.repoId)) : null,
      upstreamFork: await upstreamForkOf(db, fullName),
      summary: entry !== undefined && mayName() ? await summaryOf(db, entry.repoId) : null,
    };
  });
}
