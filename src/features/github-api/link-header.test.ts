import { describe, expect, it } from 'vitest';
import { linkUrl, parseLinkHeader } from './link-header';

const API = 'https://api.example.test';
const NEXT = `${API}/user/starred?sort=created&direction=desc&per_page=100&page=2`;
const LAST = `${API}/user/starred?sort=created&direction=desc&per_page=100&page=50`;
const FIRST = `${API}/user/starred?sort=created&direction=desc&per_page=100&page=1`;
const PREV = `${API}/user/starred?sort=created&direction=desc&per_page=100&page=3`;

describe('parseLinkHeader', () => {
  it('skips a header longer than 8 KB instead of parsing it (security review L4)', () => {
    const long = `<https://api.example.test/items?page=2&pad=${'x'.repeat(8200)}>; rel="next"`;

    expect(parseLinkHeader(long)).toEqual({});
  });

  it('reads the next and last pages from a GitHub Link header', () => {
    const header = `<${NEXT}>; rel="next", <${LAST}>; rel="last"`;

    expect(parseLinkHeader(header)).toEqual({ next: NEXT, last: LAST });
    expect(linkUrl(header, 'next')).toBe(NEXT);
    expect(linkUrl(header, 'last')).toBe(LAST);
  });

  it('reads prev and first on a middle page', () => {
    const header = `<${PREV}>; rel="prev", <${NEXT}>; rel="next", <${LAST}>; rel="last", <${FIRST}>; rel="first"`;

    expect(parseLinkHeader(header)).toEqual({ prev: PREV, next: NEXT, last: LAST, first: FIRST });
  });

  it('has no next page on the last page', () => {
    const header = `<${FIRST}>; rel="first", <${PREV}>; rel="prev"`;

    expect(linkUrl(header, 'next')).toBeNull();
  });

  it.each([null, undefined, '', '   '])('treats an absent header (%j) as no links', (header) => {
    expect(parseLinkHeader(header)).toEqual({});
    expect(linkUrl(header, 'next')).toBeNull();
  });

  it('accepts an unquoted rel, extra parameters and several relation types in one value', () => {
    const header = `<${NEXT}>; title="Next page"; rel=next, <${LAST}>; rel="last  end"`;

    expect(parseLinkHeader(header)).toEqual({ next: NEXT, last: LAST, end: LAST });
  });

  it('matches relation types without regard to case', () => {
    expect(linkUrl(`<${NEXT}>; REL="Next"`, 'next')).toBe(NEXT);
  });

  it('ignores values without a URL in angle brackets or without a rel parameter', () => {
    const header = `${NEXT}; rel="next", <${LAST}>; title="no rel", <>; rel="first", <${PREV}>; rel="prev"`;

    expect(parseLinkHeader(header)).toEqual({ prev: PREV });
  });

  it('keeps the first URL when a relation type appears twice', () => {
    const header = `<${NEXT}>; rel="next", <${LAST}>; rel="next"`;

    expect(linkUrl(header, 'next')).toBe(NEXT);
  });
});
