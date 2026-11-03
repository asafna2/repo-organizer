// T7.09: the injection can be turned off everywhere, per surface, and per page ("hide", like the
// "hide table" of BGSM); a missing anchor leaves a diagnostics record without any URL. Both live
// in storage.local under their own keys and survive bad stored values.
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { manualClock } from '@/shared/time/clock';
import type { GitHubPage } from './page-detect';
import {
  DEFAULT_INJECT_SETTINGS,
  DIAGNOSTICS_MAX,
  INJECT_DIAGNOSTICS_KEY,
  INJECT_SETTINGS_KEY,
  addDiagnostic,
  createInjectDiagnosticsStore,
  createInjectSettingsStore,
  isInjectionShown,
  parseInjectSettings,
  withPageHidden,
} from './inject-settings';

const STARS: GitHubPage = { kind: 'stars-tab', owner: 'example-user' };
const REPO: GitHubPage = {
  kind: 'repo-page',
  owner: 'example-org',
  repo: 'toolkit',
  fullName: 'example-org/toolkit',
};

describe('isInjectionShown', () => {
  it('shows every surface by default and nothing on other pages', () => {
    expect(isInjectionShown(DEFAULT_INJECT_SETTINGS, STARS)).toBe(true);
    expect(isInjectionShown(DEFAULT_INJECT_SETTINGS, REPO)).toBe(true);
    expect(isInjectionShown(DEFAULT_INJECT_SETTINGS, { kind: 'other' })).toBe(false);
  });

  it('hides everything when off, a surface when it is off, and a hidden page', () => {
    const off = { ...DEFAULT_INJECT_SETTINGS, enabled: false };
    const noRepoPages = {
      ...DEFAULT_INJECT_SETTINGS,
      surfaces: { ...DEFAULT_INJECT_SETTINGS.surfaces, 'repo-page': false },
    };
    const hidden = withPageHidden(DEFAULT_INJECT_SETTINGS, 'repo:example-org/toolkit', true);

    expect(isInjectionShown(off, STARS)).toBe(false);
    expect(isInjectionShown(noRepoPages, REPO)).toBe(false);
    expect(isInjectionShown(noRepoPages, STARS)).toBe(true);
    expect(isInjectionShown(hidden, REPO)).toBe(false);
    expect(isInjectionShown(hidden, STARS)).toBe(true);
  });
});

describe('withPageHidden', () => {
  it('adds a page once, shows it again, and never changes its input', () => {
    const once = withPageHidden(DEFAULT_INJECT_SETTINGS, 'owner:example-org', true);
    const twice = withPageHidden(once, 'owner:example-org', true);
    const shown = withPageHidden(twice, 'owner:example-org', false);

    expect(twice.hiddenPages).toEqual(['owner:example-org']);
    expect(shown.hiddenPages).toEqual([]);
    expect(DEFAULT_INJECT_SETTINGS.hiddenPages).toEqual([]);
  });

  it('keeps the newest 200 hidden pages', () => {
    const many = Array.from({ length: 201 }, (_, index) => `owner:example-${String(index)}`).reduce(
      (settings, key) => withPageHidden(settings, key, true),
      DEFAULT_INJECT_SETTINGS,
    );

    expect(many.hiddenPages).toHaveLength(200);
    expect(many.hiddenPages[0]).toBe('owner:example-1');
    expect(many.hiddenPages.at(-1)).toBe('owner:example-200');
  });
});

describe('parseInjectSettings', () => {
  it('gives the defaults for nothing stored and keeps every valid field', () => {
    expect(parseInjectSettings(undefined)).toEqual(DEFAULT_INJECT_SETTINGS);
    expect(
      parseInjectSettings({
        enabled: false,
        surfaces: { 'stars-tab': false },
        hiddenPages: ['repo:example-org/toolkit', 'javascript:alert(1)', 7],
        extra: 'dropped',
      }),
    ).toEqual({
      enabled: false,
      surfaces: { ...DEFAULT_INJECT_SETTINGS.surfaces, 'stars-tab': false },
      hiddenPages: ['repo:example-org/toolkit'],
    });
  });

  it.each([null, 'on', [], { enabled: 'yes', surfaces: 1, hiddenPages: 'x' }])(
    'falls back to the defaults for %j',
    (raw) => {
      expect(parseInjectSettings(raw)).toEqual(DEFAULT_INJECT_SETTINGS);
    },
  );
});

describe('createInjectSettingsStore', () => {
  it('loads the defaults, then saves changes and page hides under inject.v1', async () => {
    const store = createInjectSettingsStore();

    expect(await store.load()).toEqual(DEFAULT_INJECT_SETTINGS);
    await store.save({ enabled: false, surfaces: { 'owner-page': false } });
    const hidden = await store.setPageHidden('stars:example-user', true);

    expect(hidden).toEqual({
      enabled: false,
      surfaces: { ...DEFAULT_INJECT_SETTINGS.surfaces, 'owner-page': false },
      hiddenPages: ['stars:example-user'],
    });
    expect((await fakeBrowser.storage.local.get(INJECT_SETTINGS_KEY))[INJECT_SETTINGS_KEY]).toEqual(
      hidden,
    );
  });

  it('reads a broken stored record as the defaults', async () => {
    await fakeBrowser.storage.local.set({ [INJECT_SETTINGS_KEY]: 'broken' });

    expect(await createInjectSettingsStore().load()).toEqual(DEFAULT_INJECT_SETTINGS);
  });
});

describe('the diagnostics of the injection', () => {
  const report = { surface: 'stars-tab', reason: 'missing-anchor', anchor: 'repo-cards' } as const;

  it('counts repeats of one problem in one record and keeps the newest problems', () => {
    const first = addDiagnostic([], report, '2026-11-03T10:00:00.000Z');
    const again = addDiagnostic(first, report, '2026-11-03T11:00:00.000Z');

    expect(again).toEqual([
      {
        ...report,
        count: 2,
        firstAt: '2026-11-03T10:00:00.000Z',
        lastAt: '2026-11-03T11:00:00.000Z',
      },
    ]);
    expect(first[0]?.count).toBe(1);
  });

  it(`keeps at most ${String(DIAGNOSTICS_MAX)} records, the latest seen`, () => {
    const anchors = ['repo-cards', 'repo-title', 'main', 'html-color-mode'] as const;
    const surfaces = ['stars-tab', 'repos-tab', 'repo-page', 'owner-page', 'any'] as const;
    const reports = surfaces.flatMap((surface) =>
      anchors.flatMap((anchor) => [
        { surface, anchor, reason: 'missing-anchor' as const },
        { surface, anchor, reason: 'missing-color-mode' as const },
      ]),
    );
    const list = reports.reduce(
      (records, next, index) => addDiagnostic(records, next, new Date(index * 1000).toISOString()),
      addDiagnostic([], report, '1970-01-01T00:00:00.000Z'),
    );

    expect(list).toHaveLength(DIAGNOSTICS_MAX);
    expect(list.at(-1)).toMatchObject({ surface: 'any', anchor: 'html-color-mode' });
  });

  it('stores the records under inject.diagnostics with the clock time, and clears them', async () => {
    const store = createInjectDiagnosticsStore({
      clock: manualClock(Date.parse('2026-11-03T09:00:00Z')),
    });

    await store.record(report);
    expect(await store.list()).toEqual([
      {
        ...report,
        count: 1,
        firstAt: '2026-11-03T09:00:00.000Z',
        lastAt: '2026-11-03T09:00:00.000Z',
      },
    ]);
    expect(Object.keys(await fakeBrowser.storage.local.get(INJECT_DIAGNOSTICS_KEY))).toEqual([
      INJECT_DIAGNOSTICS_KEY,
    ]);
    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it('drops stored records that fail validation', async () => {
    await fakeBrowser.storage.local.set({
      [INJECT_DIAGNOSTICS_KEY]: [{ surface: 'x', url: 'https://github.com/a/b' }],
    });

    expect(await createInjectDiagnosticsStore().list()).toEqual([]);
  });
});
