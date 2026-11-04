// The bulk apply (FR-10, T6.05): writes a plan in ONE read-write transaction and records its
// inverse in the undo log in the same transaction, so an action and its undo entry exist
// together or not at all (a failed write rolls both back). First it checks what every step needs
// (a live tag or folder: the plan may be older than a delete), so a refusal writes nothing; then
// each step writes only what is not already so. A plan that changes nothing records no entry. An
// unstar goes to GitHub, in the shared write bucket, so it is the unstar runner's, not this.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RecordPatch } from '@/shared/db/undo-types';
import { guardedWrite, userStoreContext, type UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock } from '@/shared/time/clock';
import { addTagTo, removeTagFrom, resolveTagForApply, type ApplyContext } from './apply-tags';
import { clearFollowUps, setFolderMembership, setFollowUps, setSaved } from './apply-steps';
import type { BulkPlan, PlanError, PlanStep } from './bulk-types';
import { repoIdsOfPatches } from './patches';
import { patchItems, recordUndoEntry, type UndoLogDeps } from './undo-log';

export interface BulkApplyOutcome {
  /** The undo entry of the action; null when nothing needed to change. */
  readonly entryId: string | null;
  /** How many repositories changed. */
  readonly changed: number;
}

export type BulkApplyError =
  PlanError | { readonly code: 'needs-github'; readonly messageKey: MessageKey } | UserStoreError;

const TAG_NOT_FOUND: BulkApplyError = { code: 'tag-not-found', messageKey: 'errors.tags.notFound' };
const FOLDER_NOT_FOUND: BulkApplyError = {
  code: 'folder-not-found',
  messageKey: 'errors.folders.notFound',
};
const NEEDS_GITHUB: BulkApplyError = {
  code: 'needs-github',
  messageKey: 'errors.bulk.needsGitHub',
};

/** Why the plan cannot be written now, checked before any write; null when it can. */
async function blockerOf(
  db: RepoOrganizerDb,
  steps: readonly PlanStep[],
): Promise<BulkApplyError | null> {
  for (const { action } of steps) {
    if (action.kind === 'unstar') {
      return NEEDS_GITHUB;
    }
    if (action.kind === 'addTag' && action.tag.kind === 'existing') {
      const tag = await db.tags.get(action.tag.id);
      if (tag === undefined || !isLive(tag)) {
        return TAG_NOT_FOUND;
      }
    }
    if (action.kind === 'addFolder') {
      const folder = await db.folders.get(action.folderId);
      if (folder === undefined || !isLive(folder)) {
        return FOLDER_NOT_FOUND;
      }
    }
  }
  return null;
}

async function runStep(ctx: ApplyContext, step: PlanStep): Promise<readonly RecordPatch[]> {
  const { action, changes } = step;
  switch (action.kind) {
    case 'addTag': {
      const resolved = await resolveTagForApply(ctx, action.tag);
      return resolved === null
        ? []
        : [...resolved.patches, ...(await addTagTo(ctx, resolved.tag, action.origin, changes))];
    }
    case 'removeTag':
      return removeTagFrom(ctx, action.tagId, changes);
    case 'addFolder':
    case 'removeFolder':
      return setFolderMembership(ctx, action.folderId, action.kind === 'addFolder', changes);
    case 'setFollowUp':
      return setFollowUps(ctx, action.dueAt, action.reason, changes);
    case 'clearFollowUp':
      return clearFollowUps(ctx, changes);
    case 'save':
    case 'unsave':
      return setSaved(ctx, action.kind === 'save', changes);
    case 'unstar':
      return [];
  }
}

async function runSteps(ctx: ApplyContext, steps: readonly PlanStep[]) {
  let patches: readonly RecordPatch[] = [];
  for (const step of steps) {
    patches = [...patches, ...(await runStep(ctx, step))];
  }
  return patches;
}

export function applyBulkPlan(
  db: RepoOrganizerDb,
  plan: BulkPlan,
  deps: UndoLogDeps = {},
): Promise<Result<BulkApplyOutcome, BulkApplyError>> {
  const store = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  type Applied = Result<BulkApplyOutcome, BulkApplyError>;
  return guardedWrite(store, 'bulk.apply', async (meta: WriteMeta): Promise<Applied> => {
    const blocker = await blockerOf(db, plan.steps);
    if (blocker !== null) {
      return err(blocker);
    }
    const patches = await runSteps({ db, meta, newId: store.newId }, plan.steps);
    if (patches.length === 0) {
      return ok({ entryId: null, changed: 0 });
    }
    const changed = repoIdsOfPatches(patches).length;
    const id = store.newId();
    const label = { action: plan.action, count: changed, name: plan.name, target: null };
    await recordUndoEntry(db, { id, label }, patchItems(patches), clock.now());
    return ok({ entryId: id, changed });
  });
}
