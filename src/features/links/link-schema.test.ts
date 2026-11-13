import { describe, expect, it } from 'vitest';
import type { Link } from '@/shared/db/types';
import {
  LINK_TITLE_MAX,
  LINK_URL_MAX,
  linkHost,
  linkInputSchema,
  linkRecordSchema,
  normalizeLinkTitle,
  normalizeLinkUrl,
  openableLinkUrl,
  sentLinkTitle,
  titleAddress,
} from './link-schema';

const refused = (issue: string) => ({ success: false, error: issue });

describe('normalizeLinkUrl: normalization', () => {
  it.each([
    ['example.com/x', 'https://example.com/x'],
    ['  https://Example.COM/Path?q=1#part  ', 'https://example.com/Path?q=1#part'],
    ['HTTP://EXAMPLE.COM', 'http://example.com/'],
    ['drive.google.com/file/d/abc/view', 'https://drive.google.com/file/d/abc/view'],
    ['localhost:3000/docs', 'https://localhost:3000/docs'],
    ['//example.com/x', 'https://example.com/x'],
  ])('%s becomes %s', (input, normalized) => {
    expect(normalizeLinkUrl(input)).toEqual({ success: true, data: normalized });
  });
});

describe('normalizeLinkUrl: refused input (R21)', () => {
  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    '   javascript:alert(1)',
    '\n\tJaVaScRiPt:alert(1)',
    'data:text/html,<p>x</p>',
    'DATA:text/html;base64,PHA+',
    'file:///etc/hosts',
    'chrome://settings',
    'blob:https://example.com/0f0e',
    'about:blank',
    '  ABOUT:blank',
    'chrome-extension://abcdef/page.html',
    'mailto:someone@example.com',
  ])('refuses the scheme of %s', (input) => {
    expect(normalizeLinkUrl(input)).toEqual(refused('scheme'));
  });

  it('refuses a scheme split by a tab, which the URL parser would join', () => {
    expect(normalizeLinkUrl('java\tscript:alert(1)').success).toBe(false);
  });

  it('refuses a user name or a password in the URL', () => {
    expect(normalizeLinkUrl('https://user:secret@example.com/')).toEqual(refused('credentials'));
    expect(normalizeLinkUrl('https://user@example.com/')).toEqual(refused('credentials'));
  });

  it('refuses empty and unreadable input', () => {
    expect(normalizeLinkUrl('')).toEqual(refused('empty'));
    expect(normalizeLinkUrl('  \t ')).toEqual(refused('empty'));
    expect(normalizeLinkUrl('https://')).toEqual(refused('invalid'));
    expect(normalizeLinkUrl('http://exa mple.com')).toEqual(refused('invalid'));
  });

  it(`accepts ${String(LINK_URL_MAX)} characters after normalization and refuses more`, () => {
    const base = 'https://example.com/';
    const longest = `${base}${'a'.repeat(LINK_URL_MAX - base.length)}`;

    expect(LINK_URL_MAX).toBe(2048);
    expect(normalizeLinkUrl(longest)).toEqual({ success: true, data: longest });
    expect(normalizeLinkUrl(`${longest}a`)).toEqual(refused('too-long'));
  });
});

describe('normalizeLinkTitle', () => {
  it('trims the title and keeps single spaces', () => {
    expect(normalizeLinkTitle('  Market   research\n2026 ', 'https://example.com/')).toEqual({
      success: true,
      data: 'Market research 2026',
    });
  });

  it('uses the hostname for an empty or missing title', () => {
    const url = 'https://drive.google.com/file/d/abc';

    expect(normalizeLinkTitle('', url)).toEqual({ success: true, data: 'drive.google.com' });
    expect(normalizeLinkTitle(undefined, url)).toEqual({ success: true, data: 'drive.google.com' });
  });

  it(`accepts ${String(LINK_TITLE_MAX)} characters and refuses more`, () => {
    expect(normalizeLinkTitle('ת'.repeat(200), 'https://example.com/').success).toBe(true);
    expect(normalizeLinkTitle('x'.repeat(201), 'https://example.com/')).toEqual(
      refused('title-too-long'),
    );
  });

  // Review M6: control characters and bidi overrides would reorder or hide the text around them.
  it('drops control characters and bidi controls from the title', () => {
    expect(normalizeLinkTitle('‮Spec\u0000 ⁦draft⁩\u0007', 'https://example.com/')).toEqual({
      success: true,
      data: 'Spec draft',
    });
  });
});

describe('normalizeLinkUrl: hosts (review L9)', () => {
  it('stores an international domain name in its punycode form', () => {
    expect(normalizeLinkUrl('https://bücher.example/x')).toEqual({
      success: true,
      data: 'https://xn--bcher-kva.example/x',
    });
  });

  it('refuses control characters and bidi controls in the host', () => {
    for (const host of ['exa\u0000mple.com', 'exa\u0001mple.com', 'exa‮mple.com']) {
      expect(normalizeLinkUrl(`https://${host}/`)).toEqual(refused('invalid'));
    }
  });
});

describe('linkHost', () => {
  it('is the hostname only, never the path or the query', () => {
    expect(linkHost('https://docs.example.com/secret/path?token=abc')).toBe('docs.example.com');
    expect(linkHost('not a url')).toBe('');
  });
});

describe('linkInputSchema (the Zod boundary for UI, import and messages)', () => {
  it('normalizes the URL and the title', () => {
    expect(linkInputSchema.parse({ url: 'example.com/doc', title: ' ' })).toEqual({
      url: 'https://example.com/doc',
      title: 'example.com',
    });
  });

  it('refuses a title over 200 characters on the title path', () => {
    const parsed = linkInputSchema.safeParse({ url: 'example.com', title: 'x'.repeat(201) });

    expect(parsed.error?.issues[0]).toMatchObject({ message: 'title-too-long', path: ['title'] });
  });

  it('refuses a forbidden scheme with the issue as the message', () => {
    const parsed = linkInputSchema.safeParse({ url: ' JavaScript:alert(1)' });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe('scheme');
  });
});

describe('linkRecordSchema', () => {
  const record: Link = {
    id: 'link-1',
    repoId: 1001,
    folderId: null,
    url: 'https://example.com/',
    title: 'example.com',
    position: 1024,
    createdAt: '2026-11-03T10:00:00.000Z',
    updatedAt: '2026-11-03T10:00:00.000Z',
    deletedAt: null,
    deviceId: 'device-test',
  };

  it('accepts a link owned by a repository or by a folder', () => {
    expect(linkRecordSchema.parse(record)).toEqual(record);
    expect(
      linkRecordSchema.safeParse({ ...record, repoId: null, folderId: 'folder-1' }).success,
    ).toBe(true);
  });

  it.each([
    ['two owners', { folderId: 'folder-1' }],
    ['no owner', { repoId: null }],
    ['a URL that is not normalized', { url: 'example.com' }],
    ['a forbidden scheme', { url: 'javascript:alert(1)' }],
    ['an empty title', { title: '' }],
    ['a title over 200 characters', { title: 'x'.repeat(201) }],
  ])('refuses %s', (_label, patch) => {
    expect(linkRecordSchema.safeParse({ ...record, ...patch }).success).toBe(false);
  });

  it('cleans a stored title the way the store does (review M6), and refuses an invisible one', () => {
    expect(linkRecordSchema.parse({ ...record, title: ' Spec\n‮draft ' })).toEqual({
      ...record,
      title: 'Spec draft',
    });
    expect(linkRecordSchema.safeParse({ ...record, title: '‮\u0000' }).success).toBe(false);
  });
});

// The user's feedback (2026-11-12): the popup shows a repository's links as they are stored, so
// only an http or https address becomes a link there; anything else stays text. Nothing is added:
// a bare `example.com` is not blessed with a scheme here.
describe('openableLinkUrl', () => {
  it.each([
    ['https://example.com/doc?q=1#part', 'https://example.com/doc?q=1#part'],
    ['http://example.com', 'http://example.com/'],
    ['HTTPS://Example.COM/Path', 'https://example.com/Path'],
  ])('opens %s as %s', (url, href) => {
    expect(openableLinkUrl(url)).toBe(href);
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<p>hi</p>',
    'ftp://example.com/file',
    'chrome://settings',
    'file:///C:/notes.txt',
    'example.com/doc',
    'not a link',
    '',
    // Code review P-L4: a user name or a password could make the text lie about the host.
    'https://user:pw@example.com/',
    'https://github.com@evil.example/',
    'http://user@example.com/doc',
  ])('keeps %s as text', (url) => {
    expect(openableLinkUrl(url)).toBeNull();
  });
});

// Security review M2 (D60): Chrome names a page without a title by its address, query and all (a
// raw file opened with `?token=`), and a capture keeps the tab's title, so a title can be the URL
// with its path and query. What leaves the background for a github.com page never carries one.
describe('titleAddress', () => {
  it.each([
    [
      'raw.example.test/o/r/main/x.md?token=SECRET',
      'https://raw.example.test/o/r/main/x.md?token=SECRET',
    ],
    [
      'https://drive.example.test/file/d/PRIVATE/view',
      'https://drive.example.test/file/d/PRIVATE/view',
    ],
    ['  http://docs.example.test/?q=1  ', 'http://docs.example.test/?q=1'],
    ['docs.example.test/#part', 'https://docs.example.test/#part'],
    ['localhost:3000/admin', 'https://localhost:3000/admin'],
    ['https://user:secret@example.test/', 'https://user:secret@example.test/'],
    ['example.test/my file.txt', 'https://example.test/my%20file.txt'],
  ])('reads %s as an address with more than a host', (title, href) => {
    expect(titleAddress(title)?.href).toBe(href);
  });

  it.each([
    'Docs',
    'Research chat',
    'v2/notes',
    'Part 1/2',
    'docs.example.test',
    'https://docs.example.test/',
    'mailto:someone@example.test',
    'javascript:alert(1)',
    '',
  ])('reads %s as text', (title) => {
    expect(titleAddress(title)).toBeNull();
  });
});

describe('sentLinkTitle', () => {
  it('sends the host for a title that is an address, and every other title as it is', () => {
    expect(sentLinkTitle('raw.example.test/o/r/x.md?token=SECRET', 'raw.example.test')).toBe(
      'raw.example.test',
    );
    expect(sentLinkTitle('Spec v2', 'drive.example.test')).toBe('Spec v2');
    expect(sentLinkTitle('docs.example.test', 'docs.example.test')).toBe('docs.example.test');
  });

  it('sends no title when the host would not fit one (a link title has 200 characters)', () => {
    const host = `${'a'.repeat(240)}.test`;

    expect(sentLinkTitle(`${host}/x?token=SECRET`, host)).toBe('');
    expect(LINK_TITLE_MAX).toBe(200);
  });
});
