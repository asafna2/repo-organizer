// What the injected UI shows about repositories of the library (T7.06, T7.15, FR-12): read in one
// transaction from the user data tables. A repository is in the library when its row is active
// and starred or owned, or when it is saved in the extension (FR-19, with or without a row). A
// summary carries the live tags, the beginning of the note, the next due time of an open
// follow-up and the number of live links, never their URLs or titles.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Repo, SavedRepo, Tag } from '@/shared/db/types';
import {
  NOTE_PREVIEW_MAX,
  TAGS_PER_REPO_MAX,
  type AnnotationDetail,
  type AnnotationSummary,
  type TagChip,
} from '@/shared/messaging/protocol-inject';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { isLive } from '@/shared/sync-meta/sync-meta';

export interface LibraryEntry {
  /** As the request spelled it. */
  readonly fullName: string;
  readonly repoId: number;
  readonly row: Repo | null;
  readonly saved: SavedRepo | null;
}

function lower(name: string): string {
  return name.toLowerCase();
}

function isSourced(row: Repo): boolean {
  return row.status === 'active' && (row.sources.starred || row.sources.owned);
}

function entryOf(
  fullName: string,
  rows: readonly Repo[],
  saved: ReadonlyMap<number | string, SavedRepo>,
): LibraryEntry | null {
  const row = rows.find((candidate) => lower(candidate.fullName) === lower(fullName));
  if (row !== undefined) {
    const save = saved.get(row.id) ?? null;
    return isSourced(row) || (row.status === 'active' && save !== null)
      ? { fullName, repoId: row.id, row, saved: save }
      : null;
  }
  const save = saved.get(lower(fullName));
  return save === undefined ? null : { fullName, repoId: save.repoId, row: null, saved: save };
}

/** The library's repositories among `fullNames` (each name once, matched without case). */
export async function findLibraryEntries(
  db: RepoOrganizerDb,
  fullNames: readonly string[],
): Promise<readonly LibraryEntry[]> {
  const names = fullNames.filter(
    (name, index) => fullNames.findIndex((other) => lower(other) === lower(name)) === index,
  );
  const rows = await db.repos
    .where('fullName')
    .anyOfIgnoreCase([...names])
    .toArray();
  const live = await db.savedRepos.filter(isLive).toArray();
  const saved = new Map<number | string, SavedRepo>([
    ...live.map((record) => [lower(record.fullName), record] as const),
    ...live.map((record) => [record.repoId, record] as const),
  ]);
  return names.flatMap((name) => entryOf(name, rows, saved) ?? []);
}

function chipOf(tag: Tag): TagChip {
  return { id: tag.id, name: tag.name, color: tag.color };
}

/** The live tags of each repository of `ids`, by normalized name, at most TAGS_PER_REPO_MAX. */
export async function tagsByRepo(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlyMap<number, readonly TagChip[]>> {
  const links = await db.repoTags
    .where('repoId')
    .anyOf([...ids])
    .filter(isLive)
    .toArray();
  const tagIds = [...new Set(links.map((link) => link.tagId))];
  const tags = (await db.tags.bulkGet(tagIds)).filter(
    (tag): tag is Tag => tag !== undefined && isLive(tag),
  );
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  return new Map(
    ids.map((id) => {
      const own = links.flatMap((link) => {
        const tag = link.repoId === id ? byId.get(link.tagId) : undefined;
        return tag === undefined ? [] : [tag];
      });
      const sorted = own.toSorted((a, b) => a.normalized.localeCompare(b.normalized));
      return [id, sorted.slice(0, TAGS_PER_REPO_MAX).map(chipOf)];
    }),
  );
}

async function linkCounts(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlyMap<number, number>> {
  const links = await db.links
    .where('repoId')
    .anyOf([...ids])
    .filter(isLive)
    .toArray();
  return new Map(
    ids.map((id) => [
      id,
      Math.min(links.filter((link) => link.repoId === id).length, USER_DATA_LIMITS.linksPerOwner),
    ]),
  );
}

async function readDetails(
  db: RepoOrganizerDb,
  entries: readonly LibraryEntry[],
): Promise<readonly AnnotationDetail[]> {
  const ids = entries.map((entry) => entry.repoId);
  const [tags, counts, notes, followUps] = await Promise.all([
    tagsByRepo(db, ids),
    linkCounts(db, ids),
    db.notes.bulkGet(ids),
    db.followUps.bulkGet(ids),
  ]);
  return entries.map((entry, index) => {
    const note = notes[index];
    const followUp = followUps[index];
    const body = note !== undefined && isLive(note) ? note.body : null;
    const open = followUp !== undefined && isLive(followUp) && followUp.status === 'open';
    const sourced = entry.row !== null && isSourced(entry.row) ? entry.row : null;
    return {
      fullName: entry.fullName,
      repoId: entry.repoId,
      sources: {
        starred: sourced?.sources.starred ?? false,
        owned: sourced?.sources.owned ?? false,
        saved: entry.saved !== null,
      },
      starredAt: entry.row?.starredAt ?? null,
      tags: tags.get(entry.repoId) ?? [],
      notePreview: body === null ? null : body.slice(0, NOTE_PREVIEW_MAX),
      dueAt: open ? (followUp.nextFireAt ?? followUp.dueAt) : null,
      linkCount: counts.get(entry.repoId) ?? 0,
      note: body,
    };
  });
}

function summaryOf(detail: AnnotationDetail): AnnotationSummary {
  const { fullName, repoId, sources, starredAt, tags, notePreview, dueAt, linkCount } = detail;
  return { fullName, repoId, sources, starredAt, tags, notePreview, dueAt, linkCount };
}

function readTables(db: RepoOrganizerDb) {
  return [db.repos, db.savedRepos, db.repoTags, db.tags, db.notes, db.followUps, db.links];
}

/** The badge summaries of the library's repositories among `fullNames`, in request order. */
export function loadSummaries(
  db: RepoOrganizerDb,
  fullNames: readonly string[],
): Promise<readonly AnnotationSummary[]> {
  return db.transaction('r', readTables(db), async () => {
    const details = await readDetails(db, await findLibraryEntries(db, fullNames));
    return details.map(summaryOf);
  });
}

/** The panel data of one repository with its whole note, or null outside the library. */
export function loadDetail(
  db: RepoOrganizerDb,
  fullName: string,
): Promise<AnnotationDetail | null> {
  return db.transaction('r', readTables(db), async () => {
    const [detail] = await readDetails(db, await findLibraryEntries(db, [fullName]));
    return detail ?? null;
  });
}
