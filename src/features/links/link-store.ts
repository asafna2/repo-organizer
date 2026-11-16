// Links of a repository or a folder (FR-17, D39, T3.17): one `links` record per link, with its
// own SyncMeta, so links added on two devices both survive a Gist merge (PRD 3.7). An owner has
// at most 50 live links and no URL twice (compared after normalization); a removal leaves a
// tombstone, which counts for neither rule. A move rewrites the moved record only, unless the
// owner's positions must be renumbered (link-order.ts). A folder owner (Phase 4, T4.13) must be
// a live folder; deleting the folder ends its links (`removeOwnerLinks`, folder-store.ts).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Link } from '@/shared/db/types';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { orderLinks, planMove, positionAtEnd } from './link-order';
import {
  LINK_TITLE_MAX,
  linkRecordSchema,
  normalizeLinkTitle,
  normalizeLinkUrl,
  type LinkUrlIssue,
} from './link-schema';

export const MAX_LINKS_PER_OWNER = USER_DATA_LIMITS.linksPerOwner;

export type LinkOwner = { readonly repoId: number } | { readonly folderId: string };

export interface LinkInput {
  readonly url: string;
  /** Empty or missing: the hostname. */
  readonly title?: string;
}

export type LinkError =
  | { readonly code: 'invalid-url'; readonly issue: LinkUrlIssue; readonly messageKey: MessageKey }
  | { readonly code: 'title-too-long'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'limit'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'duplicate'; readonly existingId: string; readonly messageKey: MessageKey }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'owner-not-found'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface LinkStore {
  /** The live links of an owner, in display order. */
  readonly listByOwner: (owner: LinkOwner) => Promise<readonly Link[]>;
  /** Every live link (for the repository views). */
  readonly listLive: () => Promise<readonly Link[]>;
  /** Every link, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly Link[]>;
  readonly add: (owner: LinkOwner, input: LinkInput) => Promise<Result<Link, LinkError>>;
  readonly updateTitle: (id: string, title: string) => Promise<Result<Link, LinkError>>;
  readonly remove: (id: string) => Promise<Result<void, LinkError>>;
  /** Moves a link to `toIndex` among its owner's links; gives the owner's links afterwards. */
  readonly move: (id: string, toIndex: number) => Promise<Result<readonly Link[], LinkError>>;
}

const NOT_FOUND: LinkError = { code: 'not-found', messageKey: 'errors.links.notFound' };
const OWNER_NOT_FOUND: LinkError = {
  code: 'owner-not-found',
  messageKey: 'errors.folders.notFound',
};
const TITLE_TOO_LONG: LinkError = {
  code: 'title-too-long',
  max: LINK_TITLE_MAX,
  messageKey: 'errors.links.titleTooLong',
};
const URL_MESSAGES: Readonly<Record<LinkUrlIssue, MessageKey>> = {
  empty: 'errors.links.empty',
  invalid: 'errors.links.invalid',
  scheme: 'errors.links.scheme',
  credentials: 'errors.links.credentials',
  'too-long': 'errors.links.tooLong',
};

function ownerFields(owner: LinkOwner): Pick<Link, 'repoId' | 'folderId'> {
  return 'repoId' in owner
    ? { repoId: owner.repoId, folderId: null }
    : { repoId: null, folderId: owner.folderId };
}

function ownerOf(link: Link): LinkOwner {
  return link.repoId === null ? { folderId: link.folderId ?? '' } : { repoId: link.repoId };
}

/**
 * The live links of `owner` in display order. Exported for the library state of a repository page
 * (inject/library-state.ts, D60), which reads them inside its own transaction over `links`.
 */
export async function listByOwner(db: RepoOrganizerDb, owner: LinkOwner): Promise<readonly Link[]> {
  const collection =
    'repoId' in owner
      ? db.links.where('repoId').equals(owner.repoId)
      : db.links.where('folderId').equals(owner.folderId);
  return orderLinks(await collection.filter(isLive).toArray());
}

async function liveLink(db: RepoOrganizerDb, id: string): Promise<Link | null> {
  const link = await db.links.get(id);
  return link !== undefined && isLive(link) ? link : null;
}

async function putLink(db: RepoOrganizerDb, link: Link): Promise<Link> {
  const valid = linkRecordSchema.parse(link);
  await db.links.put(valid);
  return valid;
}

/** A folder owner must be a live folder (T4.13); a repository owner is not checked. */
async function ownerExists(db: RepoOrganizerDb, owner: LinkOwner): Promise<boolean> {
  if ('repoId' in owner) {
    return true;
  }
  const folder = await db.folders.get(owner.folderId);
  return folder !== undefined && isLive(folder);
}

/** Checks the owner's rules for a new URL; null when the link may be added. */
function addRefusal(live: readonly Link[], url: string): LinkError | null {
  if (live.length >= MAX_LINKS_PER_OWNER) {
    return { code: 'limit', max: MAX_LINKS_PER_OWNER, messageKey: 'errors.links.limit' };
  }
  const duplicate = live.find((link) => link.url === url);
  return duplicate === undefined
    ? null
    : { code: 'duplicate', existingId: duplicate.id, messageKey: 'errors.links.duplicate' };
}

function addLink(
  ctx: UserStoreContext,
  owner: LinkOwner,
  input: LinkInput,
): Promise<Result<Link, LinkError>> {
  const url = normalizeLinkUrl(input.url);
  if (!url.success) {
    const messageKey = URL_MESSAGES[url.error];
    return Promise.resolve(err({ code: 'invalid-url', issue: url.error, messageKey }));
  }
  const title = normalizeLinkTitle(input.title, url.data);
  if (!title.success) {
    return Promise.resolve(err(TITLE_TOO_LONG));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'links.add', (meta) =>
    db.transaction('rw', db.links, db.folders, async () => {
      if (!(await ownerExists(db, owner))) {
        return err(OWNER_NOT_FOUND);
      }
      const live = await listByOwner(db, owner);
      const refusal = addRefusal(live, url.data);
      if (refusal !== null) {
        return err(refusal);
      }
      const sync = liveMeta(meta);
      const fields = { url: url.data, title: title.data, position: positionAtEnd(live) };
      const link = { id: ctx.newId(), ...ownerFields(owner), ...fields, createdAt: sync.updatedAt };
      return ok(await putLink(db, { ...link, ...sync }));
    }),
  );
}

function updateTitle(
  ctx: UserStoreContext,
  id: string,
  title: string,
): Promise<Result<Link, LinkError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'links.updateTitle', (meta) =>
    db.transaction('rw', db.links, async () => {
      const link = await liveLink(db, id);
      if (link === null) {
        return err(NOT_FOUND);
      }
      const clean = normalizeLinkTitle(title, link.url);
      if (!clean.success) {
        return err(TITLE_TOO_LONG);
      }
      return ok(await putLink(db, { ...link, title: clean.data, ...liveMeta(meta, link) }));
    }),
  );
}

function removeLink(ctx: UserStoreContext, id: string): Promise<Result<void, LinkError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'links.remove', (meta) =>
    db.transaction('rw', db.links, async () => {
      const link = await liveLink(db, id);
      if (link === null) {
        return err(NOT_FOUND);
      }
      await putLink(db, { ...link, ...tombstoneMeta(meta, link) });
      return ok(undefined);
    }),
  );
}

/** Writes a move plan: the moved record, or every renumbered record whose position changed. */
async function applyMove(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  ordered: readonly Link[],
  id: string,
  toIndex: number,
): Promise<void> {
  const plan = planMove(ordered, id, toIndex);
  const moves = plan?.kind === 'one' ? [plan] : plan?.kind === 'renumber' ? plan.positions : [];
  const changed = moves.flatMap(({ id: movedId, position }) => {
    const link = ordered.find((candidate) => candidate.id === movedId);
    return link === undefined || link.position === position
      ? []
      : [linkRecordSchema.parse({ ...link, position, ...liveMeta(meta, link) })];
  });
  await db.links.bulkPut([...changed]);
}

function moveLink(
  ctx: UserStoreContext,
  id: string,
  toIndex: number,
): Promise<Result<readonly Link[], LinkError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'links.move', (meta) =>
    db.transaction('rw', db.links, async () => {
      const link = await liveLink(db, id);
      if (link === null) {
        return err(NOT_FOUND);
      }
      const owner = ownerOf(link);
      await applyMove(db, meta, await listByOwner(db, owner), id, toIndex);
      return ok(await listByOwner(db, owner));
    }),
  );
}

/**
 * Ends every live link of `owner` (a deleted folder, T4.13); returns how many. Runs inside the
 * caller's transaction, which must cover `links`. Links of other owners are never touched.
 */
export async function removeOwnerLinks(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  owner: LinkOwner,
): Promise<number> {
  const live = await listByOwner(db, owner);
  await db.links.bulkPut(
    live.map((link) => linkRecordSchema.parse({ ...link, ...tombstoneMeta(meta, link) })),
  );
  return live.length;
}

export function createLinkStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): LinkStore {
  const ctx = userStoreContext(db, deps);
  return {
    listByOwner: (owner) => listByOwner(db, owner),
    listLive: () => db.links.filter(isLive).toArray(),
    findAll: () => db.links.toArray(),
    add: (owner, input) => addLink(ctx, owner, input),
    updateTitle: (id, title) => updateTitle(ctx, id, title),
    remove: (id) => removeLink(ctx, id),
    move: (id, toIndex) => moveLink(ctx, id, toIndex),
  };
}
