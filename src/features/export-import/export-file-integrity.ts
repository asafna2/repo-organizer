// Integrity of an export file whose records passed their schemas (T3.10): no key twice in a
// collection (a tag's normalized name counts as a key, like the `&normalized` index, so a file
// can never break that index), and every tag on a repository has its tag in the file. A record
// is named by its id; a duplicate name is reported by the id of the tag that repeats it.
import type { ExportFile } from '@/shared/db/types';
import {
  duplicateRecord,
  invalidRecord,
  type ExportCollection,
  type ImportFileError,
} from './import-errors';

interface KeyCheck {
  readonly collection: ExportCollection;
  readonly keys: readonly string[];
  /** The ids that name the records; the keys themselves when absent. */
  readonly ids?: readonly string[];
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

/** The first integrity problem of the file, or null. */
export function findIntegrityError(file: ExportFile): ImportFileError | null {
  return findDuplicate(file) ?? findMissingTag(file);
}
