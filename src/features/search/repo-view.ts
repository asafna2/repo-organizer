// RepoView (PRD 3.3): a repository joined in memory with what the user added to it. It is built
// here, never stored, and search, filters and sort are pure functions over it. Phase 3 joins the
// live tags, the note, the links (FR-17) and the saved state (FR-19); Phase 4 joins the folders
// with their ancestors (FR-18, D43); Phase 5 the open follow-up (FR-08). Tombstones never join.
// `searchText` holds the full name, description, topics, note, tag names, link titles and link
// hostnames, never a link's path or query (T3.20). The user data argument is optional, so Phase
// 2 callers that pass repositories only keep working. Build the views again when data changes:
// indexing 10,000 repositories is a one-off cost outside the 50 ms query budget (NFR-04).
import type {
  Folder,
  FolderItem,
  FollowUp,
  ForkStatus,
  IsoDateTime,
  Link,
  ListSnapshot,
  Note,
  Repo,
  RepoSources,
  RepoTag,
  SavedRepo,
  Tag,
} from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { buildFolderTree, type FolderTree } from '@/features/folders/folder-tree';
import { buildMembershipIndex, listIdsOf } from '@/features/github-lists/membership-index';
import { linkHost } from '@/features/links/link-schema';
import { normalizeSearchText } from './search';

export interface RepoViewSources extends RepoSources {
  /** Saved in the extension without a star (FR-19): a live SavedRepo. */
  readonly saved: boolean;
}

export interface RepoView extends Repo {
  readonly sources: RepoViewSources;
  /** The repository part of `fullName` (`owner/name`). */
  readonly name: string;
  /** `name` in lower case, compared by the name sort (GitHub names are ASCII). */
  readonly nameKey: string;
  /** What text search matches, normalized (see the file comment). */
  readonly searchText: string;
  /** When it was saved in the extension; null when it is not saved. */
  readonly savedAt: IsoDateTime | null;
  /** Its live tags, by normalized name. */
  readonly tags: readonly Tag[];
  /** The ids of `tags`, in the same order (the tag filter). */
  readonly tagIds: readonly string[];
  /** The body of its live note, or null. */
  readonly note: string | null;
  /** Its live links (T3.19): the chip shows when it is above 0. Folder links do not count. */
  readonly linkCount: number;
  /** The live folders it is in (live memberships of live folders), by id (FR-06). */
  readonly folderIds: readonly string[];
  /** `folderIds` and all of their ancestors, each once, by id: the folder filter (D43). */
  readonly folderScopeIds: readonly string[];
  /** The GitHub Lists that held it at the last read import, by id (T4.10). */
  readonly listIds: readonly string[];
  /** Phase 5: its open follow-up (FR-08), or null; done and deleted ones do not join. */
  readonly followUp: FollowUp | null;
  /** `followUp.nextFireAt` in epoch ms (the due sort and filter), or null. */
  readonly followUpAt: number | null;
  /** Round 3 (the user's item 17): how an own fork stands, with the time of the check, or null. */
  readonly forkStatus: ForkStatus | null;
}

/** What search keeps of a link: its title and its hostname. */
export interface LinkText {
  readonly title: string;
  readonly host: string;
}

/** The user data of every repository, indexed by repository id (see `indexUserData`). */
export interface RepoUserData {
  readonly tagsByRepo: ReadonlyMap<number, readonly Tag[]>;
  readonly noteByRepo: ReadonlyMap<number, string>;
  readonly linksByRepo: ReadonlyMap<number, readonly LinkText[]>;
  readonly savedAtByRepo: ReadonlyMap<number, IsoDateTime>;
  readonly foldersByRepo: ReadonlyMap<number, RepoFolders>;
  /** The lists of each repository, by REST id and by node id (an item may lack either). */
  readonly listsByRepo: ReadonlyMap<number, readonly string[]>;
  readonly listsByNode: ReadonlyMap<string, readonly string[]>;
  /** Whether a Lists snapshot exists: the 'not in any list' filter is offered then (review M6). */
  readonly listsKnown: boolean;
  /** The live folder tree the memberships were counted against (the sidebar shows it). */
  readonly folderTree: FolderTree;
  /** The open follow-up of each repository (done and deleted ones are left out). */
  readonly followUpsByRepo: ReadonlyMap<number, FollowUp>;
  /** Round 3: the fork status of each own fork; GitHub-derived, not user data. */
  readonly forkByRepo: ReadonlyMap<number, ForkStatus>;
  /** Whether any fork status is known: the filter "forks behind their upstream" is offered then. */
  readonly forksKnown: boolean;
}

/** The folders of one repository: where it is, and where it counts (with the ancestors). */
export interface RepoFolders {
  readonly direct: readonly string[];
  readonly scope: readonly string[];
}

/** The records of the user data tables, as the stores list them; tombstones may be included. */
export interface UserDataRecords {
  readonly tags?: readonly Tag[];
  readonly repoTags?: readonly RepoTag[];
  readonly notes?: readonly Note[];
  readonly links?: readonly Link[];
  readonly savedRepos?: readonly SavedRepo[];
  readonly folders?: readonly Folder[];
  readonly folderItems?: readonly FolderItem[];
  /** GitHub-derived, not user data: the last read of the Lists (T4.10). */
  readonly listsSnapshot?: readonly ListSnapshot[];
  /** Phase 5: follow-up dates. */
  readonly followUps?: readonly FollowUp[];
  /** Round 3 (the user's item 17): GitHub-derived, not user data. */
  readonly forkStatus?: readonly ForkStatus[];
}

export const EMPTY_USER_DATA: RepoUserData = {
  tagsByRepo: new Map(),
  noteByRepo: new Map(),
  linksByRepo: new Map(),
  savedAtByRepo: new Map(),
  foldersByRepo: new Map(),
  listsByRepo: new Map(),
  listsByNode: new Map(),
  listsKnown: false,
  folderTree: buildFolderTree([]),
  followUpsByRepo: new Map(),
  forkByRepo: new Map(),
  forksKnown: false,
};

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function indexTags(
  tags: readonly Tag[],
  repoTags: readonly RepoTag[],
): ReadonlyMap<number, readonly Tag[]> {
  const liveTags = new Map(tags.filter(isLive).map((tag) => [tag.id, tag]));
  const joined = repoTags.flatMap((record) => {
    const tag = isLive(record) ? liveTags.get(record.tagId) : undefined;
    return tag === undefined ? [] : [{ repoId: record.repoId, tag }];
  });
  const byRepo = Map.groupBy(joined, (entry) => entry.repoId);
  return new Map(
    [...byRepo].map(([repoId, entries]) => [
      repoId,
      entries
        .map((entry) => entry.tag)
        .toSorted((a, b) => compareText(a.normalized, b.normalized) || compareText(a.id, b.id)),
    ]),
  );
}

function indexLinks(links: readonly Link[]): ReadonlyMap<number, readonly LinkText[]> {
  const owned = links.flatMap((link) =>
    link.repoId === null || !isLive(link)
      ? []
      : [{ repoId: link.repoId, text: { title: link.title, host: linkHost(link.url) } }],
  );
  const byRepo = Map.groupBy(owned, (entry) => entry.repoId);
  return new Map([...byRepo].map(([repoId, entries]) => [repoId, entries.map((e) => e.text)]));
}

/**
 * Each repository's live folders and, once each, their ancestors (D43). Only a live membership of
 * a folder in the live tree counts; the tree is the one the sidebar shows (folder-tree.ts).
 */
function indexFolders(
  tree: FolderTree,
  items: readonly FolderItem[],
): ReadonlyMap<number, RepoFolders> {
  if (tree.byId.size === 0 || items.length === 0) {
    return new Map();
  }
  const scopeOf = new Map(
    [...tree.byId].map(([id, node]) => [id, [...node.ancestorIds, id]] as const),
  );
  const live = items.filter((item) => isLive(item) && tree.byId.has(item.folderId));
  const byRepo = Map.groupBy(live, (item) => item.repoId);
  return new Map(
    [...byRepo].map(([repoId, entries]) => {
      const direct = [...new Set(entries.map((entry) => entry.folderId))].toSorted(compareText);
      const scope = new Set(direct.flatMap((id) => scopeOf.get(id) ?? []));
      return [repoId, { direct, scope: [...scope].toSorted(compareText) }];
    }),
  );
}

/** Indexes the live records by repository; tombstones and taggings of deleted tags are left out. */
export function indexUserData(records: UserDataRecords): RepoUserData {
  const { tags = [], repoTags = [], notes = [], links = [], savedRepos = [] } = records;
  // Built once per change, here: the counts, the filter and the sidebar all use this tree.
  const folderTree = buildFolderTree(records.folders ?? []);
  return {
    tagsByRepo: indexTags(tags, repoTags),
    noteByRepo: new Map(notes.filter(isLive).map((note) => [note.repoId, note.body])),
    linksByRepo: indexLinks(links),
    savedAtByRepo: new Map(savedRepos.filter(isLive).map((saved) => [saved.repoId, saved.savedAt])),
    foldersByRepo: indexFolders(folderTree, records.folderItems ?? []),
    ...indexLists(records.listsSnapshot ?? []),
    folderTree,
    followUpsByRepo: new Map(
      (records.followUps ?? []).filter(firesLater).map((followUp) => [followUp.repoId, followUp]),
    ),
    ...indexForks(records.forkStatus ?? []),
  };
}

/** Round 3: the status of each own fork, and whether any is known (also for the live hook, L5). */
export function indexForks(
  statuses: readonly ForkStatus[],
): Pick<RepoUserData, 'forkByRepo' | 'forksKnown'> {
  const forkByRepo = new Map(statuses.map((status) => [status.repoId, status]));
  return { forkByRepo, forksKnown: forkByRepo.size > 0 };
}

/** An open, live follow-up: the only kind with a fire time. */
function firesLater(followUp: FollowUp): boolean {
  return isLive(followUp) && followUp.status === 'open' && followUp.nextFireAt !== null;
}

/** The lists of each repository, by REST id and by node id, from the Lists snapshot. */
function indexLists(
  snapshot: readonly ListSnapshot[],
): Pick<RepoUserData, 'listsByRepo' | 'listsByNode' | 'listsKnown'> {
  const index = buildMembershipIndex(snapshot);
  const byRepo = Map.groupBy(
    snapshot.flatMap((list) =>
      list.items.flatMap((item) =>
        item.repoId === null ? [] : [[item.repoId, list.listId] as const],
      ),
    ),
    ([repoId]) => repoId,
  );
  return {
    listsByRepo: new Map([...byRepo].map(([repoId, pairs]) => [repoId, pairs.map(([, id]) => id)])),
    listsByNode: new Map([...index.keys()].map((nodeId) => [nodeId, listIdsOf(index, nodeId)])),
    listsKnown: snapshot.length > 0,
  };
}

/** The lists that hold `repo`, matched by REST id or by node id, each once, sorted. */
function listIdsFor(repo: Repo, data: RepoUserData): readonly string[] {
  const byRepo = data.listsByRepo.get(repo.id);
  const byNode = repo.nodeId === null ? undefined : data.listsByNode.get(repo.nodeId);
  if (byRepo === undefined && byNode === undefined) {
    return [];
  }
  return [...new Set([...(byRepo ?? []), ...(byNode ?? [])])].toSorted(compareText);
}

// Query tokens never contain whitespace, so a line break keeps a token from matching across
// two fields.
const FIELD_SEPARATOR = '\n';

function repoName(fullName: string): string {
  const slash = fullName.indexOf('/');
  return slash === -1 ? fullName : fullName.slice(slash + 1);
}

function searchFields(
  repo: Repo,
  note: string | null,
  tags: readonly Tag[],
  links: readonly LinkText[],
): readonly string[] {
  return [
    repo.fullName,
    repo.description ?? '',
    ...repo.topics,
    ...(note === null ? [] : [note]),
    ...tags.map((tag) => tag.name),
    ...links.flatMap((link) => [link.title, link.host]),
  ];
}

export function toRepoView(repo: Repo, data: RepoUserData = EMPTY_USER_DATA): RepoView {
  const name = repoName(repo.fullName);
  const tags = data.tagsByRepo.get(repo.id) ?? [];
  const note = data.noteByRepo.get(repo.id) ?? null;
  const links = data.linksByRepo.get(repo.id) ?? [];
  const savedAt = data.savedAtByRepo.get(repo.id) ?? null;
  const folders = data.foldersByRepo.get(repo.id);
  const followUp = data.followUpsByRepo.get(repo.id) ?? null;
  const fireAt = followUp?.nextFireAt ?? null;
  return {
    ...repo,
    sources: { ...repo.sources, saved: savedAt !== null },
    name,
    nameKey: name.toLowerCase(),
    searchText: normalizeSearchText(searchFields(repo, note, tags, links).join(FIELD_SEPARATOR)),
    savedAt,
    tags,
    tagIds: tags.map((tag) => tag.id),
    note,
    linkCount: links.length,
    folderIds: folders?.direct ?? [],
    folderScopeIds: folders?.scope ?? [],
    listIds: listIdsFor(repo, data),
    followUp,
    followUpAt: fireAt === null ? null : Date.parse(fireAt),
    forkStatus: isOwnFork(repo) ? (data.forkByRepo.get(repo.id) ?? null) : null,
  };
}

/**
 * Code review L6 (round 3): a status row may outlive the fork until the next check prunes it (a
 * repository the viewer no longer owns, one that went, or one only starred), so the chip, the
 * filter and the details show only an active own fork's.
 */
function isOwnFork(repo: Repo): boolean {
  return repo.status === 'active' && repo.isFork && repo.sources.owned;
}

/** One view per repository, in the same order. Build them again when the repositories change. */
export function buildRepoViews(
  repos: readonly Repo[],
  data: RepoUserData = EMPTY_USER_DATA,
): readonly RepoView[] {
  return repos.map((repo) => toRepoView(repo, data));
}
