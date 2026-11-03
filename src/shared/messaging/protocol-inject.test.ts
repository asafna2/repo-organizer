import { describe, expect, it } from 'vitest';
import {
  annotationSummarySchema,
  injectMessages,
  injectSettingsSchema,
  pageKeySchema,
} from './protocol-inject';

const SUMMARY = {
  fullName: 'example-org/toolkit',
  repoId: 10,
  sources: { starred: true, owned: false, saved: false },
  starredAt: '2026-10-30T12:00:00Z',
  tags: [],
  notePreview: null,
  dueAt: null,
  linkCount: 2,
};

describe('the inject messages (Phase 7)', () => {
  it('give a badge summary no room for link URLs or titles (T7.15)', () => {
    expect(annotationSummarySchema.safeParse(SUMMARY).success).toBe(true);
    expect(
      annotationSummarySchema.safeParse({ ...SUMMARY, links: [{ url: 'https://x.test' }] }).success,
    ).toBe(false);
    expect(annotationSummarySchema.safeParse({ ...SUMMARY, linkCount: 51 }).success).toBe(false);
    expect(
      annotationSummarySchema.safeParse({ ...SUMMARY, notePreview: 'x'.repeat(141) }).success,
    ).toBe(false);
  });

  it('come from the content script, and only dashboard/open from extension pages too', () => {
    for (const [type, definition] of Object.entries(injectMessages)) {
      expect(definition.senders, type).toContain('github-content');
    }
    expect(injectMessages['dashboard/open'].senders).toEqual(['github-content', 'extension-page']);
  });

  it('take 1 to 200 names per annotations/byFullNames', () => {
    const { request } = injectMessages['annotations/byFullNames'];
    const names = (count: number) => Array.from({ length: count }, (_, i) => `o/r${String(i)}`);

    expect(request.safeParse({ fullNames: names(200) }).success).toBe(true);
    expect(request.safeParse({ fullNames: [] }).success).toBe(false);
    expect(request.safeParse({ fullNames: names(201) }).success).toBe(false);
  });

  it('keep page keys to the four surfaces and settings to their shape', () => {
    expect(pageKeySchema.safeParse('repo:example-org/toolkit').success).toBe(true);
    expect(pageKeySchema.safeParse('stars:example-user').success).toBe(true);
    expect(pageKeySchema.safeParse('repo:https://example.test').success).toBe(false);
    expect(pageKeySchema.safeParse('settings:x').success).toBe(false);
    expect(
      injectSettingsSchema.safeParse({
        enabled: true,
        surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': false, 'owner-page': true },
        hiddenPages: ['owner:example-org'],
      }).success,
    ).toBe(true);
  });

  it('take a diagnostic report without any URL', () => {
    const { request } = injectMessages['inject/diagnostic'];

    expect(
      request.safeParse({ surface: 'stars-tab', reason: 'missing-anchor', anchor: 'repo-cards' })
        .success,
    ).toBe(true);
    expect(
      request.safeParse({
        surface: 'stars-tab',
        reason: 'missing-anchor',
        anchor: 'repo-cards',
        url: 'https://github.com/example-org/private-name',
      }).success,
    ).toBe(false);
  });
});
