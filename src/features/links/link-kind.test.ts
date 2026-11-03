import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../../tests/msw/server';
import { LINK_KINDS, linkKind } from './link-kind';
import { normalizeLinkTitle, normalizeLinkUrl } from './link-schema';

describe('linkKind (D38: from the hostname only)', () => {
  it('knows every kind of FR-17', () => {
    expect(LINK_KINDS).toEqual([
      'drive',
      'claude',
      'chatgpt',
      'gemini',
      'perplexity',
      'github',
      'notion',
      'video',
      'site',
    ]);
  });

  it.each([
    ['https://drive.google.com/file/d/abc/view', 'drive'],
    ['https://docs.google.com/document/d/abc/edit', 'drive'],
    ['https://claude.ai/chat/abc', 'claude'],
    ['https://chatgpt.com/c/abc', 'chatgpt'],
    ['https://chat.openai.com/c/abc', 'chatgpt'],
    ['https://gemini.google.com/app/abc', 'gemini'],
    ['https://www.perplexity.ai/search/abc', 'perplexity'],
    ['https://github.com/example-org/example-repo', 'github'],
    ['https://gist.github.com/example-user/abc', 'github'],
    ['https://www.notion.so/example-page', 'notion'],
    ['https://example-team.notion.site/page', 'notion'],
    ['https://www.youtube.com/watch?v=abc', 'video'],
    ['https://youtu.be/abc', 'video'],
    ['https://vimeo.com/123', 'video'],
    ['https://www.loom.com/share/abc', 'video'],
  ])('%s is %s', (url, kind) => {
    expect(linkKind(url)).toBe(kind);
  });

  it.each([
    'https://example.com/',
    'https://mail.google.com/mail',
    'https://notgithub.com/x',
    'https://github.com.example.com/x',
    'https://claude.ai.example.net/',
    'not a url',
  ])('%s is a site', (url) => {
    expect(linkKind(url)).toBe('site');
  });

  it('matches the hostname without case', () => {
    expect(linkKind('https://DRIVE.Google.com/x')).toBe('drive');
  });

  it('never sends a request: every request fails here, and none is seen', () => {
    let requests: readonly string[] = [];
    server.use(
      http.all('*', ({ request }) => {
        requests = [...requests, request.url];
        return HttpResponse.error();
      }),
    );
    const urls = ['drive.google.com/x', 'claude.ai/chat/1', 'example.com/page', 'youtu.be/x'];

    const kinds = urls.map((url) => {
      const normalized = normalizeLinkUrl(url);
      const href = normalized.success ? normalized.data : '';
      normalizeLinkTitle('', href);
      return linkKind(href);
    });

    expect(kinds).toEqual(['drive', 'claude', 'site', 'video']);
    expect(requests).toEqual([]);
  });
});
