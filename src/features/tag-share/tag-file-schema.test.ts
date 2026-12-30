import { describe, expect, it } from 'vitest';
import {
  TAG_FILE_FORMAT,
  TAG_FILE_LIMITS,
  TAG_FILE_VERSION,
  isRepoName,
  parseTagFile,
  type TagFile,
} from './tag-file-schema';

function file(overrides: Partial<TagFile> = {}): TagFile {
  return {
    format: TAG_FILE_FORMAT,
    schemaVersion: TAG_FILE_VERSION,
    exportedAt: '2026-12-30T10:00:00.000Z',
    tag: { name: 'AI Game Studio', color: null },
    repos: [
      {
        name: 'godotengine/godot',
        note: 'Our engine.',
        links: [{ url: 'https://docs.godotengine.org/en/stable/', title: 'Godot docs' }],
      },
      { name: 'ollama/ollama' },
    ],
    ...overrides,
  };
}

describe('the tag file', () => {
  it('reads a file as the export writes it', () => {
    expect(parseTagFile(file())).toEqual({ success: true, data: file() });
  });

  it('refuses another format, a newer version and fields it does not know', () => {
    expect(parseTagFile({ ...file(), format: 'repo-organizer-export' })).toEqual({
      success: false,
      error: 'full-export',
    });
    expect(parseTagFile({ ...file(), format: 'something' })).toEqual({
      success: false,
      error: 'not-tag-file',
    });
    expect(parseTagFile({ ...file(), schemaVersion: 2 })).toEqual({
      success: false,
      error: 'newer',
    });
    expect(parseTagFile({ ...file(), extra: true }).success).toBe(false);
    expect(parseTagFile({ ...file(), repos: [{ name: 'a/b', stars: 3 }] }).success).toBe(false);
    expect(parseTagFile(null)).toEqual({ success: false, error: 'not-tag-file' });
  });

  it('takes only repository names as GitHub gives them', () => {
    for (const name of ['octo/hello-world', 'a/b', 'my_org/repo.js', 'x-1/.github']) {
      expect(isRepoName(name)).toBe(true);
    }
    const bad = ['octo', 'octo/a/b', ' octo/a', 'octo/..', 'octo/.', '../x', 'o c/a', 'אב/גד'];
    for (const name of bad) {
      expect(isRepoName(name)).toBe(false);
    }
    expect(isRepoName(`${'a'.repeat(40)}/x`)).toBe(false);
    expect(parseTagFile(file({ repos: [{ name: 'octo/a/b' }] })).success).toBe(false);
  });

  it('refuses a repository twice, in any case', () => {
    const repos = [{ name: 'Octo/Repo' }, { name: 'octo/repo' }];
    expect(parseTagFile(file({ repos })).success).toBe(false);
  });

  it('takes only web links without a user name', () => {
    const linked = (url: string) =>
      parseTagFile(file({ repos: [{ name: 'a/b', links: [{ url, title: '' }] }] })).success;
    expect(linked('https://example.com/docs')).toBe(true);
    expect(linked('javascript:alert(1)')).toBe(false);
    expect(linked('file:///etc/passwd')).toBe(false);
    expect(linked('https://user:secret@example.com/')).toBe(false);
    expect(linked(`https://example.com/${'a'.repeat(2048)}`)).toBe(false);
  });

  it('keeps the limits of the library: name, note, links and repositories', () => {
    const tag = { name: 'x'.repeat(41), color: null };
    expect(parseTagFile(file({ tag })).success).toBe(false);
    expect(parseTagFile(file({ tag: { name: '   ', color: null } })).success).toBe(false);
    const note = 'n'.repeat(20_001);
    expect(parseTagFile(file({ repos: [{ name: 'a/b', note }] })).success).toBe(false);
    const links = Array.from({ length: 51 }, (_, index) => ({
      url: `https://example.com/${String(index)}`,
      title: '',
    }));
    expect(parseTagFile(file({ repos: [{ name: 'a/b', links }] })).success).toBe(false);
    const title = 't'.repeat(201);
    const long = [{ url: 'https://example.com/', title }];
    expect(parseTagFile(file({ repos: [{ name: 'a/b', links: long }] })).success).toBe(false);
    const many = Array.from({ length: TAG_FILE_LIMITS.repos + 1 }, (_, index) => ({
      name: `o/r${String(index)}`,
    }));
    expect(parseTagFile(file({ repos: many })).success).toBe(false);
    expect(parseTagFile(file({ repos: [] })).success).toBe(false);
  });

  it('takes a tag color of the library, or none', () => {
    expect(parseTagFile(file({ tag: { name: 'x', color: 'mint' } })).success).toBe(true);
    expect(parseTagFile({ ...file(), tag: { name: 'x', color: 'teal' } }).success).toBe(false);
    expect(parseTagFile(file({ tag: { name: 'x' } })).success).toBe(true);
  });
});

describe('the tag name of a file (security review L7)', () => {
  it('comes out as the library would keep it, without bidi or control characters', () => {
    const parsed = parseTagFile({
      format: 'repo-organizer-tag',
      schemaVersion: 1,
      exportedAt: '2026-12-30T10:00:00.000Z',
      tag: { name: '\u202Eabc\u0007  game ' },
      repos: [{ name: 'acme/open' }],
    });

    expect(parsed.success && parsed.data.tag.name).toBe('abc game');
  });
});
