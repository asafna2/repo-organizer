// The vocabulary of bulk actions (FR-10, T6.04): what the user asks for (`BulkAction`), what the
// pure planner makes of it for the preview (`BulkPlan`), and why a plan cannot be made
// (`PlanError`). The plan is computed from the repository views in memory; the apply checks each
// change again inside its transaction, so a plan that went stale changes nothing twice.
import type { RepoView } from '@/features/search/repo-view';
import type { Folder, IsoDateTime, RepoTagOrigin, Tag } from '@/shared/db/types';
import type { UndoAction } from '@/shared/db/undo-types';
import type { MessageKey } from '@/shared/i18n/en';

/** An existing tag by id, or a tag by name: the live tag of that name, else a new one. */
export type TagRef = { readonly id: string } | { readonly name: string };

/** One accepted auto-tag suggestion (T6.10): a tag for some of the repositories. */
export interface AutoTagAssignment {
  readonly tag: TagRef;
  readonly repoIds: readonly number[];
}

export type BulkAction =
  | { readonly kind: 'addTag'; readonly tag: TagRef }
  | { readonly kind: 'removeTag'; readonly tagId: string }
  | { readonly kind: 'addFolder'; readonly folderId: string }
  | { readonly kind: 'removeFolder'; readonly folderId: string }
  /** `dueAt` in epoch milliseconds (due-calc.ts gives them), as the follow-up store takes it. */
  | { readonly kind: 'setFollowUp'; readonly dueAt: number; readonly reason?: string | null }
  | { readonly kind: 'clearFollowUp' }
  | { readonly kind: 'save' }
  | { readonly kind: 'unsave' }
  /** D49: keep the repository as saved in the extension by default. */
  | { readonly kind: 'unstar'; readonly keepSaved: boolean }
  | { readonly kind: 'autoTag'; readonly assignments: readonly AutoTagAssignment[] };

export type BulkActionKind = BulkAction['kind'];

/** What the plan needs of a repository; a RepoView has all of it. */
export type PlanTarget = Pick<
  RepoView,
  'id' | 'fullName' | 'nodeId' | 'status' | 'sources' | 'tagIds' | 'folderIds' | 'followUp'
> &
  Partial<Pick<RepoView, 'listIds' | 'shownTagIds' | 'originalId'>>;

export interface PlanContext {
  /** The tags (tombstones are ignored). */
  readonly tags: readonly Tag[];
  /** The folders (tombstones are ignored). */
  readonly folders: readonly Folder[];
  /** `auth.profile.canWriteStars`: unstar needs Starring write. */
  readonly canWriteStars: boolean;
}

export type ResolvedTag =
  | { readonly kind: 'existing'; readonly id: string; readonly name: string }
  | { readonly kind: 'new'; readonly name: string; readonly normalized: string };

/** A step's action, checked and resolved (names, ids, the canonical due date). */
export type StepAction =
  | { readonly kind: 'addTag'; readonly tag: ResolvedTag; readonly origin: RepoTagOrigin }
  | { readonly kind: 'removeTag'; readonly tagId: string; readonly name: string }
  | { readonly kind: 'addFolder'; readonly folderId: string; readonly name: string }
  | { readonly kind: 'removeFolder'; readonly folderId: string; readonly name: string }
  | { readonly kind: 'setFollowUp'; readonly dueAt: IsoDateTime; readonly reason: string | null }
  | { readonly kind: 'clearFollowUp' }
  | { readonly kind: 'save' }
  | { readonly kind: 'unsave' }
  | { readonly kind: 'unstar'; readonly keepSaved: boolean };

export interface PlanChange {
  readonly repoId: number;
  readonly fullName: string;
}

/** Why a selected repository is left as it is. */
export type NoOpReason =
  | 'has-tag'
  | 'lacks-tag'
  /** D63: the fork only shows the tag from its original, which a removal here cannot take. */
  | 'inherited-tag'
  | 'in-folder'
  | 'not-in-folder'
  | 'same-follow-up'
  | 'no-follow-up'
  | 'already-saved'
  | 'already-sourced'
  | 'not-saved'
  | 'not-starred';

export interface PlanNoOp {
  readonly repoId: number;
  readonly reason: NoOpReason;
}

export interface PlanStep {
  readonly action: StepAction;
  readonly changes: readonly PlanChange[];
  readonly noOps: readonly PlanNoOp[];
}

/**
 * What the preview must say before the apply: a tag will be created, repositories will turn gone
 * (their data stays, FR-02) or stay saved (D49), an unstar may take repositories out of GitHub
 * Lists (gate G2 interim default), and an undo of an unstar stars again with a new date (A9).
 */
export type BulkWarningCode =
  | 'creates-tag'
  | 'turns-gone'
  | 'keeps-saved'
  | 'unstar-may-leave-lists'
  | 'unstar-resets-star-date';

export interface BulkWarning {
  readonly code: BulkWarningCode;
  /** How many repositories (or new tags) it concerns. */
  readonly count: number;
}

/** The message of each warning: `t(BULK_WARNING_KEYS[code], { count })`. */
export const BULK_WARNING_KEYS: Readonly<Record<BulkWarningCode, MessageKey>> = {
  'creates-tag': 'bulk.warning.createsTag',
  'turns-gone': 'bulk.warning.turnsGone',
  'keeps-saved': 'bulk.warning.keepsSaved',
  'unstar-may-leave-lists': 'bulk.warning.unstarMayLeaveLists',
  'unstar-resets-star-date': 'bulk.warning.unstarResetsStarDate',
};

export interface BulkPlan {
  readonly action: BulkActionKind;
  readonly steps: readonly PlanStep[];
  readonly warnings: readonly BulkWarning[];
  /** The repositories the apply changes, each once; 0 when everything is a no-op. */
  readonly changeCount: number;
  /** The selected repositories no step changes. */
  readonly noOpCount: number;
  /** The tag or folder of the action, for the preview and the undo label; null when none. */
  readonly name: string | null;
}

export type PlanErrorCode =
  | 'empty'
  | 'tag-not-found'
  | 'invalid-tag-name'
  | 'folder-not-found'
  | 'invalid-date'
  | 'reason-too-long'
  | 'no-permission';

export interface PlanError {
  readonly code: PlanErrorCode;
  readonly messageKey: MessageKey;
  /** For `reason-too-long`: the limit. */
  readonly max?: number;
}

/** Every bulk action names its undo entry the same way (the label of bulk-apply.ts). */
export type BulkUndoAction = Extract<UndoAction, BulkActionKind>;
