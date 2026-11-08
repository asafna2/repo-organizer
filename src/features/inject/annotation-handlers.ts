// The background's answers to the content script's annotation, tag and dashboard messages (T7.06,
// T7.15, PRD 3.2). The router has checked the sender (the top frame of
// github.com) and the payload; per-repo messages also name the repository of the sender's page
// (sender-page.ts). Writes go through the user data stores, so they are validated and stamped
// like every other write; the content script never touches IndexedDB itself (PRD 3.1). Security
// review M1: badge summaries serve the viewer's own stars and repositories tabs, and a repository
// page asking about itself; M3: a github.com page cannot clear a note (the panel opens the
// dashboard for that); L4: a github.com page opens only the dashboard routes of content-routes.ts.
import { storedProfileLogin } from '@/features/corpus/sync-account';
import { createNoteVersionStore } from '@/features/notes/note-versions';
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
import { DASHBOARD_ROUTE, TAG_SEARCH_MAX } from '@/shared/messaging/protocol-inject';
import type { HandlerContext, MessageHandlers } from '@/shared/messaging/router';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { freshRoute } from '@/shared/navigation/visit';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { findLibraryEntries, loadDetail, loadSummaries } from './annotations';
import { contentDashboardRoute } from './content-routes';
import { detectPage, sameFullName } from './page-detect';
import { isSenderRepoPage } from './sender-page';

export interface AnnotationHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  /** The visit mark of a repository route (code review M5); the system clock by default. */
  readonly clock?: Clock;
}

type Defs = MessageDefinitions;
type Answer<T extends keyof Defs> = Promise<Result<HandlerDataOf<Defs, T>, MessageKey>>;

const DEFAULT_TAG_RESULTS = 10;
const REPO_ROUTE_PREFIX = '#/repo/';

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

/** The viewer's own stars or repositories tab, or a repository page asking about itself only. */
function mayReadSummaries(
  sender: SenderInfo,
  fullNames: readonly string[],
  viewerLogin: string | null,
): boolean {
  const page = detectPage(sender.url ?? '', viewerLogin);
  if (page.kind === 'stars-tab' || page.kind === 'repos-tab') {
    return true;
  }
  return page.kind === 'repo-page' && fullNames.every((name) => sameFullName(name, page.fullName));
}

async function updateAnnotation(
  db: RepoOrganizerDb,
  storeDeps: UserStoreDeps,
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
  const annotation = await loadDetail(db, change.fullName);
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

/**
 * Code review M5: a repository's route gets a fresh visit mark once it passed the checks above,
 * so a dashboard tab already on it (its details closed) opens them again.
 */
function visited(route: DashboardRoute | undefined, now: number): DashboardRoute | undefined {
  return route?.startsWith(REPO_ROUTE_PREFIX) === true ? freshRoute(route, now) : route;
}

export function createAnnotationHandlers(
  deps: AnnotationHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const storeDeps = deps.storeDeps ?? {};
  const open = deps.openDashboard ?? openDashboard;
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  const clock = deps.clock ?? systemClock;
  return {
    'annotations/byFullNames': async ({ fullNames }, { sender }) =>
      mayReadSummaries(sender, fullNames, await viewerLogin())
        ? ok({ items: await loadSummaries(db, fullNames) })
        : err('errors.inject.otherPage'),
    'annotations/get': async ({ fullName }, context) =>
      isSenderRepoPage(context.sender, fullName)
        ? ok({ annotation: await loadDetail(db, fullName) })
        : err('errors.inject.otherPage'),
    'annotations/update': (change, context) => updateAnnotation(db, storeDeps, change, context),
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
      await open(visited(target.data, clock.now()));
      return ok({ opened: true });
    },
  };
}
