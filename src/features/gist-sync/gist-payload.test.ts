// T8.03 (PRD 3.7, Gate G7 conservative branch, R12, R21; fix rounds): the payload is split into
// files by entity inside one secret gist, under stable names, and a large collection into parts
// small enough that GitHub sends them whole, by bytes and by record count. A single record too
// large for a part, or a PATCH body over 4 MB, refuses the payload (the raw URL is never read). The
// meta file names every part once and carries the devices map, capped to the newest with the
// writer kept. Reading checks the format and version (a newer version is refused, never
// half-read), reads only the files the meta file names, and passes every record through its
// store's schema: a bad record is kept aside and written back unchanged, a far-future stamp is
// clamped, and a missing part fails.
import { describe, expect, it } from 'vitest';
import {
  T0,
  at,
  data,
  link,
  meta,
  note,
  saved,
  tag,
  tagging,
} from '../../../tests/support/sync-data';
import {
  FILE_MAX_RECORDS,
  GIST_FILE_MAX_BYTES,
  GIST_PATCH_MAX_BYTES,
  PART_FILE,
  utf8Bytes,
} from './gist-files';
import { META_FILE, buildPayload, type PayloadHeader, type Passthrough } from './gist-payload';
import { parsePayload, type ReadOptions } from './gist-payload-read';
import { NO_PRIVACY_FACTS } from './gist-privacy';
import { MAX_DEVICES } from './gist-schemas';
import type { SyncData } from './sync-data';

const HEADER: PayloadHeader = {
  writeId: 'write-1',
  deviceId: 'device-a',
  writtenAt: at(10),
  appVersion: '0.1.0',
};

function built(input: SyncData, passthrough: Passthrough = {}): ReadonlyMap<string, string> {
  const result = buildPayload(input, HEADER, NO_PRIVACY_FACTS, new Map(), passthrough);
  if (!result.success) {
    throw new Error(`The payload failed: ${result.error.code}`);
  }
  return new Map(Object.entries(result.data.files));
}

function parsed(files: ReadonlyMap<string, string>, options: ReadOptions = {}) {
  const result = parsePayload(files, options);
  if (!result.success) {
    throw new Error(`The payload was refused: ${result.error.code}`);
  }
  return result.data;
}

function partOf(files: ReadonlyMap<string, string>, entity: string): string {
  const name = [...files.keys()].find((n) => n.startsWith(`repo-organizer.${entity}.`));
  return name ?? '';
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
  it('writes each entity under a stable name, and a meta file naming them', () => {
    const files = built(SAMPLE);
    const metaFile = JSON.parse(files.get(META_FILE) ?? '{}') as Record<string, unknown>;
    const parts = [...files.keys()].filter((name) => name !== META_FILE);

    expect(parts).toHaveLength(10);
    expect(parts.every((name) => PART_FILE.test(name))).toBe(true);
    expect(parts).toContain('repo-organizer.notes.json');
    expect(metaFile).toMatchObject({
      format: 'repo-organizer-gist',
      schemaVersion: 3,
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
    const parts = [...files.keys()].filter((name) => name.startsWith('repo-organizer.notes.'));

    expect(parts.length).toBeGreaterThan(1);
    for (const name of parts) {
      expect(utf8Bytes(files.get(name) ?? '')).toBeLessThanOrEqual(GIST_FILE_MAX_BYTES);
    }
    expect(parsed(files).data.notes).toHaveLength(120);
  });

  it('splits by record count too, so the reader never refuses a part (code review M8)', () => {
    const repoTags = Array.from({ length: FILE_MAX_RECORDS + 10 }, (_, index) =>
      tagging(index + 1, 't1', meta(1)),
    );

    const files = built(data({ tags: [tag('t1', 'React', meta(1))], repoTags }));
    const parts = [...files.keys()].filter((name) => name.startsWith('repo-organizer.repo-tags.'));

    expect(parts).toHaveLength(2);
    expect(parsed(files).data.repoTags).toHaveLength(FILE_MAX_RECORDS + 10);
  });

  it('refuses a PATCH body over 4 MB, and a record too large for one part', () => {
    const notes = Array.from({ length: Math.ceil(GIST_PATCH_MAX_BYTES / 19_000) + 10 }, (_, i) =>
      note(i + 1, 'y'.repeat(19_000), meta(1)),
    );
    const huge = [{ ...tagging(1, 't1', meta(1)), padding: 'z'.repeat(GIST_FILE_MAX_BYTES) }];
    const code = (result: ReturnType<typeof buildPayload>) =>
      result.success ? null : result.error.code;

    expect(code(buildPayload(data({ notes }), HEADER, NO_PRIVACY_FACTS, new Map()))).toBe(
      'too-large',
    );
    expect(
      code(buildPayload(SAMPLE, HEADER, NO_PRIVACY_FACTS, new Map(), { repoTags: huge })),
    ).toBe('too-large');
  });

  it('keeps the newest devices only, and never throws on too many (code review M2)', () => {
    const devices = Object.fromEntries(
      Array.from({ length: MAX_DEVICES + 5 }, (_, i) => [
        `device-${String(i)}`,
        { lastSyncedAt: at(i) },
      ]),
    );

    const metaFile = JSON.parse(built(data({ devices })).get(META_FILE) ?? '{}') as {
      devices: Record<string, unknown>;
    };

    expect(Object.keys(metaFile.devices)).toHaveLength(MAX_DEVICES);
    expect(metaFile.devices['device-0']).toBeUndefined();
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

  it('counts the escaped PATCH body, not the plain text, against the cap', () => {
    // Quotes and backslashes double inside the JSON body: a quote-heavy payload is larger there.
    const quoted = `"${'q'.repeat(50)}" \\ `.repeat(1500);
    const notes = Array.from(
      { length: Math.floor(GIST_PATCH_MAX_BYTES / quoted.length / 1.5) },
      (_, i) => note(i + 1, quoted.slice(0, 19_000), meta(1)),
    );
    const result = buildPayload(data({ notes }), HEADER, NO_PRIVACY_FACTS, new Map());
    const plain = result.success
      ? Object.values(result.data.files).reduce((sum, text) => sum + utf8Bytes(text), 0)
      : 0;

    expect(result.success ? result.data.bytes : Infinity).toBeGreaterThan(plain);
    expect(result.success ? result.data.bytes : 0).toBeLessThanOrEqual(GIST_PATCH_MAX_BYTES);
  });

  it('always keeps the writer in the devices map (re-review N7)', () => {
    const ghosts = Array.from(
      { length: MAX_DEVICES + 5 },
      (_, i) => [`ghost-${String(i)}`, { lastSyncedAt: '2099-01-01T00:00:00.000Z' }] as const,
    );
    const devices = Object.fromEntries([['device-a', { lastSyncedAt: at(0) }] as const, ...ghosts]);

    const metaFile = JSON.parse(built(data({ devices })).get(META_FILE) ?? '{}') as {
      devices: Record<string, unknown>;
    };

    expect(Object.keys(metaFile.devices)).toHaveLength(MAX_DEVICES);
    expect(metaFile.devices['device-a']).toEqual({ lastSyncedAt: at(0) });
  });
});

describe('parsePayload', () => {
  it('reads back what it wrote, and only the files the meta file names', () => {
    const files = new Map([
      ...built(SAMPLE),
      ['repo-organizer.notes.zz.other.1.json', '{"not":"named"}'],
    ]);

    expect(parsed(files).data).toEqual(SAMPLE);
    expect(parsed(files).meta.writeId).toBe('write-1');
  });

  it('keeps a bad record aside and writes it back unchanged (code review H4)', () => {
    const files = built(SAMPLE);
    const linksName = partOf(files, 'links');
    const links = JSON.parse(files.get(linksName) ?? '{}') as { records: unknown[] };
    const bad = { ...(links.records[0] as object), id: 'l2', url: 'javascript:alert(1)' };
    const changed = new Map([
      ...files,
      [linksName, JSON.stringify({ ...links, records: [...links.records, bad] })],
    ]);

    const result = parsed(changed);
    const rewritten = [...built(result.data, result.passthrough).values()].join('\n');

    expect(result.data.links.map((l) => l.id)).toEqual(['l1']);
    expect(result.skipped).toEqual({ links: 1 });
    expect(rewritten).toContain('javascript:alert(1)');
  });

  it('clamps stamps more than a day in the future to now (security review M1)', () => {
    const now = T0 + 60 * 60_000;
    const future = note(1, 'From 2099', {
      updatedAt: '2099-01-01T00:00:00.000Z',
      deletedAt: null,
      deviceId: 'device-x',
    });

    const result = parsed(built(data({ notes: [future] })), { now });

    expect(result.data.notes[0]?.updatedAt).toBe(new Date(now).toISOString());
    expect(result.clamped).toBe(1);
  });

  it('refuses a gist without a meta file, a newer version, a missing part and repeated names', () => {
    const files = built(SAMPLE);
    const metaJson = JSON.parse(files.get(META_FILE) ?? '{}') as {
      files: Record<string, string[]>;
    };
    const notesName = partOf(files, 'notes');
    const newer = new Map([
      ...files,
      [META_FILE, JSON.stringify({ ...metaJson, schemaVersion: 4 })],
    ]);
    const twice = new Map([
      ...files,
      [
        META_FILE,
        JSON.stringify({
          ...metaJson,
          files: { ...metaJson.files, notes: [notesName, notesName] },
        }),
      ],
    ]);
    const partial = new Map([...files].filter(([name]) => name !== notesName));
    const codeOf = (input: ReadonlyMap<string, string>) => {
      const result = parsePayload(input);
      return result.success ? null : result.error.code;
    };

    expect(codeOf(new Map([['other.txt', 'x']]))).toBe('not-sync-data');
    expect(codeOf(newer)).toBe('future-version');
    expect(codeOf(partial)).toBe('incomplete');
    expect(codeOf(twice)).toBe('malformed');
    expect(codeOf(new Map([...files, [META_FILE, '{not json']]))).toBe('malformed');
  });
});
