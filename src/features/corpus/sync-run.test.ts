import { describe, expect, it } from 'vitest';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
} from '@/features/github-api/errors';
import { initialSyncState } from '@/shared/db/schema';
import {
  CHECKPOINT_MAX_AGE_MS,
  CorpusStorageError,
  RETRY_SOON_MS,
  isCheckpointFresh,
  isUnfinished,
  retryAtOf,
  summarize,
} from './sync-run';

const NOW = Date.parse('2026-11-03T10:00:00Z');

describe('retryAtOf', () => {
  it('waits for the reset of the primary rate limit, never for a time in the past', () => {
    expect(retryAtOf(new GitHubRateLimitError(NOW + 5000), NOW)).toBe(NOW + 5000);
    expect(retryAtOf(new GitHubRateLimitError(NOW - 5000), NOW)).toBe(NOW);
  });

  it('waits as long as a secondary rate limit asks', () => {
    expect(retryAtOf(new GitHubSecondaryRateLimitError(120_000, 4), NOW)).toBe(NOW + 120_000);
  });

  it('backs off 1, 2 and then 4 minutes over secondary limits in a row (PRD 3.5)', () => {
    const limited = new GitHubSecondaryRateLimitError(5_000, 1);

    expect([1, 2, 3, 4].map((count) => retryAtOf(limited, NOW, count))).toEqual([
      NOW + 60_000,
      NOW + 120_000,
      NOW + 240_000,
      NOW + 240_000,
    ]);
    expect(retryAtOf(new GitHubSecondaryRateLimitError(600_000, 1), NOW, 2)).toBe(NOW + 600_000);
  });

  it('retries network errors and 5xx answers a minute later', () => {
    expect(retryAtOf(new GitHubNetworkError(false), NOW)).toBe(NOW + RETRY_SOON_MS);
    expect(retryAtOf(new GitHubHttpError(503), NOW)).toBe(NOW + RETRY_SOON_MS);
  });

  it('never retries 401, 4xx, validation or storage failures by itself', () => {
    expect(retryAtOf(new GitHubAuthError(), NOW)).toBeNull();
    expect(retryAtOf(new GitHubHttpError(404), NOW)).toBeNull();
    expect(retryAtOf(new GitHubValidationError(['(body)']), NOW)).toBeNull();
    expect(retryAtOf(new CorpusStorageError(), NOW)).toBeNull();
  });
});

describe('run state predicates', () => {
  const unfinished = {
    ...initialSyncState('starred'),
    mode: 'full' as const,
    runId: 'run-1',
    nextUrl: '/user/starred?page=2',
    checkpointAt: new Date(NOW - 1000).toISOString(),
  };

  it('treats a full run with a run id and a next page as unfinished', () => {
    expect(isUnfinished(unfinished)).toBe(true);
    // Every page written, the reconcile still to run (review L1).
    expect(isUnfinished({ ...unfinished, nextUrl: null })).toBe(true);
    expect(isUnfinished({ ...unfinished, runId: null })).toBe(false);
    expect(isUnfinished({ ...unfinished, mode: 'incremental' })).toBe(false);
    expect(isUnfinished(initialSyncState('owned'))).toBe(false);
  });

  it('keeps a checkpoint fresh for 60 minutes', () => {
    const at = (age: number) => ({
      ...unfinished,
      checkpointAt: new Date(NOW - age).toISOString(),
    });

    expect(isCheckpointFresh(at(CHECKPOINT_MAX_AGE_MS), NOW)).toBe(true);
    expect(isCheckpointFresh(at(CHECKPOINT_MAX_AGE_MS + 1), NOW)).toBe(false);
    expect(isCheckpointFresh({ ...unfinished, checkpointAt: null }, NOW)).toBe(false);
  });
});

describe('summarize and CorpusStorageError', () => {
  it('reports the last outcome of a call', () => {
    const done = {
      status: 'completed',
      source: 'starred',
      mode: 'full',
      pages: 1,
      items: 2,
    } as const;
    const error = new CorpusStorageError();
    const failed = { status: 'failed', source: 'owned', mode: 'full', error, retryAt: 9 } as const;

    expect(summarize([])).toEqual({ status: 'idle', outcomes: [], retryAt: null, error: null });
    expect(summarize([done])).toMatchObject({ status: 'completed', retryAt: null, error: null });
    expect(summarize([done, failed])).toMatchObject({ status: 'failed', retryAt: 9, error });
  });

  it('carries a code and an i18n key, and no details', () => {
    const error = new CorpusStorageError();

    expect(error).toMatchObject({
      name: 'CorpusStorageError',
      code: 'storage',
      messageKey: 'errors.sync.storage',
    });
  });
});
