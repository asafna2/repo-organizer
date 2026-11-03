// Why an import file was refused (FR-05, T3.10, T3.21). Each error carries the i18n key the UI
// shows and, for a record, where the record is: its collection, its position and its id. Never
// its content: a URL, a note or a repository name may be private, and an import that fails is
// often reported or logged.
import type { TreeIssueKind } from '@/features/folders/folder-tree';
import type { LinkUrlIssue } from '@/features/links/link-schema';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate, TranslateParams } from '@/shared/i18n/translate';

/** The arrays of an export file, in file order. */
export const EXPORT_COLLECTIONS = [
  'repoRefs',
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'folderItems',
  'links',
  'savedRepos',
  'importBatches',
] as const;

export type ExportCollection = (typeof EXPORT_COLLECTIONS)[number];

/** The i18n label of each collection, for the `{collection}` slot of the messages. */
export const COLLECTION_LABELS: Readonly<Record<ExportCollection, MessageKey>> = {
  repoRefs: 'export.collection.repoRefs',
  tags: 'export.collection.tags',
  repoTags: 'export.collection.repoTags',
  notes: 'export.collection.notes',
  followUps: 'export.collection.followUps',
  folders: 'export.collection.folders',
  folderItems: 'export.collection.folderItems',
  links: 'export.collection.links',
  savedRepos: 'export.collection.savedRepos',
  importBatches: 'export.collection.importBatches',
};

/** Where a record is in the file: `index` is 0-based; `id` is null when it is not a plain id. */
export interface ImportRecordRef {
  readonly collection: ExportCollection;
  readonly index: number;
  readonly id: string | null;
}

export type ImportFileError =
  | { readonly code: 'too-large'; readonly maxMb: number; readonly messageKey: MessageKey }
  | { readonly code: 'not-json'; readonly messageKey: MessageKey }
  | { readonly code: 'not-export'; readonly messageKey: MessageKey }
  | {
      readonly code: 'malformed';
      readonly paths: readonly string[];
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'future-version'; readonly version: number; readonly messageKey: MessageKey }
  | {
      readonly code: 'invalid-record';
      readonly record: ImportRecordRef;
      readonly paths: readonly string[];
      readonly messageKey: MessageKey;
    }
  | {
      readonly code: 'forbidden-link';
      readonly record: ImportRecordRef;
      readonly issue: LinkUrlIssue;
      readonly messageKey: MessageKey;
    }
  | {
      readonly code: 'duplicate-record';
      readonly record: ImportRecordRef;
      readonly messageKey: MessageKey;
    }
  | {
      readonly code: 'unsupported-content';
      readonly collection: ExportCollection;
      readonly messageKey: MessageKey;
    }
  // Review M3: a stamp more than a day after the import; `record` is null for `exportedAt`.
  | {
      readonly code: 'future-stamp';
      readonly record: ImportRecordRef | null;
      readonly messageKey: MessageKey;
    }
  // Review M5: a collection with more than `max` records (MAX_FILE_RECORDS).
  | {
      readonly code: 'too-many';
      readonly collection: ExportCollection;
      readonly max: number;
      readonly messageKey: MessageKey;
    }
  // Review M2: the link that takes its owner past `max` live links.
  | {
      readonly code: 'too-many-links';
      readonly record: ImportRecordRef;
      readonly max: number;
      readonly messageKey: MessageKey;
    }
  // T4.14: a folder tree with a missing parent, a cycle, a level past 4 or a name twice among
  // siblings.
  | {
      readonly code: 'invalid-tree';
      readonly record: ImportRecordRef;
      readonly issue: TreeIssueKind;
      readonly messageKey: MessageKey;
    };

export const NOT_JSON: ImportFileError = { code: 'not-json', messageKey: 'errors.import.notJson' };
export const NOT_EXPORT: ImportFileError = {
  code: 'not-export',
  messageKey: 'errors.import.notExport',
};

export function tooLarge(maxMb: number): ImportFileError {
  return { code: 'too-large', maxMb, messageKey: 'errors.import.tooLarge' };
}

export function malformed(paths: readonly string[]): ImportFileError {
  return { code: 'malformed', paths, messageKey: 'errors.import.malformed' };
}

export function futureVersion(version: number): ImportFileError {
  return { code: 'future-version', version, messageKey: 'errors.import.futureVersion' };
}

export function invalidRecord(record: ImportRecordRef, paths: readonly string[]): ImportFileError {
  return { code: 'invalid-record', record, paths, messageKey: 'errors.import.invalidRecord' };
}

export function forbiddenLink(record: ImportRecordRef, issue: LinkUrlIssue): ImportFileError {
  return { code: 'forbidden-link', record, issue, messageKey: 'errors.import.forbiddenLink' };
}

export function duplicateRecord(record: ImportRecordRef): ImportFileError {
  return { code: 'duplicate-record', record, messageKey: 'errors.import.duplicateRecord' };
}

export function unsupportedContent(collection: ExportCollection): ImportFileError {
  return {
    code: 'unsupported-content',
    collection,
    messageKey: 'errors.import.unsupportedContent',
  };
}

export function futureStamp(record: ImportRecordRef | null): ImportFileError {
  const messageKey = record === null ? 'errors.import.futureExport' : 'errors.import.futureStamp';
  return { code: 'future-stamp', record, messageKey };
}

export function tooMany(collection: ExportCollection, max: number): ImportFileError {
  return { code: 'too-many', collection, max, messageKey: 'errors.import.tooMany' };
}

export function tooManyLinks(record: ImportRecordRef, max: number): ImportFileError {
  return { code: 'too-many-links', record, max, messageKey: 'errors.import.tooManyLinks' };
}

export function invalidTree(record: ImportRecordRef, issue: TreeIssueKind): ImportFileError {
  return { code: 'invalid-tree', record, issue, messageKey: 'errors.import.invalidTree' };
}

/** An import or an undo that could not finish. Either way nothing was changed. */
export type ImportError =
  | ImportFileError
  | { readonly code: 'storage'; readonly messageKey: MessageKey }
  | { readonly code: 'backup-not-found'; readonly messageKey: MessageKey };

export const IMPORT_STORAGE_ERROR: ImportError = {
  code: 'storage',
  messageKey: 'errors.import.storage',
};

export const BACKUP_NOT_FOUND: ImportError = {
  code: 'backup-not-found',
  messageKey: 'errors.import.backupNotFound',
};

function recordParams(record: ImportRecordRef, t: Translate): TranslateParams {
  return {
    collection: t(COLLECTION_LABELS[record.collection]),
    number: record.index + 1,
    id: record.id ?? '-',
  };
}

/** The values of the placeholders of `error.messageKey`: `t(error.messageKey, params)`. */
export function importErrorParams(error: ImportError, t: Translate): TranslateParams {
  switch (error.code) {
    case 'too-large':
      return { max: error.maxMb };
    case 'future-version':
      return { version: error.version };
    case 'unsupported-content':
      return { collection: t(COLLECTION_LABELS[error.collection]) };
    case 'invalid-record':
    case 'forbidden-link':
    case 'duplicate-record':
    case 'invalid-tree':
      return recordParams(error.record, t);
    case 'future-stamp':
      return error.record === null ? {} : recordParams(error.record, t);
    case 'too-many':
      return { collection: t(COLLECTION_LABELS[error.collection]), max: error.max };
    case 'too-many-links':
      return { ...recordParams(error.record, t), max: error.max };
    default:
      return {};
  }
}
