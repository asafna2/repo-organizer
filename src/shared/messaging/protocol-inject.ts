// The Phase 7 messages of the github.com content script (PRD 3.2): annotations of repositories,
// the tag vocabulary, opening the dashboard, and the injection's own context, per-page hide and
// diagnostics (UI security review L-5: no folder tree; D59: the panel's head names at most four
// folders and tags of the page's repository). Every payload is a strict object with size limits;
// answers carry only what the injected UI shows: link counts but never link URLs or titles on
// list pages (T7.15), a note preview there, the full note only for the repository of the page.
// D60: the library state of that repository carries the start of its note and the host and
// title of its first three links, never a link's URL. D63: an own fork's answers carry its
// original's tags with the original's name, and the original's page the name of the fork.
import { z } from 'zod';
import {
  USER_DATA_LIMITS,
  fullNameSchema,
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
  tagColorSchema,
} from '@/shared/db/user-schema';
import { LOCALES } from '@/shared/i18n/locale';
import { githubFullNameSchema, loginSchema } from './github-names';
import type { MessageDefinition } from './protocol';

// The content script must not reach the database schemas (content-script-closure.test.ts), so
// FORK_COUNT_MAX of shared/db/schema.ts stands here, and GitHub's login rule in github-names.ts.
const FORK_COUNT_MAX = 10_000_000;

/** PRD 3.2: at most 200 names per `annotations/byFullNames`. */
export const ANNOTATION_NAMES_MAX = 200;
/** The beginning of a note that list badges show. */
export const NOTE_PREVIEW_MAX = 140;
export const TAG_SEARCH_MAX = 20;
export const TAGS_PER_REPO_MAX = 50;

export const INJECT_SURFACES = ['stars-tab', 'repos-tab', 'repo-page', 'owner-page'] as const;
export type InjectSurface = (typeof INJECT_SURFACES)[number];
/** At most this many pages stay hidden; the oldest leaves first. */
export const HIDDEN_PAGES_MAX = 200;
const PAGE_KEY = /^(?:stars|repos|owner):[a-z\d-]{1,39}$|^repo:[a-z\d-]{1,39}\/[\w.-]{1,100}$/u;

export const pageKeySchema = z.string().max(150).regex(PAGE_KEY);

export const injectSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  surfaces: z.strictObject({
    'stars-tab': z.boolean(),
    'repos-tab': z.boolean(),
    'repo-page': z.boolean(),
    'owner-page': z.boolean(),
  }),
  hiddenPages: z.array(pageKeySchema).max(HIDDEN_PAGES_MAX).readonly(),
});
export type InjectSettings = z.output<typeof injectSettingsSchema>;

/**
 * What the content script learns of the settings (security review L3): the switches, and whether
 * the sender's own page is hidden, never the keys of the other hidden pages.
 */
const injectSwitchesShape = {
  enabled: z.boolean(),
  surfaces: injectSettingsSchema.shape.surfaces,
  hiddenHere: z.boolean(),
} as const;

export const tagChipSchema = z.strictObject({
  id: recordIdSchema,
  name: z.string().min(1).max(USER_DATA_LIMITS.tagName),
  color: tagColorSchema.nullable(),
});
export type TagChip = z.output<typeof tagChipSchema>;

/**
 * D63: the tags an own fork shows from its original, after its own, and the original's
 * `owner/name` that their title names; never empty, and absent with the setting `forkTags` off.
 */
function inheritedTagsOf(max: number) {
  return z.strictObject({
    from: fullNameSchema,
    tags: z.array(tagChipSchema).min(1).max(max).readonly(),
  });
}
export const inheritedTagsSchema = inheritedTagsOf(TAGS_PER_REPO_MAX);
export type InheritedTags = z.output<typeof inheritedTagsSchema>;

const sourcesSchema = z.strictObject({
  starred: z.boolean(),
  owned: z.boolean(),
  saved: z.boolean(),
});

/** What a badge shows for one repository of a list page. */
export const annotationSummarySchema = z.strictObject({
  /** As the request spelled it, so the page can match its card. */
  fullName: fullNameSchema,
  repoId: repoIdSchema,
  sources: sourcesSchema,
  starredAt: isoDateTimeSchema.nullable(),
  tags: z.array(tagChipSchema).max(TAGS_PER_REPO_MAX).readonly(),
  notePreview: z.string().max(NOTE_PREVIEW_MAX).nullable(),
  /** When an open follow-up is next due (snoozed or not); null without one. */
  dueAt: isoDateTimeSchema.nullable(),
  /** T7.15: how many links, never which. */
  linkCount: z.number().int().min(0).max(USER_DATA_LIMITS.linksPerOwner),
  /** D63: an own fork's tags from its original. */
  inherited: inheritedTagsSchema.optional(),
});
export type AnnotationSummary = z.output<typeof annotationSummarySchema>;

/** What the panel of a repository page shows and edits: the summary and the whole note. */
export const annotationDetailSchema = annotationSummarySchema.extend({
  note: z.string().max(USER_DATA_LIMITS.noteBody).nullable(),
});
export type AnnotationDetail = z.output<typeof annotationDetailSchema>;

/** How one of the viewer's forks stands against its upstream (the user's item 17). */
export const forkViewSchema = z.strictObject({
  state: z.enum(['identical', 'ahead', 'behind', 'diverged']),
  aheadBy: z.number().int().min(0).max(FORK_COUNT_MAX),
  behindBy: z.number().int().min(0).max(FORK_COUNT_MAX),
});
export type ForkView = z.output<typeof forkViewSchema>;

/**
 * The viewer's fork of the page's repository; D63: with its `owner/name`, for the link to it, only
 * within the tab's budget of names (R5-M1), and only of GitHub's shape (security review LOW-3).
 */
export const upstreamForkSchema = forkViewSchema.extend({
  fullName: githubFullNameSchema.optional(),
});
export type UpstreamFork = z.output<typeof upstreamForkSchema>;

/**
 * D59, security review R5-M1: the closed head draws at most this many folders and tags, and the
 * answer carries no more than it draws.
 */
export const SUMMARY_ITEMS_MAX = 4;
/** The largest count of the folders and tags past the drawn ones. */
export const SUMMARY_MORE_MAX = 1000;

/** A folder (by its own name) or a tag of the repository of the page (D59). */
export const summaryItemSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('folder'),
    id: recordIdSchema,
    name: z.string().min(1).max(USER_DATA_LIMITS.folderName),
  }),
  z.strictObject({
    kind: z.literal('tag'),
    id: recordIdSchema,
    name: z.string().min(1).max(USER_DATA_LIMITS.tagName),
    color: tagColorSchema.nullable(),
  }),
]);
export type SummaryItem = z.output<typeof summaryItemSchema>;

/** D60: the beginning of the note that the note row and the note card of the panel draw. */
export const SUMMARY_NOTE_MAX = 500;
/** D60: how many links of the page's repository the note row and the note card draw. */
export const SUMMARY_LINKS_MAX = 3;
/** A DNS name has at most 253 characters (protocol-library.ts has the same limit). */
const HOST_MAX = 253;
/** A host alone: no scheme, user, path, query or fragment fits in it (security review M1). */
const HOST_ONLY = /^[^\s/\\?#@]*$/u;

/**
 * D60, security review M1: a link of the page's repository as the note row and the note card draw
 * it: its id (for links/open), its host and its title, never its URL, path or query. It stands
 * here rather than coming from protocol-library.ts, so each answer's limits sit in its own file.
 */
export const summaryLinkSchema = z.strictObject({
  id: recordIdSchema,
  host: z.string().max(HOST_MAX).regex(HOST_ONLY),
  title: z.string().max(USER_DATA_LIMITS.linkTitle),
});
export type SummaryLink = z.output<typeof summaryLinkSchema>;

/**
 * D59 (try-out 2026-11-12, the user's choice): what the closed head draws of a repository in the
 * library. R5-M1: only what it draws: the first folders and tags and how many more there are
 * (never their names). D60 (2026-11-13, the user's choice B+D): and what the note row and the note
 * card draw: the start of the note, whether it goes on, the first links (never a URL) and how many
 * links there are; never the rest of the note or the other links.
 */
export const librarySummarySchema = z
  .strictObject({
    items: z.array(summaryItemSchema).max(SUMMARY_ITEMS_MAX).readonly(),
    moreCount: z.number().int().min(0).max(SUMMARY_MORE_MAX),
    /** The first characters of the live note, without the white space around it; null without. */
    noteStart: z.string().min(1).max(SUMMARY_NOTE_MAX).nullable(),
    /** The note goes on past `noteStart`. */
    noteCut: z.boolean(),
    /** The first live links, in the order of `links/listByOwner`. */
    links: z.array(summaryLinkSchema).max(SUMMARY_LINKS_MAX).readonly(),
    /** How many live links the repository has. */
    linkCount: z.number().int().min(0).max(USER_DATA_LIMITS.linksPerOwner),
    /** D63: an own fork's tags from its original that the head draws after its own items. */
    inherited: inheritedTagsOf(SUMMARY_ITEMS_MAX).optional(),
  })
  // D63, R5-M1: the original's tags take only the places the fork's own items leave.
  .refine(
    (summary) => summary.items.length + (summary.inherited?.tags.length ?? 0) <= SUMMARY_ITEMS_MAX,
  );
export type LibrarySummary = z.output<typeof librarySummarySchema>;

/**
 * Round 3, D56 (the user's item 16; it reverses L-3 on the user's request): what the closed
 * panel of a repository page shows at once: membership and fork status. D59: and the summary of a
 * repository in the library; null outside it, and (R5-M1) past the tab's budget of names, so a
 * tab learns the names of at most 5 repositories a minute. D60: the summary also carries the start
 * of the note and the first three links; the whole note and every link wait for "Show details".
 */
export const libraryStateSchema = z.strictObject({
  inLibrary: z.boolean(),
  /** The repository is the viewer's own fork: how it stands. */
  fork: forkViewSchema.nullable(),
  /** The viewer has a fork of this repository: how that fork stands (D63: and its name). */
  upstreamFork: upstreamForkSchema.nullable(),
  summary: librarySummarySchema.nullable(),
});
export type LibraryState = z.output<typeof libraryStateSchema>;

/** A route an extension page may open; github.com pages get a fixed list (inject/content-routes.ts). */
export const DASHBOARD_ROUTE = /^#\/[a-z\d/_-]{0,64}$/iu;
/** `#/repo/` and a 39-character login, a slash and a 100-character repository name. */
const ROUTE_MAX = 160;
const OWNER_IMPORT_ROUTE = '#/owner-import/';

function isOwnerImportOpen(payload: unknown): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'route' in payload &&
    typeof payload.route === 'string' &&
    payload.route.startsWith(OWNER_IMPORT_ROUTE)
  );
}

/**
 * Code review M1: why the visibility gate refused a trusted click, named by the CSS property it
 * read (`size`: larger than the window). Diagnostics records only this name, never a value.
 */
export const HOST_REFUSALS = [
  'visibility',
  'size',
  'opacity',
  'filter',
  'mask',
  'mix-blend-mode',
  'transform',
  'zoom',
  'backface-visibility',
] as const;
export type HostRefusal = (typeof HOST_REFUSALS)[number];

const diagnosticReasonSchema = z.enum(['missing-anchor', 'missing-color-mode', 'hidden-host']);
const diagnosticAnchorSchema = z.enum([
  'repo-cards',
  'repo-title',
  'main',
  'html-color-mode',
  'host',
]);

export const injectDiagnosticSchema = z.strictObject({
  surface: z.enum([...INJECT_SURFACES, 'any']),
  reason: diagnosticReasonSchema,
  anchor: diagnosticAnchorSchema,
  /** For `hidden-host` (anchor `host`): the check that refused the click (code review M1). */
  property: z.enum(HOST_REFUSALS).optional(),
});
export type InjectDiagnosticReport = z.output<typeof injectDiagnosticSchema>;

const CONTENT = ['github-content'] as const;

export const injectMessages = {
  /** Badges of a list page: the repositories among `fullNames` that are in the library. */
  'annotations/byFullNames': {
    request: z.strictObject({
      fullNames: z.array(fullNameSchema).min(1).max(ANNOTATION_NAMES_MAX).readonly(),
    }),
    response: z.strictObject({
      items: z.array(annotationSummarySchema).max(ANNOTATION_NAMES_MAX).readonly(),
    }),
    senders: CONTENT,
  },
  /**
   * Round 3, D56: the closed panel's library state; only for the repository of the page. Security
   * review LOW-2 (round 3): free, but a tab names at most 20 repositories a minute with it. D59,
   * R5-M1: the answer carries the summary (folders and tags; D60: the start of the note and the
   * first links) for at most 5 of them; past that membership and fork status only
   * (annotation-handlers.ts).
   */
  'annotations/state': {
    request: z.strictObject({ fullName: fullNameSchema }),
    response: libraryStateSchema,
    senders: CONTENT,
    cost: ['state'],
  },
  /**
   * Round 3, D56: "In your library: N of M" on another user's or organization's page, only for
   * the owner of the sender's page. M comes from a cached GET /users/{login} (a missing owner is
   * cached too). Security review LOW-1 (round 3): it is sent as the bar mounts, with no click, so
   * it spends a bucket of its own (a few distinct owners a minute), never the token's budget.
   */
  'owner/libraryCount': {
    request: z.strictObject({ login: loginSchema }),
    response: z.strictObject({
      inLibrary: z.number().int().min(0).max(1_000_000),
      publicRepos: z.number().int().min(0).max(FORK_COUNT_MAX).nullable(),
    }),
    senders: CONTENT,
    cost: ['lookup'],
  },
  /** The panel of a repository page; only for the repository of the sender's page. */
  'annotations/get': {
    request: z.strictObject({ fullName: fullNameSchema }),
    response: z.strictObject({ annotation: annotationDetailSchema.nullable() }),
    senders: CONTENT,
  },
  /**
   * Edits the note of the repository of the sender's page, or adds one tag to it. Security review
   * M-2: a page never names the whole tag set, so it cannot take a tag away, and a tag another
   * writer added meanwhile stays (the background adds inside the store's transaction).
   */
  'annotations/update': {
    request: z
      .strictObject({
        fullName: fullNameSchema,
        note: z.string().max(USER_DATA_LIMITS.noteBody).optional(),
        addTagId: recordIdSchema.optional(),
      })
      .refine((change) => change.note !== undefined || change.addTagId !== undefined),
    response: z.strictObject({ annotation: annotationDetailSchema }),
    senders: CONTENT,
    cost: ['write'],
  },
  'tags/search': {
    request: z.strictObject({
      query: z.string().max(USER_DATA_LIMITS.tagName),
      limit: z.number().int().min(1).max(TAG_SEARCH_MAX).optional(),
    }),
    response: z.strictObject({ tags: z.array(tagChipSchema).max(TAG_SEARCH_MAX).readonly() }),
    senders: CONTENT,
  },
  'tags/create': {
    request: z.strictObject({ name: z.string().min(1).max(USER_DATA_LIMITS.tagName) }),
    response: z.strictObject({ tag: tagChipSchema }),
    senders: CONTENT,
    cost: ['write'],
  },
  /**
   * Opens or focuses the dashboard, at a route such as `#/due`. The handler checks the route by
   * sender: extension pages any `DASHBOARD_ROUTE`, github.com pages a fixed list (review L4).
   */
  'dashboard/open': {
    request: z.strictObject({ route: z.string().max(ROUTE_MAX).optional() }),
    response: z.strictObject({ opened: z.boolean() }),
    senders: ['github-content', 'extension-page'],
    cost: ['open'],
    // UI security review L-4: the owner import route lists the owner with the token as it opens.
    payloadCost: (payload) => (isOwnerImportOpen(payload) ? ['token'] : []),
  },
  /** The injection's context: the token's login, the language, the switches of the sender's page. */
  'inject/context': {
    request: z.strictObject({}),
    response: z.strictObject({
      viewerLogin: z.string().min(1).max(100).nullable(),
      locale: z.enum(LOCALES),
      ...injectSwitchesShape,
    }),
    senders: CONTENT,
  },
  /**
   * "Hide" (or show again) everything injected on the sender's page. `pageKey` is the page the
   * content script rendered; a page that changed since is refused (security review L3).
   */
  'inject/hidePage': {
    request: z.strictObject({ hidden: z.boolean(), pageKey: pageKeySchema }),
    response: z.strictObject({ hiddenHere: z.boolean() }),
    senders: CONTENT,
    cost: ['write'],
  },
  /** A missing anchor or color mode, for the Diagnostics screen; never with a URL. */
  'inject/diagnostic': {
    request: injectDiagnosticSchema,
    response: z.strictObject({ recorded: z.boolean() }),
    senders: CONTENT,
    cost: ['report'],
  },
} as const satisfies Readonly<Record<string, MessageDefinition>>;
