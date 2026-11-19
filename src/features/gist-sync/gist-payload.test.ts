// T8.03 (PRD 3.7, Gate G7 conservative branch, R12, R21): the payload is split into files by
// entity inside one secret gist, and a large collection into parts small enough that GitHub sends
// them whole. The meta file names every part and carries the devices map. Reading checks the
// format and version (a newer version is refused, never half-read), finds every part the meta
// file names, and passes every record through its store's schema: a bad record (a `javascript:`
// link, a tag of a wrong shape) is skipped and counted, and fields outside the schema are dropped.
import { describe, expect, it } from 'vitest';
import { at, data, link, meta, note, saved, tag } from '../../../tests/support/sync-data';
import { GIST_MAX_BODY_BYTES } from '@/features/github-api/gist-api';
import {
  GIST_ANSWER_HEADROOM,
  GIST_FILE_TARGET_BYTES,
  GIST_PAYLOAD_MAX_BYTES,
  utf8Bytes,
} from './gist-files';
import { META_FILE, buildPayload, parsePayload, type PayloadHeader } from './gist-payload';
import type { SyncData } from './sync-data';

const HEADER: PayloadHeader = {
  writeId: 'write-1',
  deviceId: 'device-a',
  writtenAt: at(10),
  appVersion: '0.1.0',
};

function built(input: SyncData): ReadonlyMap<string, string> {
  const result = buildPayload(input, HEADER);
  if (!result.success) {
    throw new Error(`The payload failed: ${result.error.code}`);
  }
  return new Map(Object.entries(result.data.files));
}

function parsed(files: ReadonlyMap<string, string>) {
  const result = parsePayload(files);
  if (!result.success) {
    throw new Error(`The payload was refused: ${result.error.code}`);
  }
  return result.data;
}

const SAMPLE = data({
  repoRefs: [
    { id: 1, nodeId: null, fullName: 'example-org/open' },
    { id: 2, nodeId: 'R_2', fullName: null },
  ],
  tags: [tag('t1', 'React', meta(1))],
  notes: [note(1, 'Read me first.', meta(2))],
  links: [link('l1', { repoId: 1 }, 'https://example.com/', meta(3))],
  savedRepos: [saved(2, null, meta(4))],
  devices: { 'device-a': { lastSyncedAt: at(5) } },
});

describe('buildPayload', () => {
  it('writes one file per entity and a meta file that names them and the devices', () => {
    const files = built(SAMPLE);
    const metaFile = JSON.parse(files.get(META_FILE) ?? '{}') as Record<string, unknown>;

    expect([...files.keys()].toSorted()).toEqual([
      'repo-organizer.folder-items.json',
      'repo-organizer.folders.json',
      'repo-organizer.follow-ups.json',
      'repo-organizer.import-batches.json',
      'repo-organizer.links.json',
      META_FILE,
      'repo-organizer.notes.json',
      'repo-organizer.repo-refs.json',
      'repo-organizer.repo-tags.json',
      'repo-organizer.saved-repos.json',
      'repo-organizer.tags.json',
    ]);
    expect(metaFile).toMatchObject({
      format: 'repo-organizer-gist',
      schemaVersion: 1,
      writeId: 'write-1',
      deviceId: 'device-a',
      devices: { 'device-a': { lastSyncedAt: at(5) } },
    });
  });

  it('splits a large collection into parts under the size GitHub sends whole', () => {
    const notes = Array.from({ length: 120 }, (_, index) =>
      note(index + 1, 'x'.repeat(19_000), meta(1)),
    );

    const files = built(data({ notes }));
    const parts = [...files.keys()].filter((name) => name.startsWith('repo-organizer.notes'));

    expect(parts.length).toBeGreaterThan(1);
    for (const name of parts) {
      expect(new TextEncoder().encode(files.get(name)).byteLength).toBeLessThanOrEqual(
        GIST_FILE_TARGET_BYTES,
      );
    }
    expect(parsed(files).data.notes).toHaveLength(120);
  });

  it('refuses a payload over the size the sync allows', () => {
    const notes = Array.from({ length: Math.ceil(GIST_PAYLOAD_MAX_BYTES / 19_000) + 10 }, (_, i) =>
      note(i + 1, 'y'.repeat(19_000), meta(1)),
    );

    const result = buildPayload(data({ notes }), HEADER);

    expect(result.success ? null : result.error.code).toBe('too-large');
  });

  it('never carries the token, settings, GitHub metadata or fields outside the schemas', () => {
    const leaky = {
      ...SAMPLE,
      notes: [{ ...note(1, 'body', meta(1)), token: 'fake_token_for_tests_0001' }],
      repoRefs: [{ id: 1, nodeId: null, fullName: null, description: 'Private stuff' }],
    } as unknown as SyncData;

    const text = [...built(leaky).values()].join('\n');

    expect(text).not.toContain('fake_token_for_tests_0001');
    expect(text).not.toContain('Private stuff');
    expect(text).not.toMatch(/stargazers|topics|undoLog|settings|outbox/u);
  });

  it('allows only payloads whose gist answer the client can read back', () => {
    const notes = Array.from({ length: 40 }, (_, index) =>
      note(index + 1, `"${'quoted'.repeat(50)}" \\ "עברית"`.repeat(20), meta(1)),
    );
    const built = buildPayload(data({ notes }), HEADER);
    const files = built.success ? Object.values(built.data.files) : [];
    const plain = files.reduce((sum, text) => sum + utf8Bytes(text), 0);
    // GitHub sends each content inside a JSON answer: quotes and backslashes are escaped.
    const answer = utf8Bytes(JSON.stringify(files));

    expect(GIST_PAYLOAD_MAX_BYTES * GIST_ANSWER_HEADROOM).toBeLessThanOrEqual(GIST_MAX_BODY_BYTES);
    expect(answer / plain).toBeLessThan(GIST_ANSWER_HEADROOM);
  });
});

describe('parsePayload', () => {
  it('reads back what it wrote', () => {
    expect(parsed(built(SAMPLE)).data).toEqual(SAMPLE);
    expect(parsed(built(SAMPLE)).meta.writeId).toBe('write-1');
  });

  it('skips a link with a forbidden scheme and a broken tag, and counts them', () => {
    const files = new Map(built(SAMPLE));
    const links = JSON.parse(files.get('repo-organizer.links.json') ?? '{}') as {
      records: unknown[];
    };
    const tags = JSON.parse(files.get('repo-organizer.tags.json') ?? '{}') as {
      records: unknown[];
    };
    const bad = { ...(links.records[0] as object), id: 'l2', url: 'javascript:alert(1)' };
    const changed = new Map([
      ...files,
      ['repo-organizer.links.json', JSON.stringify({ ...links, records: [...links.records, bad] })],
      [
        'repo-organizer.tags.json',
        JSON.stringify({ ...tags, records: [...tags.records, { id: 'bad tag!' }] }),
      ],
    ]);

    const result = parsed(changed);

    expect(result.data.links.map((l) => l.id)).toEqual(['l1']);
    expect(result.data.tags.map((t) => t.id)).toEqual(['t1']);
    expect(result.skipped).toEqual({ links: 1, tags: 1 });
  });

  it('refuses a gist without a meta file, a newer version and a missing part', () => {
    const files = built(SAMPLE);
    const metaJson = JSON.parse(files.get(META_FILE) ?? '{}') as object;
    const newer = new Map([
      ...files,
      [META_FILE, JSON.stringify({ ...metaJson, schemaVersion: 2 })],
    ]);
    const partial = new Map([...files].filter(([name]) => name !== 'repo-organizer.notes.json'));
    const codeOf = (input: ReadonlyMap<string, string>) => {
      const result = parsePayload(input);
      return result.success ? null : result.error.code;
    };

    expect(codeOf(new Map([['other.txt', 'x']]))).toBe('not-sync-data');
    expect(codeOf(newer)).toBe('future-version');
    expect(codeOf(partial)).toBe('incomplete');
    expect(codeOf(new Map([...files, [META_FILE, '{not json']]))).toBe('malformed');
  });
});
