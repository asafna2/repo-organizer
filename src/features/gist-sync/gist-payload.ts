// T8.03 (PRD 3.7, Gate G7 conservative branch): the payload files of the sync gist. Not built yet.
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { DeviceSeen, SyncCollection, SyncData } from './sync-data';

export const GIST_FORMAT = 'repo-organizer-gist';
export const GIST_SCHEMA_VERSION = 1;
export const META_FILE = 'repo-organizer.meta.json';

export type PayloadPart = SyncCollection | 'repoRefs';

export interface PayloadHeader {
  readonly writeId: string;
  readonly deviceId: string;
  readonly writtenAt: string;
  readonly appVersion: string;
}

export interface PayloadMeta extends PayloadHeader {
  readonly devices: Readonly<Record<string, DeviceSeen>>;
  readonly files: Readonly<Record<PayloadPart, readonly string[]>>;
}

export interface PayloadFiles {
  readonly files: Readonly<Record<string, string>>;
  readonly bytes: number;
  /** The payload passed 80% of the size the sync allows. */
  readonly nearLimit: boolean;
}

export type PayloadErrorCode =
  'not-sync-data' | 'future-version' | 'malformed' | 'incomplete' | 'too-large';

export interface PayloadError {
  readonly code: PayloadErrorCode;
  readonly messageKey: MessageKey;
}

export interface ParsedPayload {
  readonly data: SyncData;
  readonly meta: PayloadMeta;
  /** Records that failed their schema and were skipped, by collection. */
  readonly skipped: Readonly<Partial<Record<PayloadPart, number>>>;
}

export const buildPayload: (
  data: SyncData,
  header: PayloadHeader,
) => Result<PayloadFiles, PayloadError> = () => {
  throw new Error('Not built yet.');
};

export const parsePayload: (
  files: ReadonlyMap<string, string>,
) => Result<ParsedPayload, PayloadError> = () => {
  throw new Error('Not built yet.');
};
