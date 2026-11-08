// The dashboard query (text, filters and sort) lives in the URL hash, so a view can be bookmarked,
// reopened in another tab and restored by the back button (Phase 2, step 5). The hash is
// `#<route>?<params>`, for example `#/?q=react&sort=stars&source=starred&lang=TypeScript,Go`.
// Only values that differ from the defaults are written, in a fixed order. The hash is user
// input: Zod reads each parameter on its own, and a bad, oversized or unknown value falls back
// to its default instead of failing the whole query. Parsing never throws.
import { z } from 'zod';
import { DUE_FILTERS } from './due-filter';
import {
  DEFAULT_FILTERS,
  SOURCE_FILTERS,
  TAG_MODES,
  TRI_STATES,
  type RepoFilters,
  type SourceFilter,
} from './filters';
import { DEFAULT_SORT, SORT_DIRECTIONS, SORT_KEYS, defaultDirection, type RepoSort } from './sort';

export interface RepoQuery {
  readonly text: string;
  readonly filters: RepoFilters;
  readonly sort: RepoSort;
}

export const DEFAULT_QUERY: RepoQuery = { text: '', filters: DEFAULT_FILTERS, sort: DEFAULT_SORT };

export const QUERY_LIMITS = {
  /** UTF-16 code units of search text; longer text is cut. */
  textLength: 200,
  /** Languages in the filter; later ones are dropped. */
  languages: 20,
  /** Characters of one language name; a longer name is dropped. */
  languageLength: 50,
  /** Tag ids in the filter (Phase 3); later ones are dropped. */
  tags: 20,
} as const;

// A tag or folder id as the stores make it (crypto.randomUUID) or an import brings it: URL-safe.
const TAG_ID = /^[\w-]{1,64}$/u;
// A GitHub login, loosely: a letter or digit first, then letters, digits, `-` or `_`; bounded.
const OWNER_LOGIN = /^[A-Za-z\d][\w-]{0,99}$/u;

/** The dashboard's main route, used when the hash names none or an invalid one. */
export const DEFAULT_ROUTE = '/';

export interface HashState {
  readonly route: string;
  readonly query: RepoQuery;
}

const LIST_SEPARATOR = ',';
// Phase 7: dots and up to 199 characters, for `#/repo/<owner>/<name>` (GitHub names have dots,
// and the longest one is 146 characters with its prefix).
const ROUTE = /^\/[\w./-]{0,199}$/u;

/** Never ends on the first half of a surrogate pair. */
function capText(text: string): string {
  if (text.length <= QUERY_LIMITS.textLength) {
    return text;
  }
  const cut = text.slice(0, QUERY_LIMITS.textLength);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

function splitList(raw: string): readonly string[] {
  return raw
    .split(LIST_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
}

/** Valid names, each once (ignoring case; the first spelling wins), at most 20 of them. */
function parseLanguages(raw: string): readonly string[] {
  const valid = splitList(raw).filter((name) => name.length <= QUERY_LIMITS.languageLength);
  const byKey = Map.groupBy(valid, (name) => name.toLowerCase());
  return [...byKey.values()]
    .flatMap((spellings) => spellings.slice(0, 1))
    .slice(0, QUERY_LIMITS.languages);
}

/** Known sources only, each once, in the fixed order of SOURCE_FILTERS. */
function parseSources(raw: string): readonly SourceFilter[] {
  const named: ReadonlySet<string> = new Set(splitList(raw));
  return SOURCE_FILTERS.filter((source) => named.has(source));
}

/** Valid tag ids, each once, in the order given, at most 20 of them. */
function parseTagIds(raw: string): readonly string[] {
  const valid = splitList(raw).filter((id) => TAG_ID.test(id));
  return [...new Set(valid)].slice(0, QUERY_LIMITS.tags);
}

const triStateParam = z.enum(TRI_STATES);

const paramsSchema = z.object({
  q: z.string().transform(capText).catch(DEFAULT_QUERY.text),
  sort: z.enum(SORT_KEYS).catch(DEFAULT_SORT.key),
  dir: z.enum(SORT_DIRECTIONS).nullable().catch(null),
  source: z.string().transform(parseSources).catch(DEFAULT_FILTERS.sources),
  lang: z.string().transform(parseLanguages).catch(DEFAULT_FILTERS.languages),
  fork: triStateParam.catch(DEFAULT_FILTERS.fork),
  archived: triStateParam.catch(DEFAULT_FILTERS.archived),
  private: triStateParam.catch(DEFAULT_FILTERS.private),
  gone: triStateParam.catch(DEFAULT_FILTERS.gone),
  tags: z.string().transform(parseTagIds).catch(DEFAULT_FILTERS.tags),
  tagmode: z.enum(TAG_MODES).catch(DEFAULT_FILTERS.tagMode),
  untagged: z
    .literal('1')
    .transform(() => true)
    .catch(DEFAULT_FILTERS.untagged),
  folder: z.string().regex(TAG_ID).nullable().catch(DEFAULT_FILTERS.folder),
  unsorted: z
    .literal('1')
    .transform(() => true)
    .catch(DEFAULT_FILTERS.unsorted),
  owner: z.string().regex(OWNER_LOGIN).nullable().catch(DEFAULT_FILTERS.owner),
  nolist: z
    .literal('1')
    .transform(() => true)
    .catch(DEFAULT_FILTERS.notInList),
  due: z.enum(DUE_FILTERS).catch(DEFAULT_FILTERS.due),
  behind: z
    .literal('1')
    .transform(() => true)
    .catch(DEFAULT_FILTERS.forkBehind),
});

type ParamName = keyof z.input<typeof paramsSchema>;

/** Every parameter, in the order serializeQuery writes them. */
const PARAM_NAMES: readonly ParamName[] = [
  'q',
  'sort',
  'dir',
  'source',
  'lang',
  'fork',
  'archived',
  'private',
  'gone',
  // Phase 3: appended, so the hashes of Phase 2 keep their form.
  'tags',
  'tagmode',
  'untagged',
  // Phase 4: appended the same way.
  'folder',
  'unsorted',
  'owner',
  'nolist',
  // Phase 5: appended the same way.
  'due',
  // Round 3 (the user's item 17): appended the same way.
  'behind',
];

const routeSchema = z.string().regex(ROUTE).catch(DEFAULT_ROUTE);

/** Reads a query from URL parameters (`q=...&sort=...`, with or without a leading `?`). */
export function parseQuery(params: URLSearchParams | string): RepoQuery {
  const search = typeof params === 'string' ? new URLSearchParams(params) : params;
  const raw = Object.fromEntries(PARAM_NAMES.map((name) => [name, search.get(name)]));
  // Cannot throw: every field has a fallback (`catch`), and `raw` is always an object.
  const parsed = paramsSchema.parse(raw);
  const { q, sort, dir, source, lang, fork, archived, private: isPrivate, gone } = parsed;
  const { tags, tagmode: tagMode, untagged, folder, unsorted, owner, nolist, due } = parsed;
  return {
    text: q,
    filters: {
      ...{ fork, archived, private: isPrivate, gone, languages: lang, sources: source },
      ...{ tags, tagMode, untagged, folder, unsorted, owner, notInList: nolist },
      due,
      forkBehind: parsed.behind,
    },
    sort: { key: sort, direction: dir ?? defaultDirection(sort) },
  };
}

// Like encodeURIComponent, but a comma stays readable: list entries never contain one.
function encodeValue(value: string): string {
  return encodeURIComponent(value).replaceAll('%2C', LIST_SEPARATOR);
}

function changedValues(query: RepoQuery): Readonly<Partial<Record<ParamName, string>>> {
  const { text, filters, sort } = query;
  const differs = (name: 'fork' | 'archived' | 'private' | 'gone') =>
    filters[name] === DEFAULT_FILTERS[name] ? {} : { [name]: filters[name] };
  return {
    ...(text === '' ? {} : { q: capText(text) }),
    ...(sort.key === DEFAULT_SORT.key ? {} : { sort: sort.key }),
    ...(sort.direction === defaultDirection(sort.key) ? {} : { dir: sort.direction }),
    ...(filters.sources.length === 0 ? {} : { source: filters.sources.join(LIST_SEPARATOR) }),
    ...(filters.languages.length === 0 ? {} : { lang: filters.languages.join(LIST_SEPARATOR) }),
    ...differs('fork'),
    ...differs('archived'),
    ...differs('private'),
    ...differs('gone'),
    ...(filters.tags.length === 0 ? {} : { tags: filters.tags.join(LIST_SEPARATOR) }),
    ...(filters.tagMode === DEFAULT_FILTERS.tagMode ? {} : { tagmode: filters.tagMode }),
    ...(filters.untagged ? { untagged: '1' } : {}),
    ...(filters.folder === null ? {} : { folder: filters.folder }),
    ...(filters.unsorted ? { unsorted: '1' } : {}),
    ...(filters.owner === null ? {} : { owner: filters.owner }),
    ...(filters.notInList ? { nolist: '1' } : {}),
    ...(filters.due === DEFAULT_FILTERS.due ? {} : { due: filters.due }),
    ...(filters.forkBehind ? { behind: '1' } : {}),
  };
}

/** The parameters for a query: only values that differ from the defaults, in a fixed order. */
export function serializeQuery(query: RepoQuery): string {
  const values = changedValues(query);
  return PARAM_NAMES.flatMap((name) => {
    const value = values[name];
    return value === undefined ? [] : [`${name}=${encodeValue(value)}`];
  }).join('&');
}

/** Whether the query is the default one (nothing to clear). */
export function isDefaultQuery(query: RepoQuery): boolean {
  return serializeQuery(query) === '';
}

/** Splits `#<route>?<params>` (with or without the `#`) into the route and the query. */
export function parseHash(hash: string): HashState {
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const mark = fragment.indexOf('?');
  const path = mark === -1 ? fragment : fragment.slice(0, mark);
  const params = mark === -1 ? '' : fragment.slice(mark + 1);
  return { route: routeSchema.parse(path), query: parseQuery(params) };
}

/** The hash for a route and a query; an invalid route becomes DEFAULT_ROUTE. */
export function formatHash(route: string, query: RepoQuery): string {
  const params = serializeQuery(query);
  const path = routeSchema.parse(route);
  return params === '' ? `#${path}` : `#${path}?${params}`;
}
