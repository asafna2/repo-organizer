// The background's answers to the content script's annotation, tag and dashboard messages (T7.06,
// T7.15, PRD 3.2). The router has checked the sender (the top frame of
// github.com) and the payload; per-repo messages also name the repository of the sender's page
// (sender-page.ts). Writes go through the user data stores, so they are validated and stamped
// like every other write; the content script never touches IndexedDB itself (PRD 3.1). Security
// review M1: badge summaries serve the viewer's own stars and repositories tabs only (LOW-3);
// M3: a github.com page cannot clear a note (the panel opens the dashboard for that); L4: a
// github.com page opens only the dashboard routes of content-routes.ts. D63: the setting
// `forkTags` is read per request, so a change in the settings reaches the next answer; security
// review LOW-2: settings that cannot be read turn it off.
import { storedProfileLogin } from '@/features/corpus/sync-account';
import { createNoteVersionStore } from '@/features/notes/note-versions';
import { createSettingsStore } from '@/features/settings/settings-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore, type TagStore } from '@/features/tags/tag-store';
import { normalizeTagName } from '@/features/tags/tag-normalize';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type {
  HandlerDataOf,
  MessageDefinitions,
  PayloadOf,
  SenderInfo,
  SenderKind,
} from '@/shared/messaging/protocol';
import { createContentBudget, type ContentBudget } from '@/shared/messaging/content-budget';
import { DASHBOARD_ROUTE, TAG_SEARCH_MAX } from '@/shared/messaging/protocol-inject';
import type { HandlerContext, MessageHandlers } from '@/shared/messaging/router';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { err, ok, type Result } from '@/shared/result';
import { findLibraryEntries, loadDetail, loadSummaries } from './annotations';
import { contentDashboardRoute } from './content-routes';
import { loadLibraryState } from './library-state';
import { detectPage } from './page-detect';
import { isSenderRepoPage } from './sender-page';

export interface AnnotationHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  /** R5-M1: the bucket of the library states that carry names; a fresh one by default. */
  readonly names?: ContentBudget;
  /** D63: whether own forks show their original's tags; the stored setting by default. */
  readonly forkTags?: () => Promise<boolean>;
}

type Defs = MessageDefinitions;
type Answer<T extends keyof Defs> = Promise<Result<HandlerDataOf<Defs, T>, MessageKey>>;

const DEFAULT_TAG_RESULTS = 10;

/** Security review LOW-2: off when the settings cannot be read; an unset field reads as on. */
async function storedForkTags(): Promise<boolean> {
  return (await createSettingsStore().tryLoad())?.forkTags ?? false;
}

function chip(tag: Tag) {
  return { id: tag.id, name: tag.name, color: tag.color };
}

async function searchTags(tags: TagStore, query: string, limit: number): Promise<readonly Tag[]> {
  const wanted = normalizeTagName(query);
  const live = await tags.list();
  const matches = live.filter((tag) => tag.normalized.includes(wanted));
  const first = matches.filter((tag) => tag.normalized.startsWith(wanted));
  const rest = matches.filter((tag) => !tag.normalized.startsWith(wanted));
  return [...first, ...rest].slice(0, Math.min(limit, TAG_SEARCH_MAX));
}

/**
 * The viewer's own stars or repositories tab. Security review LOW-3: a repository page asks for no
 * badge summary. Its closed panel has the library state (`annotations/state`, D56), whose summary
 * since D59 is what the head draws: at most four folders and tags and a count; since D60 also what
 * the note row draws: the start of the note and the first three links by host and title. The whole
 * note and every link wait for "Show details".
 */
function mayReadSummaries(sender: SenderInfo, viewerLogin: string | null): boolean {
  const page = detectPage(sender.url ?? '', viewerLogin);
  return page.kind === 'stars-tab' || page.kind === 'repos-tab';
}

/**
 * Security review R5-M1: whether a library state may carry the summary of `fullName`: a tab gets
 * it for at most 5 distinct repositories a minute (a repeat is free), then membership only.
 */
function mayName(names: ContentBudget, { sender }: HandlerContext, fullName: string): boolean {
  const tabId = sender.tab?.id;
  return (
    tabId !== undefined && names.admit({ tabId, costs: ['names'], key: fullName.toLowerCase() })
  );
}

interface UpdateDeps {
  readonly db: RepoOrganizerDb;
  readonly storeDeps: UserStoreDeps;
  readonly forkTags: () => Promise<boolean>;
}

async function updateAnnotation(
  { db, storeDeps, forkTags }: UpdateDeps,
  change: PayloadOf<Defs, 'annotations/update'>,
  context: HandlerContext,
): Answer<'annotations/update'> {
  if (!isSenderRepoPage(context.sender, change.fullName)) {
    return err('errors.inject.otherPage');
  }
  if (change.note?.trim() === '') {
    return err('errors.inject.useDashboard');
  }
  const [entry] = await findLibraryEntries(db, [change.fullName]);
  if (entry === undefined) {
    return err('errors.inject.notInLibrary');
  }
  if (change.addTagId !== undefined) {
    // Security review M-2: only an addition, so the stored set is the union of every writer's.
    const tagged = await createRepoTagStore(db, storeDeps).add(entry.repoId, change.addTagId);
    if (!tagged.success) {
      return err(tagged.error.messageKey);
    }
  }
  if (change.note !== undefined) {
    // Security review M3: the note from before this run of page edits stays for the dashboard.
    const notes = createNoteVersionStore(db, storeDeps);
    const saved = await notes.saveFromPage(entry.repoId, change.note);
    if (!saved.success) {
      return err(saved.error.messageKey);
    }
  }
  const annotation = await loadDetail(db, change.fullName, { forkTags: await forkTags() });
  return annotation === null ? err('errors.inject.notInLibrary') : ok({ annotation });
}

function isDashboardRoute(route: string): route is DashboardRoute {
  return DASHBOARD_ROUTE.test(route);
}

/** Where `dashboard/open` may go for this sender: any route for extension pages, a list for pages. */
function dashboardTarget(
  route: string | undefined,
  senderKind: SenderKind,
): Result<DashboardRoute | undefined, MessageKey> {
  if (route === undefined) {
    return ok(undefined);
  }
  if (senderKind === 'github-content') {
    const allowed = contentDashboardRoute(route);
    return allowed === null ? err('errors.messaging.forbidden') : ok(allowed);
  }
  return isDashboardRoute(route) ? ok(route) : err('errors.messaging.invalid');
}

export function createAnnotationHandlers(
  deps: AnnotationHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const storeDeps = deps.storeDeps ?? {};
  const open = deps.openDashboard ?? openDashboard;
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  const names = deps.names ?? createContentBudget();
  const forkTags = deps.forkTags ?? storedForkTags;
  return {
    'annotations/byFullNames': async ({ fullNames }, { sender }) =>
      mayReadSummaries(sender, await viewerLogin())
        ? ok({ items: await loadSummaries(db, fullNames, { forkTags: await forkTags() }) })
        : err('errors.inject.otherPage'),
    'annotations/get': async ({ fullName }, context) =>
      isSenderRepoPage(context.sender, fullName)
        ? ok({ annotation: await loadDetail(db, fullName, { forkTags: await forkTags() }) })
        : err('errors.inject.otherPage'),
    // Round 3, D56: membership and fork status for the closed panel, for the page's own repo.
    'annotations/state': async ({ fullName }, context) =>
      isSenderRepoPage(context.sender, fullName)
        ? ok(
            await loadLibraryState(db, fullName, {
              mayName: () => mayName(names, context, fullName),
              forkTags: await forkTags(),
            }),
          )
        : err('errors.inject.otherPage'),
    'annotations/update': (change, context) =>
      updateAnnotation({ db, storeDeps, forkTags }, change, context),
    'tags/search': async ({ query, limit }) => {
      const tags = createTagStore(db, storeDeps);
      const found = await searchTags(tags, query, limit ?? DEFAULT_TAG_RESULTS);
      return ok({ tags: found.map(chip) });
    },
    'tags/create': async ({ name }) => {
      const tag = await createTagStore(db, storeDeps).ensure(name);
      return tag.success ? ok({ tag: chip(tag.data) }) : err(tag.error.messageKey);
    },
    'dashboard/open': async ({ route }, { senderKind }) => {
      const target = dashboardTarget(route, senderKind);
      if (!target.success) {
        return target;
      }
      // Code review L-C: openDashboard gives a repository route its visit mark (M5).
      await open(target.data);
      return ok({ opened: true });
    },
  };
}
