import { describe, expect, it } from 'vitest';
import { sampleRepo as makeRepo } from '../../../tests/fixtures/repos';
import {
  DB_NAME,
  DB_VERSIONS,
  initialSyncState,
  metaEntrySchema,
  repoRecordSchema,
  syncStateSchema,
} from './schema';

const sampleRepo = makeRepo();

describe('DB_VERSIONS', () => {
  it('names the database repo-organizer', () => {
    expect(DB_NAME).toBe('repo-organizer');
  });

  it('starts at version 1 with the tables and indexes of PRD 3.4', () => {
    expect(DB_VERSIONS[0]).toEqual({
      version: 1,
      stores: { repos: 'id, fullName, nodeId', syncState: 'key', meta: 'key' },
    });
  });

  it('adds every Phase 3 table of PRD 3.4 in version 2, without changing version 1', () => {
    expect(DB_VERSIONS[1]).toEqual({
      version: 2,
      stores: {
        tags: 'id, &normalized',
        repoTags: '[repoId+tagId], repoId, tagId',
        notes: 'repoId, updatedAt',
        backups: 'id, createdAt',
        links: 'id, repoId, folderId, updatedAt',
        savedRepos: 'repoId, updatedAt',
        importBatches: 'id, createdAt',
      },
    });
  });

  it('adds the Phase 4 folder tables in version 3, without changing earlier versions', () => {
    expect(DB_VERSIONS[2]).toEqual({
      version: 3,
      stores: {
        folders: 'id',
        folderItems: '[folderId+repoId], folderId, repoId',
        listsSnapshot: 'listId',
      },
    });
  });

  it('adds the Phase 5 follow-up table in version 4, without changing earlier versions', () => {
    expect(DB_VERSIONS[3]).toEqual({ version: 4, stores: { followUps: 'repoId, nextFireAt' } });
  });

  it('adds the Phase 6 undo log and its items in version 5, without changing earlier versions', () => {
    expect(DB_VERSIONS[4]).toEqual({
      version: 5,
      stores: { undoLog: 'id, createdAt', undoItems: '[entryId+seq], entryId, [entryId+repoId]' },
    });
  });

  // Security review M3: the note from before edits on github.com, device state only.
  it('adds the Phase 7 note versions in version 6, without changing earlier versions', () => {
    expect(DB_VERSIONS[5]).toEqual({ version: 6, stores: { noteVersions: 'repoId, savedAt' } });
  });

  // Round 3 (the user's item 17): only a new table, so no row of version 6 changes.
  it('adds the fork status in version 7, without changing earlier versions', () => {
    expect(DB_VERSIONS[6]).toEqual({
      version: 7,
      stores: { forkStatus: 'repoId, checkedAt, parentKey' },
    });
  });

  // Phase 8 (T8.05): only new tables, the device state of Gist sync.
  it('adds the Gist sync tables in version 8, without changing earlier versions', () => {
    expect(DB_VERSIONS[7]).toEqual({
      version: 8,
      stores: {
        noteConflicts: 'id, repoId, detectedAt',
        gistNoteBases: 'repoId',
        gistBackups: 'id, createdAt',
        gistState: 'key',
      },
    });
    expect(DB_VERSIONS).toHaveLength(8);
  });

  it('lists versions in strictly increasing order, so later phases only append', () => {
    const versions = DB_VERSIONS.map((entry) => entry.version);

    expect(versions).toEqual(versions.toSorted((a, b) => a - b));
    expect(new Set(versions).size).toBe(versions.length);
  });
});

describe('repoRecordSchema', () => {
  it('accepts a valid repository record', () => {
    expect(repoRecordSchema.parse(sampleRepo)).toEqual(sampleRepo);
  });

  it('accepts a repository without a node id (Gate G6 interim default)', () => {
    expect(repoRecordSchema.safeParse({ ...sampleRepo, nodeId: null }).success).toBe(true);
  });

  it('strips keys the record does not define', () => {
    const parsed = repoRecordSchema.parse({ ...sampleRepo, has_downloads: true });

    expect(parsed).not.toHaveProperty('has_downloads');
  });

  it.each([
    ['a negative id', { id: -1 }],
    ['a fractional star count', { stargazersCount: 1.5 }],
    ['a date that is not ISO 8601 UTC', { createdAt: '2025-01-15 08:00' }],
    ['an unknown status', { status: 'archived' }],
    ['a missing source flag', { sources: { starred: true } }],
    ['a non-string topic', { topics: [7] }],
    // Security review L4: the caps of the REST schema, and links on https://github.com only.
    ['a description over 1,000 characters', { description: 'd'.repeat(1001) }],
    ['more than 20 topics', { topics: Array.from({ length: 21 }, () => 'topic') }],
    ['an html URL on another host', { htmlUrl: 'https://github.example.test/example-user/x' }],
    ['an html URL over plain http', { htmlUrl: 'http://github.com/example-user/x' }],
  ])('rejects %s', (_label, patch) => {
    expect(repoRecordSchema.safeParse({ ...sampleRepo, ...patch }).success).toBe(false);
  });

  it('returns a frozen record', () => {
    const parsed = repoRecordSchema.parse(sampleRepo);

    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.sources)).toBe(true);
    expect(Object.isFrozen(parsed.topics)).toBe(true);
  });
});

describe('syncStateSchema', () => {
  it('accepts the initial state of every sync source', () => {
    for (const key of ['starred', 'owned', 'lists', 'gist'] as const) {
      const state = initialSyncState(key);

      expect(syncStateSchema.parse(state)).toEqual(state);
      expect(state).toMatchObject({ key, phase: 'idle', runId: null, nextUrl: null });
    }
  });

  it('accepts a running state with a checkpoint and an error record', () => {
    const running = {
      ...initialSyncState('starred'),
      phase: 'running',
      mode: 'full',
      runId: 'run-2',
      nextUrl: 'https://api.example.test/user/starred?page=2',
      highWaterMark: '2026-10-30T12:00:00Z',
      lastError: { code: 'network', message: 'offline', at: '2026-11-03T09:30:00Z' },
    };

    expect(syncStateSchema.safeParse(running).success).toBe(true);
  });

  it('keeps the checkpoint time, and reads a row saved without one as no checkpoint', () => {
    const withoutCheckpoint = Object.fromEntries(
      Object.entries(initialSyncState('starred')).filter(([key]) => key !== 'checkpointAt'),
    );
    const saved = { ...initialSyncState('starred'), checkpointAt: '2026-11-03T09:30:00Z' };

    expect(initialSyncState('starred').checkpointAt).toBeNull();
    expect(syncStateSchema.parse(saved).checkpointAt).toBe('2026-11-03T09:30:00Z');
    expect(syncStateSchema.parse(withoutCheckpoint).checkpointAt).toBeNull();
    expect(syncStateSchema.safeParse({ ...saved, checkpointAt: 'yesterday' }).success).toBe(false);
  });

  it('rejects an unknown key or phase', () => {
    expect(syncStateSchema.safeParse({ ...initialSyncState('owned'), key: 'saved' }).success).toBe(
      false,
    );
    expect(
      syncStateSchema.safeParse({ ...initialSyncState('owned'), phase: 'paused' }).success,
    ).toBe(false);
  });
});

describe('metaEntrySchema', () => {
  it('accepts the device id and the schema info entries', () => {
    expect(metaEntrySchema.safeParse({ key: 'deviceId', value: 'device-1' }).success).toBe(true);
    expect(
      metaEntrySchema.safeParse({
        key: 'schema',
        value: { version: 1, validatedAt: '2026-11-03T09:30:00Z' },
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown key or a value of the wrong shape', () => {
    expect(metaEntrySchema.safeParse({ key: 'theme', value: 'dark' }).success).toBe(false);
    expect(metaEntrySchema.safeParse({ key: 'deviceId', value: '' }).success).toBe(false);
    expect(metaEntrySchema.safeParse({ key: 'schema', value: { version: 0 } }).success).toBe(false);
  });
});
