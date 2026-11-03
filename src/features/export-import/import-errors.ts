import type { LinkUrlIssue } from '@/features/links/link-schema';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate, TranslateParams } from '@/shared/i18n/translate';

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
    };

export function importErrorParams(error: ImportFileError, t: Translate): TranslateParams {
  throw new Error(`not implemented: ${typeof error} ${typeof t}`);
}
