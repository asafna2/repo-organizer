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

  // Security review L3: a page learns whether it is hidden itself, never which other pages are,
  // and a hide names the page the content script rendered.
  it('tell a page only whether it is hidden, and take the key of the page to hide', () => {
    const context = injectMessages['inject/context'].response;
    const view = {
      viewerLogin: 'example-user',
      locale: 'en',
      enabled: true,
      surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
      hiddenHere: false,
    };
    const hide = injectMessages['inject/hidePage'];

    expect(context.safeParse(view).success).toBe(true);
    expect(context.safeParse({ ...view, hiddenPages: ['owner:example-org'] }).success).toBe(false);
    expect(hide.request.safeParse({ hidden: true, pageKey: 'stars:example-user' }).success).toBe(
      true,
    );
    expect(hide.request.safeParse({ hidden: true }).success).toBe(false);
    expect(hide.request.safeParse({ hidden: true, pageKey: 'https://x.test' }).success).toBe(false);
    expect(hide.response.safeParse({ hiddenHere: true }).success).toBe(true);
    expect(
      hide.response.safeParse({ hiddenHere: true, hiddenPages: ['repo:example-org/toolkit'] })
        .success,
    ).toBe(false);
  });

  // Security review M-2: a github.com page adds one tag at a time and never names a whole set.
  it('let annotations/update add one tag, and never replace the tag set', () => {
    const { request } = injectMessages['annotations/update'];
    const fullName = 'example-org/toolkit';

    expect(request.safeParse({ fullName, addTagId: 'tag-1' }).success).toBe(true);
    expect(request.safeParse({ fullName, note: 'A note' }).success).toBe(true);
    expect(request.safeParse({ fullName, tagIds: [] }).success).toBe(false);
    expect(request.safeParse({ fullName, tagIds: ['tag-1'] }).success).toBe(false);
    expect(request.safeParse({ fullName }).success).toBe(false);
  });

  // D59 (try-out 2026-11-12): the closed panel shows the folders and tags at once and says that
  // there is a note, never the note: the answer has no room for its text.
  it('give the library state folders, tags and a note flag, never the note', () => {
    const { response } = injectMessages['annotations/state'];
    const state = {
      inLibrary: true,
      fork: null,
      upstreamFork: null,
      folders: [{ id: 'folder-1', name: 'Research' }],
      tags: [{ id: 'tag-1', name: 'self-hosted', color: 'mint' }],
      hasNote: true,
    };
    const folders = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ id: `f-${String(i)}`, name: 'Folder' }));

    expect(response.safeParse(state).success).toBe(true);
    expect(response.safeParse({ ...state, note: 'A private note' }).success).toBe(false);
    expect(response.safeParse({ ...state, notePreview: 'A private' }).success).toBe(false);
    expect(response.safeParse({ ...state, hasNote: undefined }).success).toBe(false);
    expect(response.safeParse({ ...state, folders: folders(50) }).success).toBe(true);
    expect(response.safeParse({ ...state, folders: folders(51) }).success).toBe(false);
    expect(
      response.safeParse({ ...state, folders: [{ id: 'f', name: 'x'.repeat(101) }] }).success,
    ).toBe(false);
    expect(
      response.safeParse({ ...state, folders: [{ id: 'f', name: 'Research', parentId: null }] })
        .success,
    ).toBe(false);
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
