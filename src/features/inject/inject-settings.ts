// The injection's switches and diagnostics (T7.09, D26, PRD Phase 7 steps 7 and 8). The
// injection can be off everywhere, per surface, or per page ("hide", like BGSM's "hide table"):
// a hidden page is kept by its key (page-detect.ts pageKeyOf), the newest 200 of them. Both
// records live in storage.local under their own keys, `inject.v1` and `inject.diagnostics`,
// not inside `settings.v1` (a recorded deviation: the dashboard settings stay untouched). The
// content script never reads them itself: the background answers it (inject-handlers.ts).
// Storage is untrusted: a bad field falls back to its default, a bad diagnostic is dropped.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import {
  HIDDEN_PAGES_MAX,
  INJECT_SURFACES,
  injectDiagnosticSchema,
  pageKeySchema,
  type InjectDiagnosticReport,
  type InjectSettings,
  type InjectSurface,
} from '@/shared/messaging/protocol-inject';
import { systemClock, type Clock } from '@/shared/time/clock';
import { pageKeyOf, type GitHubPage } from './page-detect';

export const INJECT_SETTINGS_KEY = 'inject.v1';
export const INJECT_DIAGNOSTICS_KEY = 'inject.diagnostics';
export const DIAGNOSTICS_MAX = 20;

export const DEFAULT_INJECT_SETTINGS: InjectSettings = {
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenPages: [],
};

const diagnosticSchema = injectDiagnosticSchema.extend({
  count: z.number().int().positive(),
  firstAt: z.iso.datetime(),
  lastAt: z.iso.datetime(),
});
export type InjectDiagnostic = z.output<typeof diagnosticSchema>;

export interface InjectSettingsPatch {
  readonly enabled?: boolean;
  readonly surfaces?: Partial<Readonly<Record<InjectSurface, boolean>>>;
}

/** The part of `browser.storage.local` the stores use; tests may pass a failing one. */
export interface InjectStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface InjectStoreOptions {
  readonly storage?: InjectStorage;
  readonly logger?: Logger;
  readonly clock?: Clock;
}

export interface InjectSettingsStore {
  readonly load: () => Promise<InjectSettings>;
  readonly save: (patch: InjectSettingsPatch) => Promise<InjectSettings>;
  readonly setPageHidden: (pageKey: string, hidden: boolean) => Promise<InjectSettings>;
}

export interface InjectDiagnosticsStore {
  readonly list: () => Promise<readonly InjectDiagnostic[]>;
  readonly record: (report: InjectDiagnosticReport) => Promise<void>;
  readonly clear: () => Promise<void>;
}

function field(raw: unknown, key: string): unknown {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? (raw as Readonly<Record<string, unknown>>)[key]
    : undefined;
}

function flag(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback;
}

/** A stored record, each field on its own: a bad one gets its default, a bad page key leaves. */
export function parseInjectSettings(raw: unknown): InjectSettings {
  const surfaces = field(raw, 'surfaces');
  const pages = field(raw, 'hiddenPages');
  return {
    enabled: flag(field(raw, 'enabled'), DEFAULT_INJECT_SETTINGS.enabled),
    surfaces: {
      'stars-tab': flag(field(surfaces, 'stars-tab'), true),
      'repos-tab': flag(field(surfaces, 'repos-tab'), true),
      'repo-page': flag(field(surfaces, 'repo-page'), true),
      'owner-page': flag(field(surfaces, 'owner-page'), true),
    },
    hiddenPages: Array.isArray(pages)
      ? pages
          .filter((key): key is string => pageKeySchema.safeParse(key).success)
          .slice(-HIDDEN_PAGES_MAX)
      : [],
  };
}

function isSurface(kind: GitHubPage['kind']): kind is InjectSurface {
  return INJECT_SURFACES.some((surface) => surface === kind);
}

/** Whether anything may be injected on `page` under `settings`. */
export function isInjectionShown(settings: InjectSettings, page: GitHubPage): boolean {
  const key = pageKeyOf(page);
  return (
    settings.enabled &&
    isSurface(page.kind) &&
    settings.surfaces[page.kind] &&
    key !== null &&
    !settings.hiddenPages.includes(key)
  );
}

/** The settings with `pageKey` hidden (newest last, at most 200) or shown again. */
export function withPageHidden(
  settings: InjectSettings,
  pageKey: string,
  hidden: boolean,
): InjectSettings {
  const others = settings.hiddenPages.filter((key) => key !== pageKey);
  const hiddenPages = hidden ? [...others, pageKey].slice(-HIDDEN_PAGES_MAX) : others;
  return { ...settings, hiddenPages };
}

/** The list with `report` counted at `at`: one record per problem, the 20 latest seen. */
export function addDiagnostic(
  list: readonly InjectDiagnostic[],
  report: InjectDiagnosticReport,
  at: string,
): readonly InjectDiagnostic[] {
  const same = (entry: InjectDiagnostic) =>
    entry.surface === report.surface &&
    entry.reason === report.reason &&
    entry.anchor === report.anchor;
  const previous = list.find(same);
  const next: InjectDiagnostic = {
    ...report,
    count: (previous?.count ?? 0) + 1,
    firstAt: previous?.firstAt ?? at,
    lastAt: at,
  };
  return [...list.filter((entry) => !same(entry)), next].slice(-DIAGNOSTICS_MAX);
}

async function read(storage: InjectStorage, key: string, log: Logger): Promise<unknown> {
  try {
    return (await storage.get(key))[key];
  } catch {
    log.warn('An injection record could not be read; the defaults apply.', { key });
    return undefined;
  }
}

export function createInjectSettingsStore(options: InjectStoreOptions = {}): InjectSettingsStore {
  const storage = options.storage ?? browser.storage.local;
  const log = options.logger ?? sharedLogger;
  const load = async () => parseInjectSettings(await read(storage, INJECT_SETTINGS_KEY, log));
  const write = async (next: InjectSettings) => {
    await storage.set({ [INJECT_SETTINGS_KEY]: next });
    return next;
  };
  return {
    load,
    save: async (patch) => {
      const current = await load();
      return write({
        ...current,
        enabled: patch.enabled ?? current.enabled,
        surfaces: { ...current.surfaces, ...patch.surfaces },
      });
    },
    setPageHidden: async (pageKey, hidden) =>
      write(withPageHidden(await load(), pageKeySchema.parse(pageKey), hidden)),
  };
}

export function createInjectDiagnosticsStore(
  options: InjectStoreOptions = {},
): InjectDiagnosticsStore {
  const storage = options.storage ?? browser.storage.local;
  const log = options.logger ?? sharedLogger;
  const clock = options.clock ?? systemClock;
  const list = async (): Promise<readonly InjectDiagnostic[]> => {
    const raw = await read(storage, INJECT_DIAGNOSTICS_KEY, log);
    const parsed = z.array(diagnosticSchema).max(DIAGNOSTICS_MAX).safeParse(raw);
    return parsed.success ? parsed.data : [];
  };
  return {
    list,
    record: async (report) => {
      const at = new Date(clock.now()).toISOString();
      await storage.set({ [INJECT_DIAGNOSTICS_KEY]: addDiagnostic(await list(), report, at) });
    },
    clear: () => storage.set({ [INJECT_DIAGNOSTICS_KEY]: [] }),
  };
}
