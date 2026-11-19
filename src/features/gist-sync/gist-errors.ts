// Why a Gist sync stopped (PRD 3.7, decision of 2026-11-19). The existing fine-grained token
// needs the account permission "Gists: Read and write": a 401 or 403 on a gist endpoint, or a 404
// that the gist list answers too, means it lacks it, and the sync turns off with
// `errors.gist.permission`. A gist that is gone while the list still answers was deleted, and the
// sync turns off with `errors.gist.deleted`. A public gist or a gist that holds no sync data turns
// it off too. Rate limits, network failures, server errors and damaged or newer payloads leave it
// on: the next run tries again, and nothing is written over a payload it cannot read.
import {
  GitHubAuthError,
  GitHubHttpError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { MessageKey } from '@/shared/i18n/en';
import type { PayloadError } from './gist-payload';

export interface SyncFailure {
  readonly code: string;
  readonly messageKey: MessageKey;
  /** The sync turns off until the user turns it on again. */
  readonly disable: boolean;
}

export const PERMISSION_FAILURE: SyncFailure = {
  code: 'permission',
  messageKey: 'errors.gist.permission',
  disable: true,
};
export const DELETED_FAILURE: SyncFailure = {
  code: 'deleted',
  messageKey: 'errors.gist.deleted',
  disable: true,
};
export const PUBLIC_FAILURE: SyncFailure = {
  code: 'public',
  messageKey: 'errors.gist.public',
  disable: true,
};
export const RACE_FAILURE: SyncFailure = {
  code: 'race',
  messageKey: 'errors.gist.race',
  disable: false,
};
export const STORAGE_FAILURE: SyncFailure = {
  code: 'storage',
  messageKey: 'errors.gist.storage',
  disable: false,
};
export const VERIFY_FAILURE: SyncFailure = {
  code: 'verify',
  messageKey: 'errors.gist.verifyFailed',
  disable: true,
};

/** Whether a failure of a gist endpoint looks like a missing gist (to check against the list). */
export function isNotFound(error: GitHubApiError): boolean {
  return error instanceof GitHubHttpError && error.status === 404;
}

/** A GitHub failure as a sync failure; a 404 counts as a missing permission here. */
export function apiFailure(error: GitHubApiError): SyncFailure {
  const refused =
    error instanceof GitHubAuthError ||
    (error instanceof GitHubHttpError && (error.status === 403 || error.status === 404));
  return refused
    ? PERMISSION_FAILURE
    : { code: error.code, messageKey: error.messageKey, disable: false };
}

/** A payload that cannot be read: only one that is not sync data turns the sync off. */
export function payloadFailure(error: PayloadError): SyncFailure {
  return {
    code: error.code,
    messageKey: error.messageKey,
    disable: error.code === 'not-sync-data',
  };
}
