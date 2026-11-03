// The background's answers to the content script's annotation, tag, folder and dashboard
// messages (T7.06, T7.15, PRD 3.2). The router has checked the sender (the top frame of
// github.com) and the payload; per-repo messages also name the repository of the sender's page
// (sender-page.ts). Writes go through the user data stores, so they are validated and stamped
// like every other write; the content script never touches IndexedDB itself (PRD 3.1).
import { createFolderStore } from '@/features/folders/folder-store';
import { createNoteStore } from '@/features/notes/note-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore, type TagStore } from '@/features/tags/tag-store';
import { normalizeTagName } from '@/features/tags/tag-normalize';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { HandlerDataOf, MessageDefinitions, PayloadOf } from '@/shared/messaging/protocol';
import { TAG_SEARCH_MAX } from '@/shared/messaging/protocol-inject';
import type { HandlerContext, MessageHandlers } from '@/shared/messaging/router';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { err, ok, type Result } from '@/shared/result';
import { findLibraryEntries, loadDetail, loadSummaries } from './annotations';
import { isSenderRepoPage } from './sender-page';

export interface AnnotationHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
}

type Defs = MessageDefinitions;
type Answer<T extends keyof Defs> = Promise<Result<HandlerDataOf<Defs, T>, MessageKey>>;

const DEFAULT_TAG_RESULTS = 10;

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

async function updateAnnotation(
  db: RepoOrganizerDb,
  storeDeps: UserStoreDeps,
  change: PayloadOf<Defs, 'annotations/update'>,
  context: HandlerContext,
): Answer<'annotations/update'> {
  if (!isSenderRepoPage(context.sender, change.fullName)) {
    return err('errors.inject.otherPage');
  }
  const [entry] = await findLibraryEntries(db, [change.fullName]);
  if (entry === undefined) {
    return err('errors.inject.notInLibrary');
  }
  if (change.tagIds !== undefined) {
    const tagged = await createRepoTagStore(db, storeDeps).setTags(entry.repoId, change.tagIds);
    if (!tagged.success) {
      return err(tagged.error.messageKey);
    }
  }
  if (change.note !== undefined) {
    const saved = await createNoteStore(db, storeDeps).save(entry.repoId, change.note);
    if (!saved.success) {
      return err(saved.error.messageKey);
    }
  }
  const annotation = await loadDetail(db, change.fullName);
  return annotation === null ? err('errors.inject.notInLibrary') : ok({ annotation });
}

export function createAnnotationHandlers(
  deps: AnnotationHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const storeDeps = deps.storeDeps ?? {};
  const open = deps.openDashboard ?? openDashboard;
  return {
    'annotations/byFullNames': async ({ fullNames }) =>
      ok({ items: await loadSummaries(db, fullNames) }),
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
    'folders/list': async () => {
      const folders = await createFolderStore(db, storeDeps).list();
      return ok({
        folders: folders.map(({ id, parentId, name, position }) => ({
          ...{ id, parentId, name, position },
        })),
      });
    },
    'dashboard/open': async ({ route }) => {
      await open(route as DashboardRoute | undefined);
      return ok({ opened: true });
    },
  };
}
