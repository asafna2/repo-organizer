// The library views of the sidebar (Main.dc.html): all, starred, saved in the extension (FR-19,
// T3.25), mine, forks and private. Each is a preset of the source, fork and private filters, so it
// lives in the URL hash like any filter; the other filters (language, archived, removed) and the
// search are kept when the view changes.
import type { RepoFilters } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';
import type { MessageKey } from '@/shared/i18n/en';

export const LIBRARY_SCOPES = ['all', 'starred', 'saved', 'mine', 'forks', 'private'] as const;
export type LibraryScope = (typeof LIBRARY_SCOPES)[number];

type ScopeFilters = Pick<RepoFilters, 'sources' | 'fork' | 'private'>;

const PRESETS: Readonly<Record<LibraryScope, ScopeFilters>> = {
  all: { sources: [], fork: 'any', private: 'any' },
  starred: { sources: ['starred'], fork: 'any', private: 'any' },
  saved: { sources: ['saved'], fork: 'any', private: 'any' },
  mine: { sources: ['owned'], fork: 'any', private: 'any' },
  forks: { sources: [], fork: 'only', private: 'any' },
  private: { sources: [], fork: 'any', private: 'only' },
};

export const SCOPE_TEXT: Readonly<
  Record<
    LibraryScope | 'custom',
    { readonly nav?: MessageKey; readonly title: MessageKey; readonly body: MessageKey }
  >
> = {
  all: { nav: 'nav.all', title: 'head.all.title', body: 'head.all.body' },
  starred: { nav: 'nav.starred', title: 'head.starred.title', body: 'head.starred.body' },
  saved: { nav: 'nav.saved', title: 'head.saved.title', body: 'head.saved.body' },
  mine: { nav: 'nav.mine', title: 'head.mine.title', body: 'head.mine.body' },
  forks: { nav: 'nav.forks', title: 'head.forks.title', body: 'head.forks.body' },
  private: { nav: 'nav.private', title: 'head.private.title', body: 'head.private.body' },
  custom: { title: 'head.custom.title', body: 'head.custom.body' },
};

function samePreset(filters: RepoFilters, preset: ScopeFilters): boolean {
  return (
    filters.fork === preset.fork &&
    filters.private === preset.private &&
    filters.sources.length === preset.sources.length &&
    filters.sources.every((source) => preset.sources.includes(source))
  );
}

/** The library view the filters match, or null for a mix the sidebar has no name for. */
export function scopeOf(filters: RepoFilters): LibraryScope | null {
  return LIBRARY_SCOPES.find((scope) => samePreset(filters, PRESETS[scope])) ?? null;
}

export function withScope(filters: RepoFilters, scope: LibraryScope): RepoFilters {
  return { ...filters, ...PRESETS[scope] };
}

/** How many repositories (not removed from GitHub) each view holds. */
export function scopeCounts(views: readonly RepoView[]): Readonly<Record<LibraryScope, number>> {
  const active = views.filter((view) => view.status !== 'gone');
  return {
    all: active.length,
    starred: active.filter((view) => view.sources.starred).length,
    saved: active.filter((view) => view.sources.saved).length,
    mine: active.filter((view) => view.sources.owned).length,
    forks: active.filter((view) => view.isFork).length,
    private: active.filter((view) => view.isPrivate).length,
  };
}
