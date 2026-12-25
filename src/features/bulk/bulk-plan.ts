// The bulk plan (FR-10, T6.04): a pure function from an action, the selected repositories and the
// vocabulary to what the preview shows before anything is written. Each step lists the
// repositories it changes and the ones that already are as asked (no-ops, with the reason), and
// the plan lists what the preview must warn about (bulk-types.ts). Input is checked here, with
// the messages of the stores: an unknown or deleted tag or folder, a tag name that is not one, a
// date that is not an instant, a reason over 280 characters, and an unstar without the Starring
// write permission. The apply (bulk-apply.ts) and the unstar runner check every change again in
// their own transaction, so a plan that went stale never changes anything twice.
import { AUTO_TAG_LIMITS } from '@/features/auto-tag/suggest-tags';
import { foldKey } from '@/features/auto-tag/topic-frequency';
import { FOLLOW_UP_REASON_MAX } from '@/features/follow-ups/follow-up-schema';
import { instantOf } from '@/features/follow-ups/follow-up-store';
import { parseTagName } from '@/features/tags/tag-normalize';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import type {
  AutoTagAssignment,
  BulkAction,
  BulkPlan,
  BulkWarning,
  NoOpReason,
  PlanContext,
  PlanError,
  PlanStep,
  PlanTarget,
  ResolvedTag,
  StepAction,
  TagRef,
} from './bulk-types';

const EMPTY: PlanError = { code: 'empty', messageKey: 'errors.bulk.empty' };
const TAG_NOT_FOUND: PlanError = { code: 'tag-not-found', messageKey: 'errors.tags.notFound' };
const FOLDER_NOT_FOUND: PlanError = {
  code: 'folder-not-found',
  messageKey: 'errors.folders.notFound',
};
const INVALID_DATE: PlanError = {
  code: 'invalid-date',
  messageKey: 'errors.followUps.invalidDate',
};
const REASON_TOO_LONG: PlanError = {
  code: 'reason-too-long',
  messageKey: 'errors.followUps.reasonTooLong',
  max: FOLLOW_UP_REASON_MAX,
};
const NO_PERMISSION: PlanError = {
  code: 'no-permission',
  messageKey: 'errors.bulk.noStarPermission',
};

interface Planned {
  readonly steps: readonly PlanStep[];
  readonly name: string | null;
}

type NoOpOf = (target: PlanTarget) => NoOpReason | null;

function stepOf(action: StepAction, targets: readonly PlanTarget[], noOpOf: NoOpOf): PlanStep {
  const reasons = targets.map((target) => ({ target, reason: noOpOf(target) }));
  return {
    action,
    changes: reasons.flatMap(({ target, reason }) =>
      reason === null ? [{ repoId: target.id, fullName: target.fullName }] : [],
    ),
    noOps: reasons.flatMap(({ target, reason }) =>
      reason === null ? [] : [{ repoId: target.id, reason }],
    ),
  };
}

/**
 * The tag of a reference. `fold` (auto-tag, review L4) matches live tags with separators folded,
 * as the suggestions do, so an accepted `react_native` is the tag `React Native`.
 */
function resolveTag(
  ref: TagRef,
  context: PlanContext,
  fold = false,
): Result<ResolvedTag, PlanError> {
  const live = context.tags.filter(isLive);
  const keyOf = (normalized: string) => (fold ? foldKey(normalized) : normalized);
  if ('id' in ref) {
    const found = live.find((tag) => tag.id === ref.id);
    return found === undefined
      ? err(TAG_NOT_FOUND)
      : ok({ kind: 'existing', id: found.id, name: found.name });
  }
  const parsed = parseTagName(ref.name);
  if (!parsed.success) {
    const messageKey = parsed.error === 'empty' ? 'errors.tags.empty' : 'errors.tags.tooLong';
    return err({ code: 'invalid-tag-name', messageKey });
  }
  const found = live.find((tag) => keyOf(tag.normalized) === keyOf(parsed.data.normalized));
  return ok(
    found === undefined
      ? { kind: 'new', ...parsed.data }
      : { kind: 'existing', id: found.id, name: found.name },
  );
}

function addTagStep(
  tag: ResolvedTag,
  origin: 'manual' | 'suggested',
  targets: readonly PlanTarget[],
): PlanStep {
  return stepOf({ kind: 'addTag', tag, origin }, targets, (target) =>
    tag.kind === 'existing' && target.tagIds.includes(tag.id) ? 'has-tag' : null,
  );
}

function planAddTag(
  ref: TagRef,
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<Planned, PlanError> {
  const tag = resolveTag(ref, context);
  return tag.success
    ? ok({ steps: [addTagStep(tag.data, 'manual', targets)], name: tag.data.name })
    : tag;
}

function planRemoveTag(
  tagId: string,
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<Planned, PlanError> {
  const tag = context.tags.find((candidate) => candidate.id === tagId && isLive(candidate));
  if (tag === undefined) {
    return err(TAG_NOT_FOUND);
  }
  // D63, code review LOW-5: a fork that only shows the tag from its original says so apart.
  // Final code audit LOW-2: unless its original is in the selection and loses the tag with it.
  const losing = new Set(
    targets.filter((target) => target.tagIds.includes(tagId)).map(({ id }) => id),
  );
  const step = stepOf({ kind: 'removeTag', tagId, name: tag.name }, targets, (target) => {
    if (target.tagIds.includes(tagId)) {
      return null;
    }
    const inherited = target.shownTagIds?.includes(tagId) === true;
    const originalLoses = target.originalId != null && losing.has(target.originalId);
    return inherited && !originalLoses ? 'inherited-tag' : 'lacks-tag';
  });
  return ok({ steps: [step], name: tag.name });
}

function planFolder(
  kind: 'addFolder' | 'removeFolder',
  folderId: string,
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<Planned, PlanError> {
  const folder = context.folders.find(
    (candidate) => candidate.id === folderId && isLive(candidate),
  );
  if (folder === undefined) {
    return err(FOLDER_NOT_FOUND);
  }
  const adding = kind === 'addFolder';
  const step = stepOf({ kind, folderId, name: folder.name }, targets, (target) => {
    const inFolder = target.folderIds.includes(folderId);
    if (adding) {
      return inFolder ? 'in-folder' : null;
    }
    return inFolder ? null : 'not-in-folder';
  });
  return ok({ steps: [step], name: folder.name });
}

function planSetFollowUp(
  dueAt: number,
  rawReason: string | null | undefined,
  targets: readonly PlanTarget[],
): Result<Planned, PlanError> {
  const due = instantOf(dueAt);
  const trimmed = rawReason?.trim() ?? '';
  const reason = trimmed === '' ? null : trimmed;
  if (due === null || (reason?.length ?? 0) > FOLLOW_UP_REASON_MAX) {
    return err(due === null ? INVALID_DATE : REASON_TOO_LONG);
  }
  const step = stepOf({ kind: 'setFollowUp', dueAt: due, reason }, targets, ({ followUp }) =>
    followUp?.status === 'open' &&
    followUp.snoozedUntil === null &&
    Date.parse(followUp.dueAt) === dueAt &&
    followUp.reason === reason
      ? 'same-follow-up'
      : null,
  );
  return ok({ steps: [step], name: null });
}

function sourceNoOp(kind: 'save' | 'unsave' | 'unstar'): NoOpOf {
  return ({ sources }) => {
    if (kind === 'unstar') {
      return sources.starred ? null : 'not-starred';
    }
    if (kind === 'unsave') {
      return sources.saved ? null : 'not-saved';
    }
    if (sources.saved) {
      return 'already-saved';
    }
    return sources.starred || sources.owned ? 'already-sourced' : null;
  };
}

interface ResolvedAssignment {
  readonly tag: ResolvedTag;
  readonly repoIds: readonly number[];
}

function tagKey(tag: ResolvedTag): string {
  return tag.kind === 'existing' ? `id:${tag.id}` : `new:${foldKey(tag.normalized)}`;
}

/**
 * Assignments that come to one tag become one, in the order they first come, so a new tag is
 * created and counted once; at most 30 tags (D20, review L4).
 */
function mergeAssignments(resolved: readonly ResolvedAssignment[]): readonly ResolvedAssignment[] {
  const groups = [...Map.groupBy(resolved, (item) => tagKey(item.tag)).values()];
  return groups.slice(0, AUTO_TAG_LIMITS.maxSuggestions).flatMap((group) => {
    const [first] = group;
    const repoIds = [...new Set(group.flatMap((item) => item.repoIds))];
    return first === undefined ? [] : [{ tag: first.tag, repoIds }];
  });
}

function planAutoTag(
  assignments: readonly AutoTagAssignment[],
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<Planned, PlanError> {
  if (assignments.length === 0) {
    return err(EMPTY);
  }
  const resolved = assignments.reduce<Result<readonly ResolvedAssignment[], PlanError>>(
    (done, assignment) => {
      if (!done.success) {
        return done;
      }
      const tag = resolveTag(assignment.tag, context, true);
      return tag.success ? ok([...done.data, { tag: tag.data, repoIds: assignment.repoIds }]) : tag;
    },
    ok([]),
  );
  if (!resolved.success) {
    return resolved;
  }
  const steps = mergeAssignments(resolved.data).map(({ tag, repoIds }) => {
    const wanted: ReadonlySet<number> = new Set(repoIds);
    return addTagStep(
      tag,
      'suggested',
      targets.filter((target) => wanted.has(target.id)),
    );
  });
  return ok({ steps, name: null });
}

function planSteps(
  action: BulkAction,
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<Planned, PlanError> {
  switch (action.kind) {
    case 'addTag':
      return planAddTag(action.tag, targets, context);
    case 'removeTag':
      return planRemoveTag(action.tagId, targets, context);
    case 'addFolder':
    case 'removeFolder':
      return planFolder(action.kind, action.folderId, targets, context);
    case 'setFollowUp':
      return planSetFollowUp(action.dueAt, action.reason, targets);
    case 'clearFollowUp':
      return ok({
        steps: [stepOf(action, targets, (t) => (t.followUp === null ? 'no-follow-up' : null))],
        name: null,
      });
    case 'save':
    case 'unsave':
      return ok({ steps: [stepOf(action, targets, sourceNoOp(action.kind))], name: null });
    case 'unstar':
      return context.canWriteStars
        ? ok({ steps: [stepOf(action, targets, sourceNoOp('unstar'))], name: null })
        : err(NO_PERMISSION);
    case 'autoTag':
      return planAutoTag(action.assignments, targets, context);
  }
}

function counted(code: BulkWarning['code'], count: number): readonly BulkWarning[] {
  return count === 0 ? [] : [{ code, count }];
}

/**
 * An unstar: the repositories without another source stay saved (D49) or leave the library; the
 * Lists warning (gate G2) and the star date warning (A9) are always shown.
 */
function unstarWarnings(keepSaved: boolean, repos: readonly PlanTarget[]): readonly BulkWarning[] {
  const alone = repos.filter((repo) => !repo.sources.owned && !repo.sources.saved).length;
  const listed = repos.filter((repo) => (repo.listIds ?? []).length > 0).length;
  return [
    ...counted(keepSaved ? 'keeps-saved' : 'turns-gone', alone),
    { code: 'unstar-may-leave-lists', count: listed },
    { code: 'unstar-resets-star-date', count: repos.length },
  ];
}

function stepWarnings(action: StepAction, repos: readonly PlanTarget[]): readonly BulkWarning[] {
  if (repos.length === 0) {
    return [];
  }
  switch (action.kind) {
    case 'addTag':
      return action.tag.kind === 'new' ? [{ code: 'creates-tag', count: 1 }] : [];
    case 'unsave':
      return counted(
        'turns-gone',
        repos.filter(
          (repo) => repo.status === 'active' && !repo.sources.starred && !repo.sources.owned,
        ).length,
      );
    case 'unstar':
      return unstarWarnings(action.keepSaved, repos);
    default:
      return [];
  }
}

function warnings(
  steps: readonly PlanStep[],
  byId: ReadonlyMap<number, PlanTarget>,
): readonly BulkWarning[] {
  return steps.flatMap((step) =>
    stepWarnings(
      step.action,
      step.changes.flatMap((change) => {
        const target = byId.get(change.repoId);
        return target === undefined ? [] : [target];
      }),
    ),
  );
}

function mergeWarnings(list: readonly BulkWarning[]): readonly BulkWarning[] {
  const order = [...new Set(list.map((warning) => warning.code))];
  return order.map((code) => ({
    code,
    count: list.filter((warning) => warning.code === code).reduce((sum, w) => sum + w.count, 0),
  }));
}

/** The plan of `action` over `targets` (each repository once), or why it cannot be made. */
export function planBulk(
  action: BulkAction,
  targets: readonly PlanTarget[],
  context: PlanContext,
): Result<BulkPlan, PlanError> {
  // A Map keeps the first position of a repeated id, so the order of the list stays.
  const byId = new Map(targets.map((target) => [target.id, target]));
  if (byId.size === 0) {
    return err(EMPTY);
  }
  const planned = planSteps(action, [...byId.values()], context);
  if (!planned.success) {
    return planned;
  }
  const { steps, name } = planned.data;
  const changed = new Set(steps.flatMap((step) => step.changes.map((change) => change.repoId)));
  return ok({
    action: action.kind,
    steps,
    warnings: mergeWarnings(warnings(steps, byId)),
    changeCount: changed.size,
    noOpCount: byId.size - changed.size,
    name,
  });
}
