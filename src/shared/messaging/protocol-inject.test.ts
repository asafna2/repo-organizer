import { describe, expect, it } from 'vitest';
import { FOLDER_NAME_MAX } from '@/features/folders/folder-name';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import {
  SUMMARY_ITEMS_MAX,
  SUMMARY_LINKS_MAX,
  SUMMARY_NOTE_MAX,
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

  // D59 (try-out 2026-11-12) and security review R5-M1: the closed head shows at most four folders
  // and tags and says how many more there are; the answer has room for nothing more: no other
  // name, and never the whole note (D60: only its start, below).
  it('give the library state a summary of what the head draws, and nothing more', () => {
    const { response } = injectMessages['annotations/state'];
    const summary = {
      items: [
        { kind: 'folder', id: 'folder-1', name: 'Research' },
        { kind: 'tag', id: 'tag-1', name: 'self-hosted', color: 'mint' },
      ],
      moreCount: 3,
      noteStart: null,
      noteCut: false,
      links: [],
      linkCount: 0,
    };
    const state = { inLibrary: true, fork: null, upstreamFork: null, summary };
    const tags = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        kind: 'tag',
        id: `t-${String(i)}`,
        name: 'x',
        color: null,
      }));
    const withSummary = (change: object) => ({ ...state, summary: { ...summary, ...change } });
    const long = { kind: 'folder', id: 'f', name: 'x'.repeat(USER_DATA_LIMITS.folderName + 1) };

    expect(response.safeParse(state).success).toBe(true);
    expect(response.safeParse({ ...state, inLibrary: false, summary: null }).success).toBe(true);
    expect(response.safeParse(withSummary({ items: tags(4) })).success).toBe(true);
    expect(response.safeParse(withSummary({ items: tags(5) })).success).toBe(false);
    expect(SUMMARY_ITEMS_MAX).toBe(4);
    expect(response.safeParse(withSummary({ moreNames: ['private'] })).success).toBe(false);
    expect(response.safeParse(withSummary({ note: 'A private note' })).success).toBe(false);
    expect(response.safeParse(withSummary({ items: [long] })).success).toBe(false);
    expect(response.safeParse({ ...state, notePreview: 'A private' }).success).toBe(false);
    expect(response.safeParse(withSummary({ hasNote: true })).success).toBe(false);
  });

  // D60 (2026-11-13, the user's choice B+D): the note row and the note card draw the first 500
  // characters of the note and up to three links of the page's repository, each by its id, host
  // and title. Security review M1: never a link's URL, path or query.
  it('give the note row the start of the note and three links, never a URL (D60)', () => {
    const { response } = injectMessages['annotations/state'];
    const link = (id: string) => ({ id, host: 'docs.example.test', title: 'Docs' });
    const summary = {
      items: [],
      moreCount: 0,
      noteStart: 'x'.repeat(SUMMARY_NOTE_MAX),
      noteCut: true,
      links: [link('l-1'), link('l-2'), link('l-3')],
      linkCount: 7,
    };
    const state = { inLibrary: true, fork: null, upstreamFork: null, summary };
    const withSummary = (change: object) => ({ ...state, summary: { ...summary, ...change } });
    const withLink = (change: object) => withSummary({ links: [{ ...link('l-1'), ...change }] });

    expect(SUMMARY_NOTE_MAX).toBe(500);
    expect(SUMMARY_LINKS_MAX).toBe(3);
    expect(response.safeParse(state).success).toBe(true);
    expect(response.safeParse(withSummary({ noteStart: null, noteCut: false })).success).toBe(true);
    expect(response.safeParse(withSummary({ noteStart: 'x'.repeat(501) })).success).toBe(false);
    expect(response.safeParse(withSummary({ noteStart: '' })).success).toBe(false);
    expect(response.safeParse(withSummary({ links: [link('a'), ...summary.links] })).success).toBe(
      false,
    );
    expect(response.safeParse(withLink({ url: 'https://docs.example.test/a?b=c' })).success).toBe(
      false,
    );
    expect(response.safeParse(withLink({ path: '/private/path' })).success).toBe(false);
    for (const host of ['docs.example.test/private', 'docs.example.test?share=1', 'a b']) {
      expect(response.safeParse(withLink({ host })).success, host).toBe(false);
    }
    expect(response.safeParse(withLink({ host: '[::1]' })).success).toBe(true);
    expect(response.safeParse(withLink({ title: 'x'.repeat(201) })).success).toBe(false);
    expect(response.safeParse(withSummary({ linkCount: 51 })).success).toBe(false);
  });

  // D63: an own fork shows its original's tags after its own. The badges and the panel's details
  // carry them with the original's name; the head only those it draws, in the places its own
  // folders and tags leave. The original's page names the viewer's fork, for its link.
  it('give the badges and the details the original tags of a fork, by the original name (D63)', () => {
    const inherited = {
      from: 'example-org/tool',
      tags: [{ id: 't-1', name: 'React', color: 'sky' }],
    };
    const parse = (change: object) => annotationSummarySchema.safeParse({ ...SUMMARY, ...change });
    const detail = injectMessages['annotations/get'].response;

    expect(parse({ inherited }).success).toBe(true);
    expect(detail.safeParse({ annotation: { ...SUMMARY, inherited, note: null } }).success).toBe(
      true,
    );
    expect(parse({ inherited: { ...inherited, tags: [] } }).success).toBe(false);
    expect(parse({ inherited: { tags: inherited.tags } }).success).toBe(false);
    expect(parse({ inherited: { ...inherited, from: 'not a name' } }).success).toBe(false);
    expect(parse({ inherited: { ...inherited, note: 'A private note' } }).success).toBe(false);
  });

  it('give the head no more original tags than the places its own items leave (D63)', () => {
    const { response } = injectMessages['annotations/state'];
    const own = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        kind: 'tag',
        id: `o-${String(i)}`,
        name: 'x',
        color: null,
      }));
    const stateOf = (items: readonly object[], inherited: number) => ({
      inLibrary: true,
      fork: null,
      upstreamFork: null,
      summary: {
        items,
        moreCount: 0,
        noteStart: null,
        noteCut: false,
        links: [],
        linkCount: 0,
        inherited: {
          from: 'example-org/tool',
          tags: Array.from({ length: inherited }, (_, i) => ({
            id: `t-${String(i)}`,
            name: 'React',
            color: null,
          })),
        },
      },
    });

    expect(response.safeParse(stateOf(own(3), 1)).success).toBe(true);
    expect(response.safeParse(stateOf([], 4)).success).toBe(true);
    expect(response.safeParse(stateOf(own(3), 2)).success).toBe(false);
    expect(response.safeParse(stateOf([], 5)).success).toBe(false);
    expect(response.safeParse(stateOf([], 0)).success).toBe(false);
  });

  it('name the viewer fork on its original page by a repository name only (D63)', () => {
    const { response } = injectMessages['annotations/state'];
    const fork = { state: 'behind', aheadBy: 0, behindBy: 12 };
    const out = { inLibrary: false, fork: null, summary: null };
    const named = (change: object) => ({ ...out, upstreamFork: { ...fork, ...change } });

    expect(response.safeParse({ ...out, upstreamFork: fork }).success).toBe(true);
    expect(response.safeParse(named({ fullName: 'example-user/tool' })).success).toBe(true);
    const shapes = ['example-user/..', 'example-user/.', 'example-user/tool\uD800', 'a/b%2F'];
    for (const fullName of ['https://example.test/x', 'example-user', 'a b/c', '', ...shapes]) {
      expect(response.safeParse(named({ fullName })).success, fullName).toBe(false);
    }
    expect(response.safeParse(named({ url: 'https://github.com/example-user/tool' })).success).toBe(
      false,
    );
    expect(
      response.safeParse({
        ...out,
        fork: { ...fork, fullName: 'example-user/tool' },
        upstreamFork: null,
      }).success,
    ).toBe(false);
  });

  // Code review L7 (2026-11-12): the folder name limit of the store and of the messages is one.
  it('take the folder name limit of the folder store', () => {
    expect(USER_DATA_LIMITS.folderName).toBe(FOLDER_NAME_MAX);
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
