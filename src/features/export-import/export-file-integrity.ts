// Integrity of an export file whose records passed their schemas (T3.10, T4.09): no key twice in
// a collection (a tag's normalized name counts as a key, like the `&normalized` index, so a file
// can never break that index), every tag on a repository has its tag in the file, and every live
// membership and folder link has its folder in the file. A record is named by its id; a
// duplicate name is reported by the id of the tag that repeats it. The live links of one owner
// keep the store's rules (review M2): no URL twice, at most 50.
import type { ExportFile, FolderItem, Link } from '@/shared/db/types';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { isLive } from '@/shared/sync-meta/sync-meta';
import {
  duplicateRecord,
  invalidRecord,
  tooManyLinks,
  type ExportCollection,
  type ImportFileError,
} from './import-errors';

interface KeyCheck {
  readonly collection: ExportCollection;
  readonly keys: readonly string[];
  /** The ids that name the records; the keys themselves when absent. */
  readonly ids?: readonly string[];
}

/** A membership's key, and how errors name it: `folderId:repoId`. */
export function itemKey(item: FolderItem): string {
  return `${item.folderId}:${String(item.repoId)}`;
}

/** The index of the first key seen before, or -1. */
function firstDuplicate(keys: readonly string[]): number {
  const firstIndex = new Map(keys.map((key, index) => [key, index] as const).toReversed());
  return keys.findIndex((key, index) => firstIndex.get(key) !== index);
}

function keyChecks(file: ExportFile): readonly KeyCheck[] {
  const tagIds = file.tags.map((tag) => tag.id);
  return [
    { collection: 'repoRefs', keys: file.repoRefs.map((ref) => String(ref.id)) },
    { collection: 'tags', keys: tagIds },
    { collection: 'tags', keys: file.tags.map((tag) => tag.normalized), ids: tagIds },
    {
      collection: 'repoTags',
      keys: file.repoTags.map((record) => `${record.repoId}:${record.tagId}`),
    },
    { collection: 'notes', keys: file.notes.map((note) => String(note.repoId)) },
    { collection: 'followUps', keys: file.followUps.map((item) => String(item.repoId)) },
    { collection: 'folders', keys: file.folders.map((folder) => folder.id) },
    { collection: 'folderItems', keys: file.folderItems.map(itemKey) },
    { collection: 'links', keys: file.links.map((link) => link.id) },
    { collection: 'savedRepos', keys: file.savedRepos.map((saved) => String(saved.repoId)) },
    { collection: 'importBatches', keys: file.importBatches.map((batch) => batch.id) },
  ];
}

function findDuplicate(file: ExportFile): ImportFileError | null {
  for (const check of keyChecks(file)) {
    const index = firstDuplicate(check.keys);
    if (index >= 0) {
      const id = (check.ids ?? check.keys)[index] ?? null;
      return duplicateRecord({ collection: check.collection, index, id });
    }
  }
  return null;
}

function findMissingTag(file: ExportFile): ImportFileError | null {
  const tagIds: ReadonlySet<string> = new Set(file.tags.map((tag) => tag.id));
  const index = file.repoTags.findIndex((record) => !tagIds.has(record.tagId));
  const record = file.repoTags[index];
  if (record === undefined) {
    return null;
  }
  const id = `${record.repoId}:${record.tagId}`;
  return invalidRecord({ collection: 'repoTags', index, id }, ['tagId']);
}

/**
 * The first live membership or folder link whose folder is not in the file. A tombstone may
 * outlive its folder (the Gist cleanup of Phase 8 removes tombstones one by one), so it passes.
 */
function findMissingFolder(file: ExportFile): ImportFileError | null {
  const folderIds: ReadonlySet<string> = new Set(file.folders.map((folder) => folder.id));
  const itemIndex = file.folderItems.findIndex(
    (item) => isLive(item) && !folderIds.has(item.folderId),
  );
  const item = file.folderItems[itemIndex];
  if (item !== undefined) {
    const record = { collection: 'folderItems' as const, index: itemIndex, id: itemKey(item) };
    return invalidRecord(record, ['folderId']);
  }
  const linkIndex = file.links.findIndex(
    (link) => isLive(link) && link.folderId !== null && !folderIds.has(link.folderId),
  );
  const link = file.links[linkIndex];
  return link === undefined
    ? null
    : invalidRecord({ collection: 'links', index: linkIndex, id: link.id }, ['folderId']);
}

/** The owner of a link, as a key: its repository or its folder (exactly one is set). */
export function linkOwnerKey(link: Link): string {
  return link.repoId === null ? `folder:${link.folderId ?? ''}` : `repo:${String(link.repoId)}`;
}

interface IndexedLink {
  readonly link: Link;
  readonly index: number;
}

/** Review M2: a URL twice among the live links of one owner, or more than 50 live links. */
function findLinkRuleError(file: ExportFile): ImportFileError | null {
  const live: readonly IndexedLink[] = file.links
    .map((link, index) => ({ link, index }))
    .filter((entry) => isLive(entry.link));
  const twice = firstDuplicate(live.map(({ link }) => `${linkOwnerKey(link)} ${link.url}`));
  const repeated = live[twice];
  if (repeated !== undefined) {
    return duplicateRecord({ collection: 'links', index: repeated.index, id: repeated.link.id });
  }
  const max = USER_DATA_LIMITS.linksPerOwner;
  const groups = [...Map.groupBy(live, (entry) => linkOwnerKey(entry.link)).values()];
  const over = groups
    .flatMap((group) => group.slice(max, max + 1))
    .toSorted((a, b) => a.index - b.index)[0];
  return over === undefined
    ? null
    : tooManyLinks({ collection: 'links', index: over.index, id: over.link.id }, max);
}

/** The first integrity problem of the file, or null. */
export function findIntegrityError(file: ExportFile): ImportFileError | null {
  return (
    findDuplicate(file) ??
    findMissingTag(file) ??
    findMissingFolder(file) ??
    findLinkRuleError(file)
  );
}
