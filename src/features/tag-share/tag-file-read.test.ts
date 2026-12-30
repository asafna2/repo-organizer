import { describe, expect, it } from 'vitest';
import { readTagFile } from './tag-file-read';
import { TAG_FILE_FORMAT, TAG_FILE_LIMITS, TAG_FILE_VERSION } from './tag-file-schema';

const VALID = {
  format: TAG_FILE_FORMAT,
  schemaVersion: TAG_FILE_VERSION,
  exportedAt: '2026-12-30T10:00:00.000Z',
  tag: { name: 'AI Game Studio', color: null },
  repos: [{ name: 'ollama/ollama' }],
};

const fileOf = (text: string) => new File([text], 'tag.json', { type: 'application/json' });

describe('readTagFile', () => {
  it('reads a tag file', async () => {
    expect(await readTagFile(fileOf(JSON.stringify(VALID)))).toEqual({
      success: true,
      data: VALID,
    });
  });

  it('says why a file cannot be read: too large, not JSON, the full export, not valid', async () => {
    const huge = { size: TAG_FILE_LIMITS.bytes + 1, text: () => Promise.resolve('{}') };
    expect(await readTagFile(huge)).toEqual({ success: false, error: 'too-large' });
    expect(await readTagFile(fileOf('{ nope'))).toEqual({ success: false, error: 'not-json' });
    const full = JSON.stringify({ format: 'repo-organizer-export', schemaVersion: 2 });
    expect(await readTagFile(fileOf(full))).toEqual({ success: false, error: 'full-export' });
    const bad = JSON.stringify({ ...VALID, repos: [{ name: 'not a name' }] });
    expect(await readTagFile(fileOf(bad))).toEqual({ success: false, error: 'invalid' });
  });

  it('says so when the browser cannot read the file', async () => {
    const broken = { size: 10, text: () => Promise.reject(new Error('gone')) };
    expect(await readTagFile(broken)).toEqual({ success: false, error: 'unreadable' });
  });
});
